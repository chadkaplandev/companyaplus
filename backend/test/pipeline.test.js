'use strict';

// Runs every case in eval/cases.json through validation, name matching and proposal building,
// using the answer a correct model should give (mockOutput). This proves the server-side handling.
// It does NOT prove the real model gives those answers; scripts/evalLive.js measures that.

const test = require('node:test');
const assert = require('node:assert/strict');
const { cases, runCase, checkCase } = require('../eval/runCases');

for (const c of cases) {
  const label = `${c.test ? c.test + ' ' : ''}${c.id}: ${c.title}`;
  test(label, async () => {
    const result = await runCase(c, async () => ({ output: c.mockOutput, usage: null }));
    assert.deepEqual(checkCase(c, result), []);
  });
}

test('every report test T-1 to T-7 is covered by at least one case', () => {
  const covered = new Set(cases.map((c) => c.test).filter(Boolean));
  for (let n = 1; n <= 7; n++) assert.ok(covered.has(`T-${n}`), `T-${n} has no case`);
});

test('the fictional demo data contains no real-looking contact details', () => {
  const { demoMembers } = require('../seed/demoMembers');
  for (const m of demoMembers) {
    assert.match(m.email, /@example\.com$/);
    ['phoneCell', 'phoneHome', 'phoneSummer'].forEach((f) => {
      if (m[f]) assert.match(m[f], /^\(555\)010-01\d\d$/);
    });
  }
});
