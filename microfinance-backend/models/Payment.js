const mongoose = require('mongoose');
const generateId = require('../utils/generateId');

const paymentSchema = new mongoose.Schema({
  paymentId: { type: String, unique: true, default: () => generateId('PAY') },
  receiptNumber: { type: String, unique: true, default: () => generateId('RCP') },
  loanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan', required: true, index: true },
  loanPublicId: { type: String, required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  customerPublicId: { type: String, required: true, index: true },
  scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'RepaymentSchedule', default: null },
  amountPaidCents: { type: Number, required: true, min: 1 },
  remainingBalanceAfterCents: { type: Number, required: true, min: 0 },
  paymentDate: { type: Date, required: true },
  paymentMethod: { type: String, enum: ['cash', 'bank_transfer', 'other'], required: true },
  transactionReference: { type: String, trim: true, maxlength: 120, default: '' },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  allocations: [{
    scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'RepaymentSchedule', required: true },
    schedulePublicId: { type: String, required: true },
    amountCents: { type: Number, required: true, min: 1 }
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  branchId: { type: String, trim: true, default: null, index: true }
}, { timestamps: true, versionKey: false });

paymentSchema.index({ transactionReference: 1 }, {
  unique: true,
  partialFilterExpression: { transactionReference: { $type: 'string', $gt: '' } }
});
paymentSchema.index({ paymentDate: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
