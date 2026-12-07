const mongoose = require('mongoose');
const generateId = require('../utils/generateId');

const disbursementSchema = new mongoose.Schema({
  disbursementId: { type: String, unique: true, default: () => generateId('DSB') },
  loanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan', required: true, unique: true },
  loanPublicId: { type: String, required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  customerPublicId: { type: String, required: true, index: true },
  amountCents: { type: Number, required: true, min: 1 },
  disbursementDate: { type: Date, required: true },
  disbursementMethod: { type: String, enum: ['cash', 'bank_transfer', 'other'], required: true },
  transactionReference: { type: String, trim: true, maxlength: 120, default: '' },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['successful', 'reversed'], default: 'successful' },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  branchId: { type: String, trim: true, default: null, index: true }
}, { timestamps: true, versionKey: false });

disbursementSchema.index({ transactionReference: 1 }, {
  unique: true,
  partialFilterExpression: { transactionReference: { $type: 'string', $gt: '' } }
});

module.exports = mongoose.model('Disbursement', disbursementSchema);
