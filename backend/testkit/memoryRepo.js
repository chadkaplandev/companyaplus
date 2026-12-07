'use strict';

const { EDITABLE_FIELDS } = require('../intake/fields');
const { demoMembers } = require('../seed/demoMembers');

// An in-memory stand-in for intake/mongoRepo.js so the tests need no database.
// It records every write so a test can prove "nothing was written".
function createMemoryRepo(seed = demoMembers) {
  let nextId = 1;
  const newId = () => String(nextId++).padStart(24, '0'); // 24 hex-looking digits, like a real id

  const members = new Map();
  const audits = [];
  const writes = []; // every create / update / delete on members

  const blank = {};
  EDITABLE_FIELDS.forEach((f) => { blank[f] = ''; });
  const add = (m) => {
    const id = newId();
    members.set(id, { ...blank, role: 'member', ...m, id });
    return id;
  };
  seed.forEach(add);

  const copy = (m) => (m ? { ...m } : null);

  return {
    // test helpers
    members,
    audits,
    writes,
    idOf: (first, last) => [...members.values()].find((m) => m.firstName === first && m.lastName === last)?.id,
    byEmail: (email) => [...members.values()].find((m) => m.email === email),
    count: () => members.size,

    // the real interface
    isValidId: (id) => /^[0-9a-f]{24}$/i.test(String(id)),
    async listMembers() { return [...members.values()].map(copy); },
    async getMember(id) { return copy(members.get(String(id))); },
    async findByEmail(email) { return copy([...members.values()].find((m) => m.email === email)); },
    async createMember(values) {
      const id = add({ ...values });
      writes.push({ op: 'create', id });
      return id;
    },
    async updateMember(id, values) {
      const m = members.get(id);
      if (!m) throw new Error('Member not found');
      Object.assign(m, values);
      writes.push({ op: 'update', id });
    },
    async deleteMember(id) {
      if (!members.delete(id)) throw new Error('Member not found');
      writes.push({ op: 'delete', id });
    },
    async createAudit(entry) {
      if (this.failAudit) throw new Error('audit down');
      const id = `a${audits.length + 1}`;
      audits.push({ _id: id, ...entry, createdAt: new Date() });
      return id;
    },
    async finishAudit(id, patch) {
      Object.assign(audits.find((a) => a._id === id), patch);
    },
    async listAudit(limit) {
      return audits.filter((a) => a.status !== 'pending').slice(-limit).reverse();
    }
  };
}

module.exports = { createMemoryRepo };
