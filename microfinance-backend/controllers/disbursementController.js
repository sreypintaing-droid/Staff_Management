const Loan = require('../models/Loan');
const Disbursement = require('../models/Disbursement');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { runTransaction } = require('../services/transactionService');
const { createScheduleForLoan } = require('../services/repaymentService');
const { recordActivity } = require('../services/auditService');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { publicQuery, loanResponse } = require('../utils/records');
const { toCents, fromCents } = require('../utils/money');
const { parseDate } = require('../utils/dateHelper');

function response(record) {
  const value = record.toObject ? record.toObject() : record;
  return {
    id: value.disbursementId,
    disbursementId: value.disbursementId,
    loanId: value.loanPublicId,
    customerId: value.customerPublicId,
    amount: fromCents(value.amountCents),
    disbursementDate: value.disbursementDate,
    date: value.disbursementDate,
    disbursementMethod: value.disbursementMethod,
    method: value.disbursementMethod,
    transactionReference: value.transactionReference,
    reference: value.transactionReference,
    recordedBy: value.recordedBy,
    status: value.status
  };
}

async function findDisbursement(req) {
  const record = await publicQuery(Disbursement, req.params.id, 'disbursementId');
  if (!record) {
    const error = new Error('Disbursement not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, record, ['assignedTo']);
  return record;
}

const createDisbursement = asyncHandler(async (req, res) => {
  const loan = await publicQuery(Loan, req.body.loanId, 'loanId');
  if (!loan) {
    const error = new Error('Loan not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, loan, ['officer', 'assignedTo']);
  const amountCents = toCents(req.body.amount, 'amount');
  if (loan.status !== 'approved') {
    const error = new Error('Only approved loans can be disbursed.');
    error.status = 409;
    throw error;
  }
  if (amountCents !== loan.approvedAmountCents) {
    const error = new Error('Disbursement amount must equal the approved loan amount.');
    error.status = 422;
    throw error;
  }

  const result = await runTransaction(async (session) => {
    const currentLoan = await Loan.findById(loan._id).session(session);
    if (!currentLoan || currentLoan.status !== 'approved') {
      const error = new Error('Loan is no longer eligible for disbursement.');
      error.status = 409;
      throw error;
    }
    const disbursement = await Disbursement.create([{
      loanId: currentLoan._id,
      loanPublicId: currentLoan.loanId,
      customerId: currentLoan.customerId,
      customerPublicId: currentLoan.customerPublicId,
      amountCents,
      disbursementDate: parseDate(req.body.disbursementDate, 'disbursementDate'),
      disbursementMethod: req.body.disbursementMethod,
      transactionReference: req.body.transactionReference.trim(),
      recordedBy: req.user._id,
      notes: req.body.notes || '',
      createdBy: req.user._id,
      assignedTo: currentLoan.assignedTo || currentLoan.officer,
      branchId: currentLoan.branchId
    }], { session });
    const calculated = await createScheduleForLoan(currentLoan, disbursement[0].disbursementDate, session);
    currentLoan.status = 'active';
    currentLoan.disbursementDate = disbursement[0].disbursementDate;
    await currentLoan.save({ session });
    await recordActivity({
      user: req.user,
      action: 'disburse',
      module: 'disbursements',
      recordId: disbursement[0].disbursementId,
      description: `Disbursed loan ${currentLoan.loanId}.`,
      ipAddress: req.ip
    }, { session });
    return { disbursement: disbursement[0], loan: currentLoan, scheduleCount: calculated.schedule.length };
  });
  return success(res, 'Loan disbursed and repayment schedule generated.', {
    ...response(result.disbursement),
    scheduleCount: result.scheduleCount,
    loan: loanResponse(result.loan)
  }, 201);
});

const listDisbursements = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['assignedTo']) };
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  if (req.query.status) filter.status = req.query.status;
  const [records, total] = await Promise.all([
    Disbursement.find(filter).sort({ disbursementDate: -1 }).skip(skip).limit(limit),
    Disbursement.countDocuments(filter)
  ]);
  return success(res, 'Disbursements retrieved successfully.', records.map(response), 200, pageMeta(page, limit, total));
});

const getDisbursement = asyncHandler(async (req, res) => success(res, 'Disbursement retrieved successfully.', response(await findDisbursement(req))));

const getLoanDisbursement = asyncHandler(async (req, res) => {
  const loan = await publicQuery(Loan, req.params.loanId, 'loanId');
  if (!loan) return res.status(404).json({ success: false, message: 'Loan not found.' });
  assertRecordAccess(req.user, loan, ['officer', 'assignedTo']);
  const record = await Disbursement.findOne({ loanId: loan._id, ...recordFilter(req.user, ['assignedTo']) });
  if (!record) return res.status(404).json({ success: false, message: 'Disbursement not found.' });
  return success(res, 'Loan disbursement retrieved successfully.', response(record));
});

module.exports = { createDisbursement, listDisbursements, getDisbursement, getLoanDisbursement };
