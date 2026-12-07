const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const RepaymentSchedule = require('../models/RepaymentSchedule');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { calculateLoan, rateToBasisPoints } = require('../services/loanCalculationService');
const { recordActivity } = require('../services/auditService');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { publicQuery, loanResponse, scheduleResponse } = require('../utils/records');
const { toCents, fromCents } = require('../utils/money');
const { parseDate } = require('../utils/dateHelper');

function escaped(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function findLoan(req) {
  const record = await publicQuery(Loan, req.params.id, 'loanId');
  if (!record) {
    const error = new Error('Loan not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, record, ['officer', 'assignedTo']);
  return record;
}

const calculate = asyncHandler(async (req, res) => {
  const result = calculateLoan({
    principalCents: toCents(req.body.principalAmount, 'principalAmount'),
    annualInterestRate: req.body.annualInterestRate,
    loanTermMonths: Number(req.body.loanTermMonths),
    paymentFrequency: req.body.paymentFrequency,
    interestMethod: req.body.interestMethod,
    disbursementDate: req.body.disbursementDate
  });
  const data = {
    principalAmount: fromCents(result.principalCents),
    annualInterestRate: result.annualInterestRateBps / 100,
    loanTermMonths: result.loanTermMonths,
    paymentFrequency: result.paymentFrequency,
    interestMethod: result.interestMethod,
    installmentCount: result.installmentCount,
    totalInterest: fromCents(result.totalInterestCents),
    totalRepayment: fromCents(result.totalRepaymentCents),
    installmentAmount: fromCents(result.installmentAmountCents),
    schedule: result.schedule.map((item) => ({
      installmentNumber: item.installmentNumber,
      dueDate: item.dueDate,
      principalAmount: fromCents(item.principalCents),
      interestAmount: fromCents(item.interestCents),
      totalDue: fromCents(item.totalDueCents)
    }))
  };
  return success(res, 'Loan estimate calculated successfully.', data);
});

const createLoan = asyncHandler(async (req, res) => {
  const customer = await publicQuery(Customer, req.body.customerId, 'customerId');
  if (!customer || customer.status !== 'active') {
    const error = new Error('An active customer is required for a loan application.');
    error.status = 422;
    throw error;
  }
  assertRecordAccess(req.user, customer, ['createdBy', 'assignedTo']);
  const record = await Loan.create({
    customerId: customer._id,
    customerPublicId: customer.customerId,
    requestedAmountCents: toCents(req.body.requestedAmount, 'requestedAmount'),
    interestRateBps: rateToBasisPoints(req.body.interestRate),
    interestMethod: req.body.interestMethod || 'flat',
    loanTermMonths: Number(req.body.loanTermMonths),
    paymentFrequency: req.body.paymentFrequency,
    loanPurpose: req.body.loanPurpose,
    applicationDate: req.body.applicationDate ? parseDate(req.body.applicationDate, 'applicationDate') : new Date(),
    notes: req.body.notes || '',
    officer: req.user._id,
    createdBy: req.user._id,
    assignedTo: req.user._id,
    branchId: req.user.role === 'admin' ? (req.body.branchId || customer.branchId || null) : req.user.branchId
  });
  await recordActivity({ user: req.user, action: 'create_application', module: 'loans', recordId: record.loanId, description: `Created loan application ${record.loanId}.`, ipAddress: req.ip });
  return success(res, 'Loan application created successfully.', loanResponse(record), 201);
});

const listLoans = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['officer', 'assignedTo']) };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.applicationStart || req.query.applicationEnd) {
    filter.applicationDate = {};
    if (req.query.applicationStart) filter.applicationDate.$gte = new Date(`${req.query.applicationStart}T00:00:00.000Z`);
    if (req.query.applicationEnd) filter.applicationDate.$lte = new Date(`${req.query.applicationEnd}T23:59:59.999Z`);
  }
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  if (req.query.search) {
    const regex = new RegExp(escaped(String(req.query.search).slice(0, 100)), 'i');
    const customers = await Customer.find({ ...recordFilter(req.user, ['createdBy', 'assignedTo']), fullName: regex }).select('_id');
    filter.$or = [{ loanId: regex }, { customerId: { $in: customers.map((customer) => customer._id) } }];
  }
  const [records, total] = await Promise.all([
    Loan.find(filter).sort({ applicationDate: -1 }).skip(skip).limit(limit),
    Loan.countDocuments(filter)
  ]);
  return success(res, 'Loans retrieved successfully.', records.map(loanResponse), 200, pageMeta(page, limit, total));
});

