const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true },
  institutionName: { type: String, trim: true, maxlength: 120, default: 'Mekong Microfinance' },
  currency: { type: String, enum: ['USD', 'KHR'], default: 'USD' },
  notifications: { type: Boolean, default: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('SystemSetting', systemSettingSchema);
