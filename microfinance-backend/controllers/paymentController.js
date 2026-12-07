const Loan = require('../models/Loan');
const Payment = require('../models/Payment');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { recordPayment } = require('../services/paymentService');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { publicQuery, paymentResponse } = require('../utils/records');
const { toCents } = require('../utils/money');
const { parseDate, dateOnly } = require('../utils/dateHelper');

async function findPayment(req) {
  const record = await publicQuery(Payment, req.params.id, 'paymentId');
  if (!record) {
    const error = new Error('Payment not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, record, ['assignedTo']);
  return record;
}

const createPayment = asyncHandler(async (req, res) => {
  const loan = await publicQuery(Loan, req.body.loanId, 'loanId');
  if (!loan) {
    const error = new Error('Loan not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, loan, ['officer', 'assignedTo']);
  const amountCents = toCents(req.body.amountPaid, 'amountPaid');
  const paymentDate = parseDate(req.body.paymentDate, 'paymentDate');
  if (paymentDate > dateOnly(new Date())) {
    const error = new Error('paymentDate cannot be in the future.');
    error.status = 422;
    throw error;
  }
  const result = await recordPayment({
    loan, user: req.user, amountCents, paymentDate,
    paymentMethod: req.body.paymentMethod,
    transactionReference: req.body.transactionReference.trim(),
    notes: req.body.notes || '',
    ipAddress: req.ip
  });
  return success(res, 'Payment recorded successfully.', paymentResponse(result), 201);
});

const listPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['assignedTo']) };
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  if (req.query.paymentMethod) filter.paymentMethod = req.query.paymentMethod;
  if (req.query.startDate || req.query.endDate) {
    filter.paymentDate = {};
    if (req.query.startDate) filter.paymentDate.$gte = new Date(`${req.query.startDate}T00:00:00.000Z`);
    if (req.query.endDate) filter.paymentDate.$lte = new Date(`${req.query.endDate}T23:59:59.999Z`);
  }
  const [records, total] = await Promise.all([
    Payment.find(filter).sort({ paymentDate: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter)
  ]);
  return success(res, 'Payments retrieved successfully.', records.map(paymentResponse), 200, pageMeta(page, limit, total));
});

const getPayment = asyncHandler(async (req, res) => success(res, 'Payment retrieved successfully.', paymentResponse(await findPayment(req))));

const getLoanPayments = asyncHandler(async (req, res) => {
  const loan = await publicQuery(Loan, req.params.loanId, 'loanId');
  if (!loan) return res.status(404).json({ success: false, message: 'Loan not found.' });
  assertRecordAccess(req.user, loan, ['officer', 'assignedTo']);
  const records = await Payment.find({ loanId: loan._id, ...recordFilter(req.user, ['assignedTo']) }).sort({ paymentDate: -1 });
  return success(res, 'Loan payments retrieved successfully.', records.map(paymentResponse));
});

module.exports = { createPayment, listPayments, getPayment, getLoanPayments, findPayment };
