// Logic for the Roster Update screen, kept free of React so it is easy to test.
// The server is always the final judge: it re-checks every approved item. These helpers only
// decide what the screen shows and which buttons are enabled.

export const EDITABLE_FIELDS = [
  'firstName', 'lastName', 'email', 'spouse', 'birthday', 'anniversary',
  'address', 'summerAddress', 'phoneCell', 'phoneHome', 'phoneSummer'
];

export const FIELD_LABELS = {
  firstName: 'First name',
  lastName: 'Last name',
  email: 'Email',
  spouse: 'Spouse / significant other',
  birthday: 'Birthday',
  anniversary: 'Anniversary',
  address: 'Address',
  summerAddress: 'Summer address',
  phoneCell: 'Cell phone',
  phoneHome: 'Home phone',
  phoneSummer: 'Summer phone'
};

const REQUIRED_FOR_ADD = ['firstName', 'lastName', 'email'];
const PHONE_FIELDS = ['phoneCell', 'phoneHome', 'phoneSummer'];
const DATE_FIELDS = ['birthday', 'anniversary'];

const pickFields = (source, keys) => {
  const out = {};
  keys.forEach((k) => { out[k] = (source && source[k]) || ''; });
  return out;
};

const memberFullName = (m) => [m.firstName, m.lastName].filter(Boolean).join(' ');

// turns the server's proposals into screen items that the admin can decide on
export const initItems = (proposals) =>
  (proposals || []).map((p) => ({
    id: p.id,
    type: p.type,
    memberId: p.memberId || null,
    memberName: p.memberName || '',
    flags: p.flags || [],
    unmapped: p.unmapped || '',
    before: p.before || null,
    fields: p.after ? { ...p.after } : {},
    decision: 'pending', // 'pending' | 'approved' | 'rejected'
    edited: false
  }));

// ---------- light checks that mirror the server rules ----------
const isRealDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
};

export const fieldProblems = (type, fields) => {
  const problems = [];
  const value = (k) => String(fields[k] === undefined ? '' : fields[k]).trim();
  const keys = Object.keys(fields);

  if (type === 'add') {
    REQUIRED_FOR_ADD.forEach((k) => { if (!value(k)) problems.push(`${FIELD_LABELS[k]} is required`); });
  }
  if (type === 'update' && keys.length === 0) problems.push('No field to change yet. Use Edit to add one.');
  if (type === 'update') {
    REQUIRED_FOR_ADD.forEach((k) => { if (keys.includes(k) && !value(k)) problems.push(`${FIELD_LABELS[k]} cannot be blank`); });
  }

  keys.forEach((k) => {
    const v = value(k);
    if (!v) return;
    if (k === 'email' && !/^\S+@\S+\.\S+$/.test(v)) problems.push('Email does not look valid');
    if (PHONE_FIELDS.includes(k)) {
      let digits = v.replace(/\D/g, '');
      if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
      if (digits.length !== 10) problems.push(`${FIELD_LABELS[k]} needs all 10 digits`);
    }
    if (DATE_FIELDS.includes(k) && !isRealDate(v)) problems.push(`${FIELD_LABELS[k]} must be a real date (YYYY-MM-DD)`);
  });
  return problems;
};

// ---------- what the screen shows for each item ----------
// flags the server sent that are still relevant, plus fresh checks of what is on screen now
export const visibleFlags = (item, members = []) => {
  const flags = [];
  (item.flags || []).forEach((f) => {
    // choosing a member settles "which member?" questions
    if ((f.code === 'ambiguous_name' || f.code === 'not_found') && item.memberId) return;
    // these two are recalculated below from what is currently typed
    if (f.code === 'invalid_field' || f.code === 'duplicate_email') return;
    if (f.code === 'missing_field' && (item.type === 'add' || item.memberId)) return;
    // after the admin edits, these old warnings may no longer be true
    if (item.edited && (f.code === 'no_change' || f.code === 'possible_duplicate')) return;
    // the server's "admin" warnings were about the member it matched; recalculated below for a chosen member
    if (f.code === 'admin_protected' && item.chosenByAdmin) return;
    flags.push(f);
  });

  fieldProblems(item.type, item.fields).forEach((reason) => flags.push({ code: 'invalid_field', reason, blocking: true }));

  const email = String(item.fields.email || '').trim().toLowerCase();
  if (email) {
    const other = members.find((m) => String(m.email || '').toLowerCase() === email && m.id !== item.memberId);
    if (other) flags.push({ code: 'duplicate_email', reason: `${memberFullName(other)} already uses this email.`, blocking: true });
  }

  if (item.type === 'remove' && item.chosenByAdmin && item.chosenRole === 'admin') {
    flags.push({ code: 'admin_protected', reason: 'Admin accounts cannot be removed from here. Use the Members tab.', blocking: true });
  }
  return flags;
};

export const canApprove = (item, members = []) => {
  if ((item.type === 'update' || item.type === 'remove') && !item.memberId) return false;
  return !visibleFlags(item, members).some((f) => f.blocking);
};

// the admin picks the right member for an ambiguous or unmatched name
export const chooseMember = (item, member) => ({
  ...item,
  memberId: member.id,
  memberName: memberFullName(member),
  chosenByAdmin: true,
  chosenRole: member.role || 'member',
  decision: 'pending',
  before: item.type === 'remove'
    ? pickFields(member, EDITABLE_FIELDS)
    : pickFields(member, Object.keys(item.fields))
});

export const setField = (item, key, value, member) => {
  const fields = { ...item.fields, [key]: value };
  const next = { ...item, fields, edited: true, decision: 'pending' };
  // a new field on an update needs its "before" value
  if (item.type === 'update' && member && item.before && item.before[key] === undefined) {
    next.before = { ...item.before, [key]: member[key] || '' };
  }
  return next;
};

export const removeField = (item, key) => {
  const fields = { ...item.fields };
  delete fields[key];
  const before = item.before ? { ...item.before } : null;
  if (before) delete before[key];
  return { ...item, fields, before, edited: true, decision: 'pending' };
};

export const decide = (item, decision) => ({ ...item, decision });

// rows for the before / after view (FR-9)
export const diffRows = (item) => {
  if (item.type === 'remove') {
    return EDITABLE_FIELDS
      .filter((k) => item.before && item.before[k])
      .map((k) => ({ key: k, label: FIELD_LABELS[k], before: item.before[k], after: '', removed: true }));
  }
  const keys = item.type === 'add' ? EDITABLE_FIELDS.filter((k) => item.fields[k] !== undefined && item.fields[k] !== '') : Object.keys(item.fields);
  return keys.map((k) => ({
    key: k,
    label: FIELD_LABELS[k] || k,
    before: item.type === 'add' ? '' : (item.before && item.before[k]) || '',
    after: item.fields[k] === undefined ? '' : item.fields[k],
    removed: false
  }));
};

export const counts = (items) => ({
  approved: items.filter((i) => i.decision === 'approved').length,
  rejected: items.filter((i) => i.decision === 'rejected').length,
  pending: items.filter((i) => i.decision === 'pending').length
});

// only decided items are sent; undecided ones are simply left alone
export const buildApplyPayload = (source, items) => ({
  requestId: source.requestId,
  sha256: source.sha256,
  items: items
    .filter((i) => i.decision === 'approved' || i.decision === 'rejected')
    .map((i) => ({
      id: i.id,
      decision: i.decision === 'approved' ? 'approve' : 'reject',
      type: i.type,
      memberId: i.memberId || null,
      fields: i.type === 'remove' ? {} : i.fields,
      edited: i.edited
    }))
});
