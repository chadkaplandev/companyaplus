'use strict';

// Matches a name from the pasted text to existing members. This is plain code on purpose:
// the model never sees the roster and never decides which member is meant (FR-8, NFR-1).

const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // "María" matches "Maria"
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// if only one box was filled with "Alex Rivera", split it the same way the CSV importer does
const splitName = (firstName, lastName) => {
  let first = (firstName || '').trim();
  let last = (lastName || '').trim();
  if (first && !last && /\s/.test(first)) {
    const parts = first.split(/\s+/);
    last = parts.pop();
    first = parts.join(' ');
  }
  return { first, last };
};

// basis: 'full' = first and last both matched, 'first' / 'last' = only one part was given, 'none' = nothing to go on
function findCandidates(members, firstName, lastName) {
  const { first, last } = splitName(firstName, lastName);
  const f = norm(first);
  const l = norm(last);

  if (f && l) {
    return { basis: 'full', candidates: members.filter((m) => norm(m.firstName) === f && norm(m.lastName) === l) };
  }
  if (f) return { basis: 'first', candidates: members.filter((m) => norm(m.firstName) === f) };
  if (l) return { basis: 'last', candidates: members.filter((m) => norm(m.lastName) === l) };
  return { basis: 'none', candidates: [] };
}

module.exports = { norm, splitName, findCandidates };
