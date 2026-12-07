const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const Disbursement = require('../models/Disbursement');
const Payment = require('../models/Payment');
const RepaymentSchedule = require('../models/RepaymentSchedule');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter } = require('../middleware/roleMiddleware');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { fromCents } = require('../utils/money');
const { dateOnly } = require('../utils/dateHelper');

function dateFilter(field, query) {
  const filter = {};
  if (query.startDate || query.endDate) {
    filter[field] = {};
    if (query.startDate) filter[field].$gte = new Date(`${query.startDate}T00:00:00.000Z`);
    if (query.endDate) filter[field].$lte = new Date(`${query.endDate}T23:59:59.999Z`);
  }
  return filter;
}

function csvCell(value) {
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '');
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function sendReport(req, res, name, rows, columns, meta) {
  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
    return res.send([columns.map(([, title]) => csvCell(title)).join(','), ...rows.map((row) => columns.map(([key]) => csvCell(row[key])).join(','))].join('\r\n'));
  }
  return success(res, `${name} report generated successfully.`, rows, 200, meta);
}

const customers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['createdBy', 'assignedTo']), ...dateFilter('registrationDate', req.query) };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.gender) filter.gender = req.query.gender;
  const [items, total] = await Promise.all([
    Customer.find(filter).sort({ registrationDate: -1 }).skip(skip).limit(limit),
    Customer.countDocuments(filter)
  ]);
  const rows = items.map((item) => ({
    customerId: item.customerId, fullName: item.fullName, gender: item.gender, phone: item.phone,
    occupation: item.occupation, status: item.status, registrationDate: item.registrationDate
  }));
  return sendReport(req, res, 'customers', rows, [
    ['customerId', 'Customer ID'], ['fullName', 'Full name'], ['gender', 'Gender'],
    ['phone', 'Phone'], ['occupation', 'Occupation'], ['status', 'Status'], ['registrationDate', 'Registration date']
  ], pageMeta(page, limit, total));
});

const loans = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['officer', 'assignedTo']), ...dateFilter('applicationDate', req.query) };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  const [items, total] = await Promise.all([
    Loan.find(filter).sort({ applicationDate: -1 }).skip(skip).limit(limit),
    Loan.countDocuments(filter)
  ]);
  const rows = items.map((item) => ({
    loanId: item.loanId, customerId: item.customerPublicId, requestedAmount: fromCents(item.requestedAmountCents),
    approvedAmount: item.approvedAmountCents === null ? '' : fromCents(item.approvedAmountCents),
    status: item.status, applicationDate: item.applicationDate
  }));
  return sendReport(req, res, 'loans', rows, [
    ['loanId', 'Loan ID'], ['customerId', 'Customer ID'], ['requestedAmount', 'Requested amount'],
    ['approvedAmount', 'Approved amount'], ['status', 'Status'], ['applicationDate', 'Application date']
  ], pageMeta(page, limit, total));
});

const disbursements = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['assignedTo']), ...dateFilter('disbursementDate', req.query) };
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  const [items, total] = await Promise.all([
    Disbursement.find(filter).sort({ disbursementDate: -1 }).skip(skip).limit(limit),
    Disbursement.countDocuments(filter)
  ]);
  const rows = items.map((item) => ({
    disbursementId: item.disbursementId, loanId: item.loanPublicId, customerId: item.customerPublicId,
    amount: fromCents(item.amountCents), method: item.disbursementMethod,
    transactionReference: item.transactionReference, disbursementDate: item.disbursementDate
  }));
  return sendReport(req, res, 'disbursements', rows, [
    ['disbursementId', 'Disbursement ID'], ['loanId', 'Loan ID'], ['customerId', 'Customer ID'],
    ['amount', 'Amount'], ['method', 'Method'], ['transactionReference', 'Transaction reference'], ['disbursementDate', 'Date']
  ], pageMeta(page, limit, total));
});

