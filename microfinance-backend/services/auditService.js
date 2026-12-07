const ActivityLog = require('../models/ActivityLog');

async function recordActivity({ user, action, module, recordId = '', description, ipAddress = '' }, options = {}) {
  return ActivityLog.create([{
    userId: user ? user._id : null,
    username: user ? user.username : '',
    role: user ? user.role : null,
    action,
    module,
    recordId,
    description,
    branchId: user ? user.branchId || null : null,
    ipAddress,
    success: true
  }], options.session ? { session: options.session } : {}).then((rows) => rows[0]);
}

async function recordFailedActivity({ username = '', user = null, module, description, ipAddress = '' }) {
  return ActivityLog.create({
    userId: user ? user._id : null,
    username: user ? user.username : username,
    role: user ? user.role : null,
    action: 'failed_login',
    module,
    description,
    branchId: user ? user.branchId || null : null,
    ipAddress,
    success: false
  });
}

module.exports = { recordActivity, recordFailedActivity };