const getLoan = asyncHandler(async (req, res) => {
  const record = await findLoan(req);
  return success(res, 'Loan retrieved successfully.', loanResponse(record));
});

const updateLoan = asyncHandler(async (req, res) => {
  const record = await findLoan(req);
  if (record.status !== 'pending' && record.status !== 'under_review') {
    const error = new Error('Only pending applications may be edited.');
    error.status = 409;
    throw error;
  }
  if (req.user.role !== 'admin' && String(record.officer) !== String(req.user._id)) {
    const error = new Error('You may only update applications you created.');
    error.status = 403;
    throw error;
  }
  if (req.body.requestedAmount !== undefined) record.requestedAmountCents = toCents(req.body.requestedAmount, 'requestedAmount');
  if (req.body.interestRate !== undefined) record.interestRateBps = rateToBasisPoints(req.body.interestRate);
  if (req.body.interestMethod !== undefined) record.interestMethod = req.body.interestMethod;
  if (req.body.loanTermMonths !== undefined) record.loanTermMonths = Number(req.body.loanTermMonths);
  if (req.body.paymentFrequency !== undefined) record.paymentFrequency = req.body.paymentFrequency;
  if (req.body.loanPurpose !== undefined) record.loanPurpose = req.body.loanPurpose;
  if (req.body.notes !== undefined) record.notes = req.body.notes;
  await record.save();
  await recordActivity({ user: req.user, action: 'update_application', module: 'loans', recordId: record.loanId, description: `Updated loan application ${record.loanId}.`, ipAddress: req.ip });
  return success(res, 'Loan application updated successfully.', loanResponse(record));
});

const changeLoanStatus = asyncHandler(async (req, res) => {
  const record = await findLoan(req);
  const nextStatus = req.body.status;
  if (!['under_review', 'approved', 'rejected'].includes(nextStatus)) {
    const error = new Error('status must be under_review, approved, or rejected.');
    error.status = 422;
    throw error;
  }
  if (!['pending', 'under_review'].includes(record.status)) {
    const error = new Error('This loan application has already reached a final decision.');
    error.status = 409;
    throw error;
  }
  record.reviewedBy = req.user._id;
  if (nextStatus === 'approved') {
    record.approvedAmountCents = req.body.approvedAmount === undefined
      ? record.requestedAmountCents
      : toCents(req.body.approvedAmount, 'approvedAmount');
    if (record.approvedAmountCents < 1 || record.approvedAmountCents > record.requestedAmountCents) {
      const error = new Error('approvedAmount must be greater than zero and cannot exceed requestedAmount.');
      error.status = 422;
      throw error;
    }
    record.status = 'approved';
    record.approvedBy = req.user._id;
    record.approvalDate = new Date();
  } else if (nextStatus === 'rejected') {
    if (!String(req.body.rejectionReason || '').trim()) {
      const error = new Error('rejectionReason is required when rejecting an application.');
      error.status = 422;
      throw error;
    }
    record.status = 'rejected';
    record.rejectedBy = req.user._id;
    record.rejectionReason = req.body.rejectionReason;
  } else {
    record.status = 'under_review';
  }
  await record.save();
  await recordActivity({ user: req.user, action: nextStatus, module: 'loans', recordId: record.loanId, description: `${nextStatus} loan application ${record.loanId}.`, ipAddress: req.ip });
  return success(res, `Loan application ${nextStatus.replace('_', ' ')} successfully.`, loanResponse(record));
});

const loanSchedule = asyncHandler(async (req, res) => {
  const record = await findLoan(req);
  const schedule = await RepaymentSchedule.find({ loanId: record._id, ...recordFilter(req.user, ['assignedTo']) }).sort({ installmentNumber: 1 });
  return success(res, 'Loan repayment schedule retrieved successfully.', schedule.map(scheduleResponse));
});

module.exports = { calculate, createLoan, listLoans, getLoan, updateLoan, changeLoanStatus, loanSchedule };
