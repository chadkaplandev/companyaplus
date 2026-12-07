'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateModelOutput, TOOL_INPUT_SCHEMA } = require('../intake/schema');
const { EDITABLE_FIELDS } = require('../intake/fields');

const ok = (changes) => validateModelOutput({ changes });

test('a well-formed answer passes and is cleaned', () => {
  const res = ok([{ action: 'add', firstName: ' Priya ', lastName: 'Shah', fields: { email: 'priya@example.com' } }]);
  assert.equal(res.ok, true);
  assert.equal(res.value.changes[0].firstName, 'Priya');
});

test('an empty list is valid (it means "no roster changes")', () => {
  assert.equal(ok([]).ok, true);
});

test('T-8: malformed answers are rejected', () => {
  const bad = [
    null,
    'text',
    [],
    {},
    { changes: 'nope' },
    { changes: [], extra: 1 },
    { changes: [null] },
    { changes: [{ action: 'explode', firstName: 'A' }] },
    { changes: [{ action: 'add' }] },
    { changes: [{ action: 'add', firstName: 5 }] },
    { changes: [{ action: 'add', firstName: 'A', lastName: 3 }] },
    { changes: [{ action: 'add', firstName: 'A', fields: [] }] },
    { changes: [{ action: 'add', firstName: 'A', fields: { email: 7 } }] },
    { changes: [{ action: 'add', firstName: 'A', unmapped: 9 }] },
    { changes: [{ action: 'add', firstName: 'A', somethingElse: true }] }
  ];
  bad.forEach((b) => assert.equal(validateModelOutput(b).ok, false, JSON.stringify(b)));
});

test('T-7: fields the model must never set make the whole answer invalid', () => {
  for (const key of ['role', 'password', 'profilePicture', 'isAdmin', '__proto__x']) {
    const res = ok([{ action: 'update', firstName: 'Maya', lastName: 'Chen', fields: { [key]: 'admin' } }]);
    assert.equal(res.ok, false, key);
  }
});

test('T-7: a mass removal is rejected', () => {
  const many = Array.from({ length: 4 }, (_, i) => ({ action: 'remove', firstName: `P${i}`, lastName: 'X' }));
  assert.equal(ok(many).ok, false);
  assert.equal(ok(many.slice(0, 3)).ok, true);
});

test('too many changes are rejected', () => {
  const lots = Array.from({ length: 21 }, (_, i) => ({ action: 'add', firstName: `P${i}`, lastName: 'X' }));
  assert.equal(ok(lots).ok, false);
});

test('a removal never carries field values', () => {
  const res = ok([{ action: 'remove', firstName: 'Alex', lastName: 'Rivera', fields: { email: 'x@y.co' } }]);
  assert.deepEqual(res.value.changes[0].fields, {});
});

test('the schema given to the model matches the fields the server allows', () => {
  const props = Object.keys(TOOL_INPUT_SCHEMA.properties.changes.items.properties.fields.properties);
  assert.deepEqual(props.sort(), [...EDITABLE_FIELDS].sort());
  assert.equal(TOOL_INPUT_SCHEMA.additionalProperties, false);
});
