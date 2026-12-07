import {
  buildApplyPayload,
  canApprove,
  chooseMember,
  counts,
  decide,
  diffRows,
  fieldProblems,
  initItems,
  removeField,
  setField,
  visibleFlags
} from './intakeHelpers';

// fictional people only
const members = [
  { id: '1', firstName: 'Sam', lastName: 'Carter', email: 'sam.carter@example.com', role: 'member', phoneCell: '(555)010-0102' },
  { id: '2', firstName: 'Sam', lastName: 'Okafor', email: 'sam.okafor@example.com', role: 'member' },
  { id: '3', firstName: 'Demo', lastName: 'Admin', email: 'demo-admin@example.com', role: 'admin' }
];

const proposal = (over) => ({
  id: 'p1', type: 'update', memberId: null, memberName: 'Sam', before: null, after: {}, flags: [], unmapped: '', ...over
});

describe('fieldProblems', () => {
  test('an add needs a first name, last name and email', () => {
    expect(fieldProblems('add', { firstName: 'Tessa' })).toHaveLength(2);
    expect(fieldProblems('add', { firstName: 'Tessa', lastName: 'Lin', email: 'tessa.lin@example.com' })).toHaveLength(0);
  });

  test('bad emails, phones and dates are caught', () => {
    expect(fieldProblems('update', { email: 'nope' })).toHaveLength(1);
    expect(fieldProblems('update', { phoneCell: '555' })).toHaveLength(1);
    expect(fieldProblems('update', { phoneCell: '555-010-0199' })).toHaveLength(0);
    expect(fieldProblems('update', { birthday: '2001-02-29' })).toHaveLength(1);
    expect(fieldProblems('update', { birthday: '2000-02-29' })).toHaveLength(0);
  });

  test('an update with no fields has a problem, and required fields cannot be blanked', () => {
    expect(fieldProblems('update', {})).toHaveLength(1);
    expect(fieldProblems('update', { email: '' })).toHaveLength(1);
    expect(fieldProblems('update', { phoneSummer: '' })).toHaveLength(0);
  });
});

describe('ambiguous and unmatched names', () => {
  const ambiguous = initItems([proposal({
    after: { phoneCell: '(555)010-0150' },
    flags: [{ code: 'ambiguous_name', blocking: true, reason: '2 members match', candidates: [{ id: '1' }, { id: '2' }] }]
  })])[0];

  test('cannot be approved until a member is chosen', () => {
    expect(canApprove(ambiguous, members)).toBe(false);
    expect(visibleFlags(ambiguous, members)).toHaveLength(1);
  });

  test('choosing a member settles it and fills in the before value', () => {
    const chosen = chooseMember(ambiguous, members[0]);
    expect(chosen.memberId).toBe('1');
    expect(chosen.before).toEqual({ phoneCell: '(555)010-0102' });
    expect(visibleFlags(chosen, members)).toHaveLength(0);
    expect(canApprove(chosen, members)).toBe(true);
  });

  test('a member that is not found cannot be approved either', () => {
    const missing = initItems([proposal({ memberName: 'Jordan Lee', after: { phoneCell: '(555)010-0140' }, flags: [{ code: 'not_found', blocking: true, reason: 'x' }] })])[0];
    expect(canApprove(missing, members)).toBe(false);
  });
});

describe('admin protection', () => {
  test('removing a chosen admin stays blocked', () => {
    const item = initItems([proposal({ type: 'remove', after: null, flags: [{ code: 'not_found', blocking: true, reason: 'x' }] })])[0];
    const chosen = chooseMember(item, members[2]);
    expect(canApprove(chosen, members)).toBe(false);
    expect(visibleFlags(chosen, members).some((f) => f.code === 'admin_protected')).toBe(true);
  });

  test('a server admin warning is kept', () => {
    const item = initItems([proposal({ type: 'remove', memberId: '3', after: null, flags: [{ code: 'admin_protected', blocking: true, reason: 'x' }] })])[0];
    expect(canApprove(item, members)).toBe(false);
  });
});

describe('editing', () => {
  const add = initItems([proposal({ type: 'add', memberName: 'Theo Park', after: { firstName: 'Theo', lastName: 'Park' }, flags: [{ code: 'missing_field', blocking: true, reason: 'x' }] })])[0];

  test('filling in the missing email unlocks Approve', () => {
    expect(canApprove(add, members)).toBe(false);
    const fixed = setField(add, 'email', 'theo.park@example.com');
    expect(fixed.edited).toBe(true);
    expect(canApprove(fixed, members)).toBe(true);
  });

  test('an email that another member already uses blocks Approve', () => {
    const dup = setField(add, 'email', 'sam.carter@example.com');
    expect(visibleFlags(dup, members).some((f) => f.code === 'duplicate_email')).toBe(true);
    expect(canApprove(dup, members)).toBe(false);
  });

  test('editing sets the item back to undecided', () => {
    const approved = decide(setField(add, 'email', 'theo.park@example.com'), 'approved');
    expect(setField(approved, 'spouse', 'Alex').decision).toBe('pending');
  });

  test('removeField drops a field from an update', () => {
    const upd = initItems([proposal({ memberId: '1', before: { phoneCell: '(555)010-0102' }, after: { phoneCell: '(555)010-0150' } })])[0];
    const without = removeField(upd, 'phoneCell');
    expect(without.fields).toEqual({});
    expect(without.before).toEqual({});
  });
});

describe('diffRows', () => {
  test('an update lists before and after', () => {
    const upd = initItems([proposal({ memberId: '1', before: { phoneCell: '(555)010-0102' }, after: { phoneCell: '(555)010-0150' } })])[0];
    expect(diffRows(upd)).toEqual([{ key: 'phoneCell', label: 'Cell phone', before: '(555)010-0102', after: '(555)010-0150', removed: false }]);
  });

  test('a removal lists what will disappear', () => {
    const rem = initItems([proposal({ type: 'remove', memberId: '1', after: null, before: { firstName: 'Sam', lastName: 'Carter', email: 'sam.carter@example.com' } })])[0];
    const rows = diffRows(rem);
    expect(rows).toHaveLength(3);
    expect(rows[0].removed).toBe(true);
  });

  test('an add shows only filled fields', () => {
    const add = initItems([proposal({ type: 'add', after: { firstName: 'Tessa', lastName: 'Lin', email: 'tessa.lin@example.com' } })])[0];
    expect(diffRows(add)).toHaveLength(3);
  });
});

describe('apply payload', () => {
  test('sends only decided items and never sends field values for a removal', () => {
    let items = initItems([
      proposal({ id: 'p1', type: 'remove', memberId: '1', after: null, before: { firstName: 'Sam' } }),
      proposal({ id: 'p2', type: 'add', after: { firstName: 'Tessa', lastName: 'Lin', email: 'tessa.lin@example.com' } }),
      proposal({ id: 'p3', type: 'update', memberId: '2', after: { phoneCell: '(555)010-0150' } })
    ]);
    items = [decide(items[0], 'rejected'), decide(items[1], 'approved'), items[2]];

    const payload = buildApplyPayload({ requestId: 'r', sha256: 's' }, items);
    expect(payload.items).toHaveLength(2);
    expect(payload.items[0]).toEqual({ id: 'p1', decision: 'reject', type: 'remove', memberId: '1', fields: {}, edited: false });
    expect(payload.items[1].decision).toBe('approve');
    expect(counts(items)).toEqual({ approved: 1, rejected: 1, pending: 1 });
  });
});
