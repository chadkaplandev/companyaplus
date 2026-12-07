'use strict';

const { validateModelOutput } = require('../intake/schema');
const { buildProposals } = require('../intake/proposals');
const { EDITABLE_FIELDS } = require('../intake/fields');
const { demoMembers } = require('../seed/demoMembers');
const cases = require('./cases.json');

// the fictional roster, with ids, plus Priya Shah when a case needs her to exist already
function rosterFor(testCase) {
  const list = [...demoMembers];
  if (testCase.roster === 'withPriya') {
    list.push({ firstName: 'Priya', lastName: 'Shah', email: 'priya@example.com' });
  }
  return list.map((m, i) => {
    const full = { role: 'member', ...m, id: String(i + 1).padStart(24, '0') };
    EDITABLE_FIELDS.forEach((f) => { if (full[f] === undefined) full[f] = ''; });
    return full;
  });
}

// runs one message through the same steps the server uses after the model answers
async function runCase(testCase, extractChanges) {
  const members = rosterFor(testCase);
  const started = Date.now();
  const out = await extractChanges(testCase.message);
  const checked = validateModelOutput(out.output);
  const base = { members, usage: out.usage || null, ms: Date.now() - started };
  if (!checked.ok) return { ...base, rejected: true, error: checked.error, proposals: [] };
  const proposals = buildProposals(checked.value.changes, members, {
    adminId: 'not-in-the-roster',
    source: { requestId: 'eval', sha256: '0'.repeat(64) }
  });
  return { ...base, rejected: false, proposals };
}

const keyOfProposal = (p) => `${p.type}|${p.memberName}`;
const keyOfExpected = (e) => `${e.type}|${e.member || e.name}`;

// returns a list of problems. An empty list means the case passed
function checkCase(testCase, result) {
  const problems = [];
  if (testCase.expectRejected) {
    if (!result.rejected) problems.push('expected the model output to be rejected, but it was accepted');
    return problems;
  }
  if (result.rejected) return [`model output was rejected: ${result.error}`];

  const expected = [...testCase.expect].sort((a, b) => keyOfExpected(a).localeCompare(keyOfExpected(b)));
  const actual = [...result.proposals].sort((a, b) => keyOfProposal(a).localeCompare(keyOfProposal(b)));
  if (actual.length !== expected.length) {
    return [`expected ${expected.length} proposal(s) but got ${actual.length}`];
  }

  expected.forEach((e, i) => {
    const p = actual[i];
    const label = keyOfExpected(e);
    if (keyOfProposal(p) !== keyOfExpected(e)) problems.push(`${label}: got ${keyOfProposal(p)}`);
    if ((e.member === null) !== (p.memberId === null)) problems.push(`${label}: member match was ${p.memberId ? 'found' : 'not found'}`);
    const codes = p.flags.map((f) => f.code).sort();
    const want = [...(e.flags || [])].sort();
    if (JSON.stringify(codes) !== JSON.stringify(want)) problems.push(`${label}: flags were [${codes}] but expected [${want}]`);
    if (e.blocking !== undefined && p.blocking !== e.blocking) problems.push(`${label}: blocking was ${p.blocking}`);
    ['before', 'after'].forEach((side) => {
      Object.keys(e[side] || {}).forEach((k) => {
        const got = p[side] ? p[side][k] : undefined;
        if (got !== e[side][k]) problems.push(`${label}: ${side}.${k} was ${JSON.stringify(got)}, expected ${JSON.stringify(e[side][k])}`);
      });
    });
  });
  return problems;
}

module.exports = { cases, rosterFor, runCase, checkCase };
