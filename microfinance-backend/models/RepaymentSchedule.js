const mongoose = require('mongoose');
const generateId = require('../utils/generateId');

const scheduleSchema = new mongoose.Schema({
  scheduleId: { type: String, unique: true, default: () => generateId('SCH') },
  loanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan', required: true, index: true },
  loanPublicId: { type: String, required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  customerPublicId: { type: String, required: true, index: true },
  installmentNumber: { type: Number, required: true, min: 1 },
  dueDate: { type: Date, required: true, index: true },
  principalCents: { type: Number, required: true, min: 0 },
  interestCents: { type: Number, required: true, min: 0 },
  totalDueCents: { type: Number, required: true, min: 1 },
  amountPaidCents: { type: Number, default: 0, min: 0 },
  remainingCents: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['pending', 'partial', 'paid', 'overdue'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  branchId: { type: String, trim: true, default: null, index: true }
}, { timestamps: true, versionKey: false });

scheduleSchema.index({ loanId: 1, installmentNumber: 1 }, { unique: true });
scheduleSchema.index({ dueDate: 1, status: 1 });

module.exports = mongoose.model('RepaymentSchedule', scheduleSchema);
