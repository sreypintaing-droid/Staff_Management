const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema({
  branchId: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  address: { type: String, trim: true, maxlength: 500, default: '' },
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('Branch', branchSchema);
