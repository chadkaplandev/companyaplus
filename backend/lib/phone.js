'use strict';

// any 10 digits become (123)456-7890. '' means no number, null means it wasn't a full 10-digit number.
// shared by the member routes in server.js and the roster intake feature so both follow the same rule
const formatPhone = (raw) => {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
  if (digits.length === 0) return '';
  if (digits.length !== 10) return null;
  return `(${digits.slice(0, 3)})${digits.slice(3, 6)}-${digits.slice(6)}`;
};

module.exports = { formatPhone };
