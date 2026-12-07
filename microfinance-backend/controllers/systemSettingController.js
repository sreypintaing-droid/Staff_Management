const SystemSetting = require('../models/SystemSetting');
const asyncHandler = require('../middleware/asyncHandler');
const { recordActivity } = require('../services/auditService');
const { success } = require('../utils/responseHandler');

const getSettings = asyncHandler(async (_req, res) => {
  const settings = await SystemSetting.findOne({ key: 'default' });
  return success(res, 'System settings retrieved successfully.', settings || {
    institutionName: process.env.INSTITUTION_NAME || 'Mekong Microfinance',
    currency: process.env.CURRENCY || 'USD',
    notifications: true
  });
});

const updateSettings = asyncHandler(async (req, res) => {
  const settings = await SystemSetting.findOneAndUpdate(
    { key: 'default' },
    { $set: {
      institutionName: req.body.institutionName,
      currency: req.body.currency,
      notifications: req.body.notifications
    } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  await recordActivity({
    user: req.user,
    action: 'update_settings',
    module: 'settings',
    recordId: settings.key,
    description: 'Updated institution settings.',
    ipAddress: req.ip
  });
  return success(res, 'System settings updated successfully.', settings);
});

module.exports = { getSettings, updateSettings };
