'use strict';

const express = require('express');
const config = require('./config');
const { proposeChanges } = require('./service');
const { validateApplyRequest, applyDecisions } = require('./apply');
const { IntakeError } = require('./errors');

// small in-memory limiter: one admin can only start so many AI requests per minute (NFR-7)
function createRateLimiter({ max, windowMs, now = () => Date.now() }) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const recent = (hits.get(key) || []).filter((ts) => t - ts < windowMs);
    if (recent.length >= max) { hits.set(key, recent); return false; }
    recent.push(t);
    hits.set(key, recent);
    return true;
  };
}

// The /api/intake endpoints. Dependencies come in as arguments so tests can swap in fakes.
//   authenticate, requireAdmin  the same login checks the rest of the API uses
//   repo                        everything that touches the database
//   extractor                   the AI Intake Service's model connection
function createIntakeRouter({ authenticate, requireAdmin, repo, extractor, now }) {
  const router = express.Router();
  const allow = createRateLimiter({ max: config.RATE_LIMIT_MAX, windowMs: config.RATE_LIMIT_WINDOW_MS, now });

  // NFR-2: login first, then admin, then a fresh database check.
  // The role inside a login token lasts 7 days, so a demoted or deleted admin is caught here.
  const verifyAdminInDatabase = async (req, res, next) => {
    try {
      const me = await repo.getMember(req.userId);
      if (!me || me.role !== 'admin') return res.status(403).json({ message: 'Admin access required' });
      req.admin = me;
      next();
    } catch (err) {
      console.error('intake admin check failed:', err && err.message);
      res.status(500).json({ message: 'Server error' });
    }
  };
  router.use(authenticate, requireAdmin, verifyAdminInDatabase);

  // lets the screen know whether the AI helper is set up, without exposing anything about the key
  router.get('/status', (req, res) => {
    res.json({ aiConfigured: extractor.isConfigured(), maxInputChars: config.MAX_INPUT_CHARS });
  });

  // steps 1-5: paste text, get proposals. Writes nothing.
  router.post('/propose', async (req, res) => {
    try {
      if (!allow(String(req.userId))) {
        return res.status(429).json({ code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' });
      }
      const result = await proposeChanges({
        text: req.body && req.body.text,
        extractor,
        repo,
        adminId: req.admin.id
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  // step 7: only what the admin approved is written, and every decision is logged
  router.post('/apply', async (req, res) => {
    try {
      const request = validateApplyRequest(req.body);
      const summary = await applyDecisions({ request, admin: req.admin, repo });
      res.json(summary);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/audit', async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
      res.json(await repo.listAudit(limit));
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}

function sendError(res, err) {
  if (err instanceof IntakeError) return res.status(err.status).json({ code: err.code, message: err.message });
  console.error('intake route error:', err && err.message);
  res.status(500).json({ code: 'internal', message: 'Server error' });
}

module.exports = { createIntakeRouter, createRateLimiter };
