const RepaymentSchedule = require('../models/RepaymentSchedule');
const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { fromCents } = require('../utils/money');
const { dateOnly } = require('../utils/dateHelper');
const { publicQuery } = require('../utils/records');
const { recordActivity } = require('../services/auditService');

const listOverdue = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const today = dateOnly(new Date());
  const filter = { ...recordFilter(req.user, ['assignedTo']), dueDate: { $lt: today }, remainingCents: { $gt: 0 } };
  if (req.query.startDate) filter.dueDate.$gte = new Date(`${req.query.startDate}T00:00:00.000Z`);
  if (req.query.endDate) filter.dueDate.$lte = new Date(`${req.query.endDate}T23:59:59.999Z`);
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  const [records, total] = await Promise.all([
    RepaymentSchedule.find(filter).sort({ dueDate: 1 }).skip(skip).limit(limit),
    RepaymentSchedule.countDocuments(filter)
  ]);
  const data = await Promise.all(records.map(async (record) => {
    const [customer, loan] = await Promise.all([
      Customer.findById(record.customerId).select('customerId fullName phone'),
      Loan.findById(record.loanId).select('loanId')
    ]);
    assertRecordAccess(req.user, record, ['assignedTo']);
    const daysOverdue = Math.max(0, Math.floor((today - record.dueDate) / 86400000));
    if (req.query.minDays && daysOverdue < Number(req.query.minDays)) return null;
    if (req.query.maxDays && daysOverdue > Number(req.query.maxDays)) return null;
    return {
      scheduleId: record.scheduleId,
      customerName: customer ? customer.fullName : '',
      customerId: customer ? customer.customerId : record.customerPublicId,
      phoneNumber: customer ? customer.phone : '',
      loanId: loan ? loan.loanId : record.loanPublicId,
      installmentNumber: record.installmentNumber,
      dueDate: record.dueDate,
      amountDue: fromCents(record.totalDueCents),
      amountPaid: fromCents(record.amountPaidCents),
      remainingAmount: fromCents(record.remainingCents),
      daysOverdue
    };
  }));
  const filtered = data.filter(Boolean);
  return success(res, 'Overdue installments retrieved successfully.', filtered, 200, pageMeta(page, limit, total));
});

const getOverdueLoan = asyncHandler(async (req, res) => {
  const today = dateOnly(new Date());
  const filter = {
    ...recordFilter(req.user, ['assignedTo']),
    loanPublicId: req.params.loanId,
    dueDate: { $lt: today },
    remainingCents: { $gt: 0 }
  };
  const records = await RepaymentSchedule.find(filter).sort({ dueDate: 1 });
  if (!records.length) return success(res, 'No overdue installments found.', []);
  const loan = await Loan.findById(records[0].loanId);
  assertRecordAccess(req.user, loan, ['officer', 'assignedTo']);
  const customer = await Customer.findById(loan.customerId);
  return success(res, 'Overdue loan details retrieved successfully.', {
    loanId: loan.loanId,
    customerName: customer.fullName,
    phoneNumber: customer.phone,
    overdueInstallments: records.map((record) => ({
      scheduleId: record.scheduleId,
      dueDate: record.dueDate,
      amountDue: fromCents(record.totalDueCents),
      amountPaid: fromCents(record.amountPaidCents),
      remainingAmount: fromCents(record.remainingCents),
      daysOverdue: Math.max(0, Math.floor((today - record.dueDate) / 86400000))
    }))
  });
});

const overdueSummary = asyncHandler(async (req, res) => {
  const today = dateOnly(new Date());
  const rows = await RepaymentSchedule.aggregate([
    { $match: { ...recordFilter(req.user, ['assignedTo']), dueDate: { $lt: today }, remainingCents: { $gt: 0 } } },
    { $group: { _id: '$loanPublicId', installments: { $sum: 1 }, overdueAmountCents: { $sum: '$remainingCents' }, oldestDueDate: { $min: '$dueDate' } } }
  ]);
  return success(res, 'Overdue summary retrieved successfully.', {
    overdueLoans: rows.length,
    overdueInstallments: rows.reduce((sum, row) => sum + row.installments, 0),
    overdueAmount: fromCents(rows.reduce((sum, row) => sum + row.overdueAmountCents, 0))
  });
});

const addFollowUp = asyncHandler(async (req, res) => {
  const loan = await publicQuery(Loan, req.params.loanId, 'loanId');
  if (!loan) return res.status(404).json({ success: false, message: 'Loan not found.' });
  assertRecordAccess(req.user, loan, ['officer', 'assignedTo']);
  const log = await recordActivity({
    user: req.user,
    action: 'follow_up',
    module: 'overdue',
    recordId: loan.loanId,
    description: req.body.note.trim(),
    ipAddress: req.ip
  });
  return success(res, 'Follow-up note recorded successfully.', {
    id: String(log._id),
    loanId: loan.loanId,
    customerId: loan.customerPublicId,
    date: log.timestamp,
    note: log.description
  }, 201);
});

module.exports = { listOverdue, getOverdueLoan, overdueSummary, addFollowUp };
