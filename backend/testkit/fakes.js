'use strict';

const jwt = require('jsonwebtoken');
const express = require('express');
const { createAuth } = require('../middleware/auth');
const { createIntakeRouter } = require('../intake/router');
const { AiServiceError } = require('../intake/errors');

const SECRET = 'test-secret-not-real';

// a model stand-in. Give it the output to return, a function, or an error to throw.
function fakeExtractor(behaviour) {
  const calls = [];
  return {
    calls,
    isConfigured: () => true,
    async extractChanges(text) {
      calls.push(text);
      const b = typeof behaviour === 'function' ? await behaviour(text) : behaviour;
      if (b instanceof Error) throw b;
      return { output: b, usage: { inputTokens: 100, outputTokens: 50 }, model: 'fake-model' };
    }
  };
}

const aiDown = (code = 'unavailable') => new AiServiceError(code, 'simulated');

const tokenFor = (id, role = 'admin', secret = SECRET) => jwt.sign({ id, role }, secret, { expiresIn: '1h' });

// a real express app with the real login checks and the real intake router, on a random port
async function startApp({ repo, extractor, now }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  const { authenticate, requireAdmin } = createAuth(SECRET);
  app.use('/api/intake', createIntakeRouter({ authenticate, requireAdmin, repo, extractor, now }));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/intake`;

  const call = async (path, { method = 'GET', token, body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let json = null;
    try { json = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, body: json };
  };

  return { call, close: () => new Promise((resolve) => server.close(resolve)) };
}

module.exports = { fakeExtractor, aiDown, tokenFor, startApp, SECRET };
