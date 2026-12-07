const User = require('../models/User');
const Branch = require('../models/Branch');
const ActivityLog = require('../models/ActivityLog');
const asyncHandler = require('../middleware/asyncHandler');
const { branchFilter, assertBranchAccess } = require('../middleware/roleMiddleware');
const { recordActivity } = require('../services/auditService');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { publicQuery } = require('../utils/records');

function response(user) {
  return {
    id: user.userId,
    userId: user.userId,
    fullName: user.fullName,
    name: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    role: user.role,
    branchId: user.branchId,
    isActive: user.isActive,
    status: user.isActive ? 'Active' : 'Inactive',
    createdAt: user.createdAt,
    lastLogin: user.lastLogin
  };
}

function findUser(id) {
  return publicQuery(User, id, 'userId').select('+tokenVersion');
}

const createUser = asyncHandler(async (req, res) => {
  const branchId = req.body.branchId || null;
  if (req.body.role !== 'admin' && !branchId) {
    const error = new Error('A branch is required for non-admin accounts.');
    error.status = 422;
    throw error;
  }
  if (branchId && !(await Branch.exists({ branchId, status: 'active' }))) {
    const error = new Error('The selected branch is unavailable.');
    error.status = 422;
    throw error;
  }
  const record = await User.create({
    fullName: req.body.fullName,
    username: req.body.username,
    email: req.body.email,
    password: req.body.password,
    phone: req.body.phone || '',
    role: req.body.role,
    branchId,
    isActive: req.body.isActive !== false
  });
  if (record.role === 'branch_manager') {
    await Branch.updateOne({ branchId: record.branchId }, { $set: { managerId: record._id } });
  }
  await recordActivity({ user: req.user, action: 'create_user', module: 'users', recordId: record.userId, description: `Created user ${record.userId} with role ${record.role}.`, ipAddress: req.ip });
  return success(res, 'User created successfully.', response(record), 201);
});

const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...branchFilter(req.user) };
  if (req.query.role) filter.role = req.query.role;
  if (req.query.branchId) filter.branchId = req.query.branchId;
  if (req.query.status) filter.isActive = req.query.status === 'active';
  if (req.query.search) {
    const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 100);
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ fullName: regex }, { username: regex }, { email: regex }, { userId: regex }];
  }
  const [records, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);
  return success(res, 'Users retrieved successfully.', records.map(response), 200, pageMeta(page, limit, total));
});

const getUser = asyncHandler(async (req, res) => {
  const record = await findUser(req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'User not found.' });
  assertBranchAccess(req.user, record);
  return success(res, 'User retrieved successfully.', response(record));
});

const updateUser = asyncHandler(async (req, res) => {
  const record = await findUser(req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'User not found.' });
  assertBranchAccess(req.user, record);
  const previousBranchId = record.branchId;
  ['fullName', 'username', 'email', 'phone', 'branchId'].forEach((field) => {
    if (req.body[field] !== undefined) record[field] = req.body[field];
  });
  if (record.role !== 'admin' && !record.branchId) {
    const error = new Error('A branch is required for non-admin accounts.');
    error.status = 422;
    throw error;
  }
  if (record.branchId && !(await Branch.exists({ branchId: record.branchId, status: 'active' }))) {
    const error = new Error('The selected branch is unavailable.');
    error.status = 422;
    throw error;
  }
  const branchChanged = previousBranchId !== record.branchId;
  if (branchChanged) record.tokenVersion += 1;
  await record.save();
  if (record.role === 'branch_manager' && branchChanged) {
    if (previousBranchId) await Branch.updateOne({ branchId: previousBranchId, managerId: record._id }, { $set: { managerId: null } });
    if (record.branchId) await Branch.updateOne({ branchId: record.branchId }, { $set: { managerId: record._id } });
  }
  await recordActivity({ user: req.user, action: 'update_user', module: 'users', recordId: record.userId, description: `Updated user ${record.userId}.`, ipAddress: req.ip });
  return success(res, 'User updated successfully.', response(record));
});

const updateStatus = asyncHandler(async (req, res) => {
  const record = await findUser(req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'User not found.' });
  if (String(record._id) === String(req.user._id) && req.body.isActive === false) {
    const error = new Error('You cannot deactivate your own account.');
    error.status = 409;
    throw error;
  }
  record.isActive = req.body.isActive;
  record.tokenVersion += 1;
  await record.save();
  await recordActivity({ user: req.user, action: 'change_user_status', module: 'users', recordId: record.userId, description: `Changed active status for user ${record.userId}.`, ipAddress: req.ip });
  return success(res, 'User status updated successfully.', response(record));
});

const updateRole = asyncHandler(async (req, res) => {
  const record = await findUser(req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'User not found.' });
  if (String(record._id) === String(req.user._id) && req.body.role !== 'admin') {
    const error = new Error('You cannot remove your own administrator role.');
    error.status = 409;
    throw error;
  }
  if (req.body.role !== 'admin' && !record.branchId) {
    const error = new Error('Assign a branch before assigning a non-admin role.');
    error.status = 422;
    throw error;
  }
  const previousRole = record.role;
  const previousBranchId = record.branchId;
  record.role = req.body.role;
  if (record.role === 'admin') record.branchId = null;
  record.tokenVersion += 1;
  await record.save();
  if (previousRole === 'branch_manager' && previousBranchId && record.role !== 'branch_manager') {
    await Branch.updateOne({ branchId: previousBranchId, managerId: record._id }, { $set: { managerId: null } });
  }
  if (record.role === 'branch_manager' && record.branchId) {
    await Branch.updateOne({ branchId: record.branchId }, { $set: { managerId: record._id } });
  }
  await recordActivity({ user: req.user, action: 'change_user_role', module: 'users', recordId: record.userId, description: `Assigned role ${record.role} to user ${record.userId}.`, ipAddress: req.ip });
  return success(res, 'User role updated successfully.', response(record));
});

const resetPassword = asyncHandler(async (req, res) => {
  const record = await findUser(req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'User not found.' });
  record.password = req.body.newPassword;
  record.passwordChangedAt = new Date();
  record.tokenVersion += 1;
  await record.save();
  await recordActivity({ user: req.user, action: 'reset_user_password', module: 'users', recordId: record.userId, description: `Reset password for user ${record.userId}.`, ipAddress: req.ip });
  return success(res, 'Password reset successfully. The new password must be delivered to the user through a secure channel.', {});
});

const listActivity = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...branchFilter(req.user) };
  if (req.query.module) filter.module = req.query.module;
  if (req.query.userId) filter.userId = req.query.userId;
  const [records, total] = await Promise.all([
    ActivityLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit).populate('userId', 'fullName userId'),
    ActivityLog.countDocuments(filter)
  ]);
  const data = records.map((item) => ({
    user: item.userId ? { id: item.userId.userId, fullName: item.userId.fullName } : {
      username: item.username,
      role: item.role
    },
    username: item.username,
    role: item.role,
    action: item.action, module: item.module, recordId: item.recordId,
    description: item.description, timestamp: item.timestamp, branchId: item.branchId,
    ipAddress: item.ipAddress, success: item.success
  }));
  return success(res, 'Activity logs retrieved successfully.', data, 200, pageMeta(page, limit, total));
});

module.exports = { createUser, listUsers, getUser, updateUser, updateStatus, updateRole, resetPassword, listActivity };
