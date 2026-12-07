'use strict';

const { formatPhone } = require('../lib/phone');

// The only member fields the intake feature may ever touch.
// Deliberately NOT here: role, password, profilePicture, reset tokens, login info.
const EDITABLE_FIELDS = [
  'firstName', 'lastName', 'email', 'spouse', 'birthday', 'anniversary',
  'address', 'summerAddress', 'phoneCell', 'phoneHome', 'phoneSummer'
];
const REQUIRED_FOR_ADD = ['firstName', 'lastName', 'email'];
const PHONE_FIELDS = ['phoneCell', 'phoneHome', 'phoneSummer'];
const DATE_FIELDS = ['birthday', 'anniversary'];
const MULTILINE_FIELDS = ['address', 'summerAddress'];
// optional fields can be cleared (set to blank), required ones cannot
const CLEARABLE_FIELDS = EDITABLE_FIELDS.filter((f) => !REQUIRED_FOR_ADD.includes(f));

const FIELD_LABELS = {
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

const MAX_LENGTH = { firstName: 80, lastName: 80, email: 254, spouse: 120, address: 300, summerAddress: 300 };

const isRealDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
};

// checks and cleans one value. returns { value } or { error }
function normalizeField(key, raw) {
  if (!EDITABLE_FIELDS.includes(key)) return { error: `"${key}" is not a field that can be changed here` };
  const label = FIELD_LABELS[key];
  if (typeof raw !== 'string') return { error: `${label} must be text` };

  // control characters are never wanted, except line breaks inside addresses
  const stripped = MULTILINE_FIELDS.includes(key)
    ? raw.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    : raw.replace(/[\u0000-\u001f\u007f]/g, ' ');
  let v = stripped.trim();

  if (v === '') {
    return CLEARABLE_FIELDS.includes(key) ? { value: '' } : { error: `${label} cannot be blank` };
  }
  if (v.length > (MAX_LENGTH[key] || 300)) return { error: `${label} is too long` };

  if (key === 'email') {
    v = v.toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(v)) return { error: 'That email does not look valid' };
  } else if (PHONE_FIELDS.includes(key)) {
    const formatted = formatPhone(v);
    if (formatted === null) return { error: `${label} needs all 10 digits, like (123)456-7890` };
    v = formatted;
  } else if (DATE_FIELDS.includes(key)) {
    if (!isRealDate(v)) return { error: `${label} must be a real date as YYYY-MM-DD` };
  }
  return { value: v };
}

// checks a whole { field: value } object. values holds the cleaned good ones, errors lists the bad ones
function normalizeFields(obj) {
  const values = {};
  const errors = [];
  Object.keys(obj || {}).forEach((key) => {
    const res = normalizeField(key, obj[key]);
    if (res.error) errors.push({ field: key, message: res.error });
    else values[key] = res.value;
  });
  return { values, errors };
}

const pick = (source, keys) => {
  const out = {};
  keys.forEach((k) => { out[k] = source && source[k] !== undefined ? source[k] : ''; });
  return out;
};

module.exports = {
  EDITABLE_FIELDS,
  REQUIRED_FOR_ADD,
  PHONE_FIELDS,
  DATE_FIELDS,
  CLEARABLE_FIELDS,
  FIELD_LABELS,
  isRealDate,
  normalizeField,
  normalizeFields,
  pick
};
