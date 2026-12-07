const mongoose = require('mongoose');
const generateId = require('../utils/generateId');

const customerSchema = new mongoose.Schema({
  customerId: { type: String, unique: true, default: () => generateId('CUS') },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  gender: { type: String, enum: ['Female', 'Male', 'Other'], required: true },
  dateOfBirth: { type: Date, required: true },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
  address: { type: String, required: true, trim: true, maxlength: 500 },
  identityNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 80 },
  occupation: { type: String, required: true, trim: true, maxlength: 120 },
  registrationDate: { type: Date, default: Date.now },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  branchId: { type: String, trim: true, default: null, index: true },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true }
}, { timestamps: true, versionKey: false });

customerSchema.index({ identityNumber: 1 }, { unique: true });
customerSchema.index({ fullName: 'text', phone: 'text', customerId: 'text' });

module.exports = mongoose.model('Customer', customerSchema);
