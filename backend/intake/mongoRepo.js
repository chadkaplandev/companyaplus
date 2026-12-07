'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { EDITABLE_FIELDS } = require('./fields');

const MEMBER_FIELDS = ['role', ...EDITABLE_FIELDS].join(' ');

// The only place the intake feature touches MongoDB. Tests use an in-memory copy of this same interface.
function createMongoRepo({ mongoose, User, AuditLog }) {
  const toMember = (doc) => {
    if (!doc) return null;
    const o = doc.toObject ? doc.toObject() : doc;
    const m = { id: String(o._id), role: o.role || 'member' };
    EDITABLE_FIELDS.forEach((f) => { m[f] = o[f] === undefined || o[f] === null ? '' : o[f]; });
    return m;
  };

  const isValidId = (id) => mongoose.isValidObjectId(id) && String(id).length === 24;

  return {
    isValidId,

    async listMembers() {
      const docs = await User.find().select(MEMBER_FIELDS);
      return docs.map(toMember);
    },

    async getMember(id) {
      if (!isValidId(id)) return null;
      return toMember(await User.findById(id).select(MEMBER_FIELDS));
    },

    async findByEmail(email) {
      return toMember(await User.findOne({ email }).select(MEMBER_FIELDS));
    },

    // new members get a random password nobody knows. They choose their own with "Forgot password?",
    // exactly like the CSV import does.
    async createMember(values) {
      const password = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
      const doc = await User.create({ ...values, password, role: 'member' });
      return String(doc._id);
    },

    async updateMember(id, values) {
      const res = await User.updateOne({ _id: id }, { $set: values }, { runValidators: true });
      if (!res.matchedCount) throw new Error('Member not found');
    },

    async deleteMember(id) {
      const res = await User.deleteOne({ _id: id });
      if (!res.deletedCount) throw new Error('Member not found');
    },

    async createAudit(entry) {
      const doc = await AuditLog.create(entry);
      return String(doc._id);
    },

    async finishAudit(id, patch) {
      await AuditLog.updateOne({ _id: id }, { $set: patch });
    },

    async listAudit(limit) {
      const docs = await AuditLog.find({ status: { $ne: 'pending' } }).sort({ createdAt: -1 }).limit(limit);
      return docs.map((d) => d.toObject());
    }
  };
}

module.exports = { createMongoRepo };
