'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeField, normalizeFields, isRealDate } = require('../intake/fields');
const { findCandidates, norm } = require('../intake/matching');
const { formatPhone } = require('../lib/phone');

test('phone numbers are formatted like the rest of the app', () => {
  assert.equal(formatPhone('555-010-0199'), '(555)010-0199');
  assert.equal(formatPhone('1 555 010 0199'), '(555)010-0199');
  assert.equal(formatPhone(''), '');
  assert.equal(formatPhone('12345'), null);
});

test('field values are cleaned and bad ones are explained', () => {
  assert.deepEqual(normalizeField('email', '  Priya@Example.COM '), { value: 'priya@example.com' });
  assert.match(normalizeField('email', 'not an email').error, /valid/);
  assert.deepEqual(normalizeField('phoneCell', '555 010 0150'), { value: '(555)010-0150' });
  assert.match(normalizeField('phoneCell', '555').error, /10 digits/);
  assert.deepEqual(normalizeField('birthday', '2000-02-29'), { value: '2000-02-29' });
  assert.match(normalizeField('birthday', '2001-02-29').error, /real date/);
  assert.match(normalizeField('birthday', 'March 3').error, /real date/);
});

test('optional fields can be cleared but required ones cannot', () => {
  assert.deepEqual(normalizeField('phoneSummer', ''), { value: '' });
  assert.match(normalizeField('email', '').error, /blank/);
  assert.match(normalizeField('firstName', '   ').error, /blank/);
});

test('fields that must never be set are refused', () => {
  for (const key of ['role', 'password', 'profilePicture', 'resetTokenHash', 'lastLoginAt', '_id']) {
    assert.match(normalizeField(key, 'x').error, /not a field/);
  }
  const { values, errors } = normalizeFields({ email: 'a@b.co', role: 'admin' });
  assert.deepEqual(values, { email: 'a@b.co' });
  assert.equal(errors.length, 1);
});

test('non-text values are refused', () => {
  assert.match(normalizeField('email', 42).error, /text/);
  assert.match(normalizeField('spouse', null).error, /text/);
});

test('isRealDate checks the calendar', () => {
  assert.equal(isRealDate('2000-12-31'), true);
  assert.equal(isRealDate('2000-13-01'), false);
  assert.equal(isRealDate('2000-04-31'), false);
});

test('name matching ignores case, accents and spacing', () => {
  const members = [
    { id: '1', firstName: 'María', lastName: 'García' },
    { id: '2', firstName: 'Sam', lastName: 'Carter' },
    { id: '3', firstName: 'Sam', lastName: 'Okafor' }
  ];
  assert.equal(norm('  MARÍA   garcía '), 'maria garcia');
  assert.deepEqual(findCandidates(members, 'maria', 'garcia').candidates.map((m) => m.id), ['1']);
  assert.equal(findCandidates(members, 'Sam', '').candidates.length, 2);
  assert.equal(findCandidates(members, 'Sam', '').basis, 'first');
  assert.deepEqual(findCandidates(members, 'Sam Okafor', '').candidates.map((m) => m.id), ['3']);
  assert.equal(findCandidates(members, '', '').basis, 'none');
  assert.equal(findCandidates(members, 'Nobody', 'Here').candidates.length, 0);
});