const payments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['assignedTo']), ...dateFilter('paymentDate', req.query) };
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  if (req.query.paymentMethod) filter.paymentMethod = req.query.paymentMethod;
  const [items, total, totals] = await Promise.all([
    Payment.find(filter).sort({ paymentDate: -1 }).skip(skip).limit(limit),
    Payment.countDocuments(filter),
    Payment.aggregate([{ $match: filter }, { $group: { _id: null, amountCents: { $sum: '$amountPaidCents' } } }])
  ]);
  const rows = items.map((item) => ({
    paymentId: item.paymentId, receiptNumber: item.receiptNumber, loanId: item.loanPublicId,
    customerId: item.customerPublicId, amount: fromCents(item.amountPaidCents),
    paymentMethod: item.paymentMethod, transactionReference: item.transactionReference, paymentDate: item.paymentDate
  }));
  const meta = { ...pageMeta(page, limit, total), totalAmount: fromCents(totals[0] ? totals[0].amountCents : 0) };
  return sendReport(req, res, 'payments', rows, [
    ['paymentId', 'Payment ID'], ['receiptNumber', 'Receipt number'], ['loanId', 'Loan ID'],
    ['customerId', 'Customer ID'], ['amount', 'Amount'], ['paymentMethod', 'Method'],
    ['transactionReference', 'Reference'], ['paymentDate', 'Date']
  ], meta);
});

const outstanding = asyncHandler(async (req, res) => {
  const filter = { ...recordFilter(req.user, ['officer', 'assignedTo']), status: 'active', remainingBalanceCents: { $gt: 0 } };
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  const { page, limit, skip } = pagination(req.query);
  const [items, total, totals] = await Promise.all([
    Loan.find(filter).sort({ remainingBalanceCents: -1 }).skip(skip).limit(limit),
    Loan.countDocuments(filter),
    Loan.aggregate([{ $match: filter }, { $group: { _id: null, balanceCents: { $sum: '$remainingBalanceCents' } } }])
  ]);
  const rows = items.map((item) => ({
    loanId: item.loanId, customerId: item.customerPublicId,
    remainingBalance: fromCents(item.remainingBalanceCents), status: item.status, maturityDate: item.maturityDate
  }));
  return sendReport(req, res, 'outstanding', rows, [
    ['loanId', 'Loan ID'], ['customerId', 'Customer ID'], ['remainingBalance', 'Outstanding balance'],
    ['status', 'Status'], ['maturityDate', 'Maturity date']
  ], { ...pageMeta(page, limit, total), totalOutstanding: fromCents(totals[0] ? totals[0].balanceCents : 0) });
});

const overdue = asyncHandler(async (req, res) => {
  const today = dateOnly(new Date());
  const filter = { ...recordFilter(req.user, ['assignedTo']), dueDate: { $lt: today }, remainingCents: { $gt: 0 } };
  if (req.query.customerId) filter.customerPublicId = req.query.customerId;
  if (req.query.loanId) filter.loanPublicId = req.query.loanId;
  const { page, limit, skip } = pagination(req.query);
  const [items, total, totals] = await Promise.all([
    RepaymentSchedule.find(filter).sort({ dueDate: 1 }).skip(skip).limit(limit),
    RepaymentSchedule.countDocuments(filter),
    RepaymentSchedule.aggregate([{ $match: filter }, { $group: { _id: null, balanceCents: { $sum: '$remainingCents' } } }])
  ]);
  const rows = items.map((item) => ({
    scheduleId: item.scheduleId, loanId: item.loanPublicId, customerId: item.customerPublicId,
    dueDate: item.dueDate, remainingAmount: fromCents(item.remainingCents),
    daysOverdue: Math.floor((today - item.dueDate) / 86400000)
  }));
  return sendReport(req, res, 'overdue', rows, [
    ['scheduleId', 'Schedule ID'], ['loanId', 'Loan ID'], ['customerId', 'Customer ID'],
    ['dueDate', 'Due date'], ['remainingAmount', 'Remaining amount'], ['daysOverdue', 'Days overdue']
  ], { ...pageMeta(page, limit, total), totalOverdueAmount: fromCents(totals[0] ? totals[0].balanceCents : 0) });
});

module.exports = { customers, loans, disbursements, payments, outstanding, overdue };
