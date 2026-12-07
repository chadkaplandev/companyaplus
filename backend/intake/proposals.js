'use strict';

const { EDITABLE_FIELDS, REQUIRED_FOR_ADD, FIELD_LABELS, normalizeFields, pick } = require('./fields');
const { findCandidates, norm, splitName } = require('./matching');

const fullName = (m) => [m.firstName, m.lastName].filter(Boolean).join(' ');
const summary = (m) => ({ id: m.id, name: fullName(m), email: m.email });

// Turns the validated model output into "proposed change" records (report section 5.1).
// Nothing here touches the database. Every doubtful item gets a flag instead of a guess (FR-8).
//
// flag = { code, reason, blocking, candidates? }
//   blocking true  -> the admin has to fix or choose something before this can be approved
//   blocking false -> a heads-up the admin can read and still approve
function buildProposals(changes, members, { adminId, source }) {
  const byEmail = new Map();
  members.forEach((m) => { if (m.email) byEmail.set(String(m.email).toLowerCase(), m); });

  return changes.map((change, i) => {
    const p = {
      id: `p${i + 1}`,
      type: change.action,
      memberId: null,
      memberName: '',
      before: null,
      after: null,
      flags: [],
      blocking: false,
      unmapped: change.unmapped || '',
      status: 'proposed',
      source
    };
    const flag = (code, reason, blocking, extra) => p.flags.push({ code, reason, blocking, ...extra });

    if (change.action === 'add') buildAdd(p, change, members, byEmail, flag);
    else buildUpdateOrRemove(p, change, members, byEmail, adminId, flag);

    p.blocking = p.flags.some((f) => f.blocking);
    return p;
  });
}

function buildAdd(p, change, members, byEmail, flag) {
  const merged = { ...change.fields };
  if (change.firstName && merged.firstName === undefined) merged.firstName = change.firstName;
  if (change.lastName && merged.lastName === undefined) merged.lastName = change.lastName;

  const { values, errors } = normalizeFields(merged);
  // keep what the model wrote for bad values so the admin can see it and fix it
  const after = {};
  Object.keys(merged).forEach((k) => { after[k] = typeof merged[k] === 'string' ? merged[k].trim() : ''; });
  Object.assign(after, values);
  p.after = after;
  p.memberName = [after.firstName, after.lastName].filter(Boolean).join(' ');

  const badFields = new Set(errors.map((e) => e.field));
  const missing = REQUIRED_FOR_ADD.filter((f) => !values[f] && !badFields.has(f));
  if (missing.length) {
    flag('missing_field', `Missing: ${missing.map((f) => FIELD_LABELS[f].toLowerCase()).join(', ')}. Fill it in with Edit.`, true);
  }
  if (errors.length) flag('invalid_field', errors.map((e) => e.message).join('. ') + '.', true);

  if (values.email && byEmail.has(values.email)) {
    flag('duplicate_email', 'Someone with this email is already a member.', true, { candidates: [summary(byEmail.get(values.email))] });
  }
  if (values.firstName && values.lastName) {
    const same = members.filter((m) => norm(m.firstName) === norm(values.firstName) && norm(m.lastName) === norm(values.lastName));
    const alreadyShown = values.email && byEmail.has(values.email);
    if (same.length && !alreadyShown) {
      flag('possible_duplicate', 'A member with this name already exists. Check this is a different person.', false, { candidates: same.map(summary) });
    }
  }
}

function buildUpdateOrRemove(p, change, members, byEmail, adminId, flag) {
  const { first, last } = splitName(change.firstName, change.lastName);
  p.memberName = [first, last].filter(Boolean).join(' ');

  const { basis, candidates } = findCandidates(members, change.firstName, change.lastName);
  let member = null;

  if (basis === 'none') {
    flag('missing_field', 'No member name was found in the text for this change.', true);
  } else if (candidates.length === 0) {
    flag('not_found', `No member named "${p.memberName}" was found. Nothing will be created or changed unless you choose a member.`, true);
  } else if (candidates.length > 1) {
    flag('ambiguous_name', `${candidates.length} members match "${p.memberName}". Choose the right one.`, true, { candidates: candidates.map(summary) });
  } else {
    member = candidates[0];
    p.memberId = member.id;
    p.memberName = fullName(member);
    if (basis !== 'full') {
      flag('partial_name', `Matched on the ${basis} name only ("${p.memberName}"). Check this is the right person.`, false);
    }
  }

  if (change.action === 'update') {
    const { values, errors } = normalizeFields(change.fields);
    const after = {};
    Object.keys(change.fields).forEach((k) => { after[k] = String(change.fields[k]).trim(); });
    Object.assign(after, values);
    const keys = Object.keys(after);
    p.after = after;
    p.before = member ? pick(member, keys) : null;

    if (keys.length === 0) flag('missing_field', 'No change to a member field was found in the text.', true);
    if (errors.length) flag('invalid_field', errors.map((e) => e.message).join('. ') + '.', true);

    if (member && keys.length && !errors.length && keys.every((k) => (member[k] || '') === values[k])) {
      flag('no_change', 'The member already has these values.', false);
    }
    if (values.email && byEmail.has(values.email) && (!member || byEmail.get(values.email).id !== member.id)) {
      flag('duplicate_email', 'Another member already uses this email.', true, { candidates: [summary(byEmail.get(values.email))] });
    }
  } else {
    p.after = null;
    p.before = member ? pick(member, EDITABLE_FIELDS) : null;
    if (member && member.role === 'admin') {
      flag('admin_protected', 'Admin accounts cannot be removed from here. Use the Members tab.', true);
    }
    if (member && adminId && member.id === String(adminId)) {
      flag('admin_protected', 'You cannot remove your own account.', true);
    }
  }
}

module.exports = { buildProposals, summary, fullName };
