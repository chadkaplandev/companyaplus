'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createAuth } = require('../middleware/auth');

const SECRET = 'unit-test-secret';
const { authenticate, requireAdmin } = createAuth(SECRET);

// runs a middleware with a fake request and reports what it did
function run(mw, req) {
  return new Promise((resolve) => {
    const res = {
      status(code) { this.code = code; return this; },
      json(body) { resolve({ code: this.code, body, next: false, req }); }
    };
    mw(req, res, () => resolve({ next: true, req }));
  });
}

test('no token -> 401', async () => {
  const r = await run(authenticate, { headers: {} });
  assert.equal(r.code, 401);
});

test('wrong secret, garbage and expired tokens -> 403', async () => {
  for (const token of [
    jwt.sign({ id: '1', role: 'admin' }, 'other-secret'),
    'not.a.token',
    jwt.sign({ id: '1', role: 'admin' }, SECRET, { expiresIn: -10 })
  ]) {
    const r = await run(authenticate, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(r.code, 403);
  }
});

test('a valid token sets the user id and role', async () => {
  const token = jwt.sign({ id: 'abc', role: 'member' }, SECRET);
  const r = await run(authenticate, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(r.next, true);
  assert.equal(r.req.userId, 'abc');
  assert.equal(r.req.userRole, 'member');
});

test('requireAdmin lets admins through and stops everyone else', async () => {
  assert.equal((await run(requireAdmin, { userRole: 'admin' })).next, true);
  assert.equal((await run(requireAdmin, { userRole: 'member' })).code, 403);
  assert.equal((await run(requireAdmin, {})).code, 403);
});
