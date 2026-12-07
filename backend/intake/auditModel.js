'use strict';

// Audit log for roster changes made through the intake feature (FR-11).
// createdAt is the "when". approvedBy is the admin who approved it, checked against the database at apply time.
// The pasted text itself is NOT stored, only a hash and the request id, to keep personal details out of the log (NFR-1).
function buildAuditModel(mongoose) {
  if (mongoose.models.RosterAudit) return mongoose.models.RosterAudit;

  const schema = new mongoose.Schema({
    proposalId: { type: String, default: '' },
    action: { type: String, enum: ['add', 'update', 'remove'], required: true },
    status: { type: String, enum: ['pending', 'applied', 'rejected', 'failed'], required: true },
    memberId: { type: String, default: null },
    memberName: { type: String, default: '' },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    edited: { type: Boolean, default: false },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedByName: { type: String, default: '' },
    source: {
      requestId: { type: String, required: true },
      sha256: { type: String, required: true }
    }
  }, { timestamps: true });

  schema.index({ createdAt: -1 });
  return mongoose.model('RosterAudit', schema);
}

module.exports = { buildAuditModel };
