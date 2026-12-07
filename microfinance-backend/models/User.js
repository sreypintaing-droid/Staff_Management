const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const generateId = require('../utils/generateId');

const userSchema = new mongoose.Schema({
  userId: { type: String, unique: true, default: () => generateId('USR') },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  username: { type: String, required: true, trim: true, lowercase: true, unique: true, minlength: 3, maxlength: 50 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  password: { type: String, required: true, select: false, minlength: 8 },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  role: { type: String, enum: ['admin', 'loan_officer', 'finance_staff', 'branch_manager'], required: true },
  branchId: { type: String, trim: true, default: null, index: true },
  isActive: { type: Boolean, default: true, index: true },
  lastLogin: { type: Date, default: null },
  tokenVersion: { type: Number, default: 0, select: false },
  passwordChangedAt: { type: Date, default: null, select: false }
}, { timestamps: true, versionKey: false });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.verifyPassword = function verifyPassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password;
    delete ret.tokenVersion;
    return ret;
  }
});

module.exports = mongoose.model('User', userSchema);
