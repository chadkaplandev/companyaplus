'use strict';

// FICTIONAL people for the demo database, the automated tests and the live evaluation.
// Every email uses example.com and every phone number is in the reserved fictional range. None of this is real data.
//
// Built to match the validation plan in the report:
//   two Sams (T-4 ambiguous), Alex Rivera (T-2 removal), no Priya Shah and no Jordan Lee (T-1 add, T-5 not found).
//   After T-1 adds Priya Shah, T-3 can change her email.

const demoMembers = [
  { firstName: 'Demo', lastName: 'Admin', email: 'demo-admin@example.com', role: 'admin' },
  { firstName: 'Alex', lastName: 'Rivera', email: 'alex.rivera@example.com', phoneCell: '(555)010-0101', birthday: '2000-03-14', spouse: 'Jamie Rivera', address: '100 Example Street\nSampletown, ST 00000' },
  { firstName: 'Sam', lastName: 'Carter', email: 'sam.carter@example.com', phoneCell: '(555)010-0102', birthday: '2000-07-02' },
  { firstName: 'Sam', lastName: 'Okafor', email: 'sam.okafor@example.com', phoneCell: '(555)010-0103', anniversary: '2000-09-20', spouse: 'Chidi Okafor' },
  { firstName: 'Maya', lastName: 'Chen', email: 'maya.chen@example.com', phoneCell: '(555)010-0104', phoneHome: '(555)010-0105' },
  { firstName: 'Diego', lastName: 'Morales', email: 'diego.morales@example.com', phoneCell: '(555)010-0106', summerAddress: '7 Lakeview Lane\nSampletown, ST 00000', phoneSummer: '(555)010-0107' },
  { firstName: 'Hannah', lastName: 'Brooks', email: 'hannah.brooks@example.com', phoneCell: '(555)010-0108', birthday: '2000-11-30' },
  { firstName: 'Omar', lastName: 'Haddad', email: 'omar.haddad@example.com', phoneCell: '(555)010-0109' },
  { firstName: 'Lena', lastName: 'Petrov', email: 'lena.petrov@example.com', phoneCell: '(555)010-0110', anniversary: '2000-05-08' },
  { firstName: 'Marcus', lastName: 'Webb', email: 'marcus.webb@example.com', phoneCell: '(555)010-0111' },
  { firstName: 'María', lastName: 'García', email: 'maria.garcia@example.com', phoneCell: '(555)010-0112' },
  { firstName: 'Grace', lastName: "O'Neill", email: 'grace.oneill@example.com', phoneCell: '(555)010-0113', birthday: '2000-01-22' }
];

module.exports = { demoMembers };
