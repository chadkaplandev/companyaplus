'use strict';

const config = require('./config');
const { ACTIONS } = require('./schema');
const { EDITABLE_FIELDS, REQUIRED_FOR_ADD, normalizeFields, pick } = require('./fields');
const { IntakeError } = require('./errors');

// a problem with one item that is safe to show the admin
class ItemError extends Error {}

// Checks the shape of the "apply" request. The server never trusts the browser's before/after view:
// each approved item is re-checked from scratch below (FR-11, NFR-3).
function validateApplyRequest(body) {
  const bad = (m) => new IntakeError('bad_request', m, 400);
  if (!body || typeof body !== 'object') throw bad('Nothing to apply.');

  const { requestId, sha256, items } = body;
  if (typeof requestId !== 'string' || !/^[a-f0-9-]{8,64}$/i.test(requestId)) throw bad('This request is missing its source reference. Run the update again.');
  if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(sha256)) throw bad('This request is missing its source reference. Run the update again.');
  if (!Array.isArray(items) || items.length === 0) throw bad('Nothing to apply.');
  if (items.length > config.MAX_ITEMS_PER_APPLY) throw bad(`Too many items (the limit is ${config.MAX_ITEMS_PER_APPLY}).`);

  const clean = items.map((it, i) => {
    if (!it || typeof it !== 'object') throw bad(`Item ${i + 1} is not valid.`);
    if (typeof it.id !== 'string' || !it.id || it.id.length > 20) throw bad(`Item ${i + 1} has no valid id.`);
    if (!['approve', 'reject'].includes(it.decision)) throw bad(`Item ${i + 1} must be approved or rejected.`);
    if (!ACTIONS.includes(it.type)) throw bad(`Item ${i + 1} has an unknown type.`);
    if (it.memberId !== undefined && it.memberId !== null && (typeof it.memberId !== 'string' || it.memberId.length > 64)) {
      throw bad(`Item ${i + 1} has a bad member id.`);
    }
    if (it.fields !== undefined && it.fields !== null && (typeof it.fields !== 'object' || Array.isArray(it.fields))) {
      throw bad(`Item ${i + 1} has bad fields.`);
    }
    return {
      id: it.id,
      decision: it.decision,
      type: it.type,
      memberId: it.memberId || null,
      fields: it.fields || {},
      edited: it.edited === true
    };
  });

  return { requestId, sha256: sha256.toLowerCase(), items: clean };
}

const nameOf = (m) => [m.firstName, m.lastName].filter(Boolean).join(' ');

// Applies the approved items one at a time. One bad item never blocks the good ones.
// Audit entries are written BEFORE the change (as "pending") and finished afterwards, so a crash
// cannot leave a change without a record (FR-12).
async function applyDecisions({ request, admin, repo }) {
  const source = { requestId: request.requestId, sha256: request.sha256 };
  const results = [];

  for (const item of request.items) {
    const audit = {
      proposalId: item.id,
      action: item.type,
      approvedBy: admin.id,
      approvedByName: nameOf(admin),
      edited: item.edited,
      source
    };

    try {
      if (item.decision === 'reject') {
        await repo.createAudit({ ...audit, status: 'rejected', memberId: item.memberId });
        results.push({ id: item.id, status: 'rejected' });
        continue;
      }
      const out = await applyOne(item, audit, admin, repo);
      results.push({ id: item.id, status: 'applied', memberId: out.memberId });
    } catch (err) {
      if (!(err instanceof ItemError)) console.error('intake apply error:', err && err.message);
      results.push({
        id: item.id,
        status: 'failed',
        error: err instanceof ItemError ? err.message : 'Something went wrong and this change was not made.'
      });
    }
  }

  return {
    results,
    applied: results.filter((r) => r.status === 'applied').length,
    rejected: results.filter((r) => r.status === 'rejected').length,
    failed: results.filter((r) => r.status === 'failed').length
  };
}

async function applyOne(item, audit, admin, repo) {
  if (item.type === 'add') {
    const { values, errors } = normalizeFields(item.fields);
    if (errors.length) throw new ItemError(errors.map((e) => e.message).join('. ') + '.');
    const missing = REQUIRED_FOR_ADD.filter((f) => !values[f]);
    if (missing.length) throw new ItemError('A first name, last name and email are required to add a member.');
    if (await repo.findByEmail(values.email)) throw new ItemError('Someone with that email is already a member.');

    const auditId = await createAuditOrFail(repo, { ...audit, status: 'pending', memberName: `${values.firstName} ${values.lastName}`, before: null, after: values });
    try {
      const memberId = await repo.createMember(values);
      await repo.finishAudit(auditId, { status: 'applied', memberId });
      return { memberId };
    } catch (err) {
      await repo.finishAudit(auditId, { status: 'failed' }).catch(() => {});
      throw err;
    }
  }

  // update and remove both need an existing member that is still there
  if (!item.memberId || !repo.isValidId(item.memberId)) throw new ItemError('Choose which member this change is for.');
  const member = await repo.getMember(item.memberId);
  if (!member) throw new ItemError('That member no longer exists.');

  if (item.type === 'update') {
    const { values, errors } = normalizeFields(item.fields);
    if (errors.length) throw new ItemError(errors.map((e) => e.message).join('. ') + '.');
    const keys = Object.keys(values);
    if (keys.length === 0) throw new ItemError('There is no change to make.');
    if (values.email) {
      const other = await repo.findByEmail(values.email);
      if (other && other.id !== member.id) throw new ItemError('Another member already uses that email.');
    }

    const before = pick(member, keys);
    const auditId = await createAuditOrFail(repo, { ...audit, status: 'pending', memberId: member.id, memberName: nameOf(member), before, after: values });
    try {
      await repo.updateMember(member.id, values);
      await repo.finishAudit(auditId, { status: 'applied' });
      return { memberId: member.id };
    } catch (err) {
      await repo.finishAudit(auditId, { status: 'failed' }).catch(() => {});
      throw err;
    }
  }

  // remove
  if (member.role === 'admin') throw new ItemError('Admin accounts cannot be removed from here.');
  if (member.id === String(admin.id)) throw new ItemError('You cannot remove your own account.');

  // the full snapshot is kept so a removal can be restored by hand if it was a mistake
  const before = { ...pick(member, EDITABLE_FIELDS), role: member.role };
  const auditId = await createAuditOrFail(repo, { ...audit, status: 'pending', memberId: member.id, memberName: nameOf(member), before, after: null });
  try {
    await repo.deleteMember(member.id);
    await repo.finishAudit(auditId, { status: 'applied' });
    return { memberId: member.id };
  } catch (err) {
    await repo.finishAudit(auditId, { status: 'failed' }).catch(() => {});
    throw err;
  }
}

// if the log cannot be written, the change must not happen
async function createAuditOrFail(repo, entry) {
  try {
    return await repo.createAudit(entry);
  } catch (err) {
    console.error('audit write failed:', err && err.message);
    throw new ItemError('The audit log could not be written, so this change was not made.');
  }
}

module.exports = { validateApplyRequest, applyDecisions, ItemError };
