'use strict';

// Fills a DEMO database with fictional members, events and an announcement.
//
// THIS SCRIPT DELETES EVERY MEMBER, EVENT, ANNOUNCEMENT, ATTACHMENT AND AUDIT ENTRY IN THE DATABASE IT CONNECTS TO.
// It therefore refuses to run unless ALL of these are true:
//   1. SEED_CONFIRM=I_UNDERSTAND_THIS_DELETES_DATA is set
//   2. DEMO_ADMIN_PASSWORD is set (10+ characters). It is the password for demo-admin@example.com
//   3. the database name in MONGODB_URI contains the word "demo"  (for example .../companyaplus-demo)
// Rule 3 is checked after connecting and BEFORE anything is deleted.
//
// Usage (from the backend folder):
//   MONGODB_URI="mongodb+srv://.../companyaplus-demo" SEED_CONFIRM=I_UNDERSTAND_THIS_DELETES_DATA \
//   DEMO_ADMIN_PASSWORD="choose-something-long" npm run seed:demo

require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

async function main() {
  const { SEED_CONFIRM, DEMO_ADMIN_PASSWORD, MONGODB_URI } = process.env;
  if (SEED_CONFIRM !== 'I_UNDERSTAND_THIS_DELETES_DATA') {
    throw new Error('Refusing to run: set SEED_CONFIRM=I_UNDERSTAND_THIS_DELETES_DATA (this script deletes data).');
  }
  if (!DEMO_ADMIN_PASSWORD || DEMO_ADMIN_PASSWORD.length < 10) {
    throw new Error('Refusing to run: set DEMO_ADMIN_PASSWORD to something at least 10 characters long.');
  }
  if (!MONGODB_URI) throw new Error('Refusing to run: MONGODB_URI is not set.');

  // loading server.js does not connect or listen, it only defines the models
  const { models } = require('../server');
  const { demoMembers } = require('../seed/demoMembers');

  await mongoose.connect(MONGODB_URI);
  const dbName = mongoose.connection.name;
  if (!/demo/i.test(dbName)) {
    await mongoose.disconnect();
    throw new Error(`Refusing to run: the database is called "${dbName}", and a demo database must have "demo" in its name. Nothing was changed.`);
  }
  console.log(`Connected to demo database "${dbName}". Clearing it and loading fictional data...`);

  await Promise.all([
    models.User.deleteMany({}),
    models.Event.deleteMany({}),
    models.Announcement.deleteMany({}),
    models.Attachment.deleteMany({}),
    models.RosterAudit.deleteMany({})
  ]);

  const adminHash = await bcrypt.hash(DEMO_ADMIN_PASSWORD, 10);
  let adminId = null;
  for (const m of demoMembers) {
    const isAdmin = m.role === 'admin';
    // everyone else gets a random password nobody knows
    const password = isAdmin ? adminHash : await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 4);
    const doc = await models.User.create({ ...m, password });
    if (isAdmin) adminId = doc._id;
  }

  const day = 24 * 60 * 60 * 1000;
  const at = (daysAhead, hour) => {
    const d = new Date(Date.now() + daysAhead * day);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  await models.Event.create([
    { title: 'Demo Gathering', description: 'A fictional event for the demo.', location: '100 Example Street', date: at(7, 18), createdBy: adminId },
    { title: 'Demo Planning Meeting', description: 'Fictional. Nothing here is real.', location: 'Online', date: at(14, 19), createdBy: adminId }
  ]);
  await models.Announcement.create({
    title: 'Welcome to the demo',
    body: '<p>This is a demonstration site. Every person, email address and phone number here is fictional.</p>',
    createdBy: adminId
  });

  console.log(`Done: ${demoMembers.length} fictional members, 2 events, 1 announcement.`);
  console.log('Log in as demo-admin@example.com with the DEMO_ADMIN_PASSWORD you set.');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  try { await mongoose.disconnect(); } catch (e) { /* not connected */ }
  process.exit(1);
});
