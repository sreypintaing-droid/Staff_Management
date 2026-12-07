const Branch = require('../models/Branch');
const User = require('../models/User');
const mongoose = require('mongoose');
const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/responseHandler');
const { recordActivity } = require('../services/auditService');

function response(branch) {
  return {
    branchId: branch.branchId,
    name: branch.name,
    address: branch.address,
    managerId: branch.managerId ? String(branch.managerId) : null,
    status: branch.status,
    createdAt: branch.createdAt
  };
}

async function findManager(managerId) {
  if (!managerId) return null;
  const filter = mongoose.isValidObjectId(managerId)
    ? { $or: [{ userId: managerId }, { _id: managerId }] }
    : { userId: managerId };
  const manager = await User.findOne(filter).select('+tokenVersion');
  if (!manager || manager.role !== 'branch_manager' || !manager.isActive) {
    const error = new Error('An active branch manager account is required.');
    error.status = 422;
    throw error;
  }
  return manager;
}

const listBranches = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { branchId: req.user.branchId };
  const branches = await Branch.find(filter).sort({ name: 1 });
  return success(res, 'Branches retrieved successfully.', branches.map(response));
});

const createBranch = asyncHandler(async (req, res) => {
  const manager = req.body.managerId ? await findManager(req.body.managerId) : null;
  if (manager && manager.branchId && manager.branchId !== req.body.branchId) {
    const error = new Error('The manager is already assigned to another branch.');
    error.status = 409;
    throw error;
  }
  const branch = await Branch.create({
    branchId: req.body.branchId,
    name: req.body.name,
    address: req.body.address || ''
  });
  if (manager) {
    manager.branchId = branch.branchId;
    manager.tokenVersion += 1;
    await manager.save();
    branch.managerId = manager._id;
    await branch.save();
  }
  await recordActivity({
    user: req.user,
    action: 'create_branch',
    module: 'branches',
    recordId: branch.branchId,
    description: `Created branch ${branch.branchId}.`,
    ipAddress: req.ip
  });
  return success(res, 'Branch created successfully.', response(branch), 201);
});

const updateBranch = asyncHandler(async (req, res) => {
  const branch = await Branch.findOne({ branchId: req.params.branchId });
  if (!branch) return res.status(404).json({ success: false, message: 'Branch not found.' });
  if (req.body.name !== undefined) branch.name = req.body.name;
  if (req.body.address !== undefined) branch.address = req.body.address;
  if (req.body.status !== undefined) branch.status = req.body.status;
  if (req.body.managerId !== undefined) {
    const previousManagerId = branch.managerId;
    const manager = req.body.managerId ? await findManager(req.body.managerId) : null;
    if (manager) {
      if (manager.branchId && manager.branchId !== branch.branchId) {
        const error = new Error('The manager is already assigned to another branch.');
        error.status = 409;
        throw error;
      }
      if (previousManagerId && (!manager || String(previousManagerId) !== String(manager._id))) {
        const previousManager = await User.findById(previousManagerId).select('+tokenVersion');
        if (previousManager && previousManager.branchId === branch.branchId) {
          previousManager.branchId = null;
          previousManager.tokenVersion += 1;
          await previousManager.save();
        }
      }
      manager.branchId = branch.branchId;
      manager.tokenVersion += 1;
      await manager.save();
    }
    branch.managerId = manager ? manager._id : null;
  }
  await branch.save();
  await recordActivity({
    user: req.user,
    action: 'update_branch',
    module: 'branches',
    recordId: branch.branchId,
    description: `Updated branch ${branch.branchId}.`,
    ipAddress: req.ip
  });
  return success(res, 'Branch updated successfully.', response(branch));
});

module.exports = { listBranches, createBranch, updateBranch };
