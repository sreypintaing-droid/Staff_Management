const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  username: { type: String, trim: true, maxlength: 254, default: '' },
  role: { type: String, enum: ['admin', 'loan_officer', 'finance_staff', 'branch_manager', null], default: null },
  action: { type: String, required: true, trim: true, maxlength: 80 },
  module: { type: String, required: true, trim: true, maxlength: 80 },
  recordId: { type: String, trim: true, maxlength: 80, default: '' },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  timestamp: { type: Date, default: Date.now, index: true },
  branchId: { type: String, trim: true, default: null, index: true },
  ipAddress: { type: String, trim: true, maxlength: 64, default: '' },
  success: { type: Boolean, default: true, index: true }
}, { versionKey: false });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
