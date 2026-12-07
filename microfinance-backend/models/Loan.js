const mongoose = require('mongoose');
const generateId = require('../utils/generateId');

const loanSchema = new mongoose.Schema({
  loanId: { type: String, unique: true, default: () => generateId('LN') },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  customerPublicId: { type: String, required: true, index: true },
  requestedAmountCents: { type: Number, required: true, min: 1 },
  approvedAmountCents: { type: Number, default: null, min: 1 },
  interestRateBps: { type: Number, required: true, min: 0, max: 10000 },
  interestMethod: { type: String, enum: ['flat', 'reducing_balance'], default: 'flat' },
  loanTermMonths: { type: Number, required: true, min: 1, max: 120 },
  paymentFrequency: { type: String, enum: ['weekly', 'bi_weekly', 'monthly'], required: true },
  loanPurpose: { type: String, required: true, trim: true, maxlength: 500 },
  applicationDate: { type: Date, default: Date.now },
  approvalDate: { type: Date, default: null },
  disbursementDate: { type: Date, default: null },
  maturityDate: { type: Date, default: null },
  totalInterestCents: { type: Number, default: 0, min: 0 },
  totalRepaymentCents: { type: Number, default: 0, min: 0 },
  remainingBalanceCents: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ['pending', 'under_review', 'approved', 'rejected', 'active', 'completed'], default: 'pending', index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
  notes: { type: String, trim: true, maxlength: 1000, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  officer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  branchId: { type: String, trim: true, default: null, index: true }
}, { timestamps: true, versionKey: false });

loanSchema.index({ customerPublicId: 1, status: 1 });
loanSchema.index({ applicationDate: -1 });

module.exports = mongoose.model('Loan', loanSchema);
