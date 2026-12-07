const RepaymentSchedule = require('../models/RepaymentSchedule');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { publicQuery, scheduleResponse } = require('../utils/records');
const { dateOnly } = require('../utils/dateHelper');

const listRepayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['assignedTo']) };
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.dueStart || req.query.dueEnd) {
    filter.dueDate = {};
    if (req.query.dueStart) filter.dueDate.$gte = new Date(`${req.query.dueStart}T00:00:00.000Z`);
    if (req.query.dueEnd) filter.dueDate.$lte = new Date(`${req.query.dueEnd}T23:59:59.999Z`);
  }
  const [records, total] = await Promise.all([
    RepaymentSchedule.find(filter).sort({ dueDate: 1, installmentNumber: 1 }).skip(skip).limit(limit),
    RepaymentSchedule.countDocuments(filter)
  ]);
  const today = dateOnly(new Date());
  const data = records.map((record) => {
    if (record.remainingCents > 0 && record.dueDate < today) record.status = 'overdue';
    return scheduleResponse(record);
  });
  return success(res, 'Repayment schedules retrieved successfully.', data, 200, pageMeta(page, limit, total));
});

const getRepayment = asyncHandler(async (req, res) => {
  const record = await publicQuery(RepaymentSchedule, req.params.id, 'scheduleId');
  if (!record) return res.status(404).json({ success: false, message: 'Repayment schedule not found.' });
  try {
    assertRecordAccess(req.user, record, ['assignedTo']);
  } catch (error) {
    if (error.status === 404) return res.status(404).json({ success: false, message: 'Repayment schedule not found.' });
    throw error;
  }
  if (record.remainingCents > 0 && record.dueDate < dateOnly(new Date())) record.status = 'overdue';
  return success(res, 'Repayment schedule retrieved successfully.', scheduleResponse(record));
});

const overdue = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const today = dateOnly(new Date());
  const filter = { ...recordFilter(req.user, ['assignedTo']), dueDate: { $lt: today }, remainingCents: { $gt: 0 } };
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  const [records, total] = await Promise.all([
    RepaymentSchedule.find(filter).sort({ dueDate: 1 }).skip(skip).limit(limit),
    RepaymentSchedule.countDocuments(filter)
  ]);
  const data = records.map((record) => ({
    ...scheduleResponse(record),
    daysOverdue: Math.floor((today - record.dueDate) / 86400000)
  }));
  return success(res, 'Overdue repayments retrieved successfully.', data, 200, pageMeta(page, limit, total));
});

const upcoming = asyncHandler(async (req, res) => {
  const horizon = new Date();
  horizon.setUTCDate(horizon.getUTCDate() + Math.min(365, Math.max(1, Number(req.query.days) || 30)));
  const filter = { ...recordFilter(req.user, ['assignedTo']), dueDate: { $gte: dateOnly(new Date()), $lte: horizon }, remainingCents: { $gt: 0 } };
  const records = await RepaymentSchedule.find(filter).sort({ dueDate: 1 }).limit(500);
  return success(res, 'Upcoming repayments retrieved successfully.', records.map(scheduleResponse));
});

module.exports = { listRepayments, getRepayment, overdue, upcoming };
