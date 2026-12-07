const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const Payment = require('../models/Payment');
const ActivityLog = require('../models/ActivityLog');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { recordActivity } = require('../services/auditService');
const { pagination, pageMeta } = require('../utils/pagination');
const { success } = require('../utils/responseHandler');
const { customerResponse, publicQuery, loanResponse, paymentResponse } = require('../utils/records');
const { fromCents } = require('../utils/money');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const createCustomer = asyncHandler(async (req, res) => {
  const data = req.body;
  const record = await Customer.create({
    fullName: data.fullName,
    gender: data.gender,
    dateOfBirth: data.dateOfBirth,
    phone: data.phone,
    email: data.email || '',
    address: data.address,
    identityNumber: data.identityNumber,
    occupation: data.occupation,
    registrationDate: data.registrationDate || new Date(),
    createdBy: req.user._id,
    assignedTo: req.user.role === 'admin' ? (data.assignedTo || req.user._id) : req.user._id,
    branchId: req.user.role === 'admin' ? (data.branchId || null) : req.user.branchId
  });
  await recordActivity({ user: req.user, action: 'create', module: 'customers', recordId: record.customerId, description: `Created customer ${record.customerId}.`, ipAddress: req.ip });
  return success(res, 'Customer created successfully.', customerResponse(record), 201);
});

const listCustomers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = { ...recordFilter(req.user, ['createdBy', 'assignedTo']) };
  if (req.query.status) filter.status = req.query.status.toLowerCase();
  if (req.query.gender) filter.gender = req.query.gender;
  if (req.query.registrationStart || req.query.registrationEnd) {
    filter.registrationDate = {};
    if (req.query.registrationStart) filter.registrationDate.$gte = new Date(`${req.query.registrationStart}T00:00:00.000Z`);
    if (req.query.registrationEnd) filter.registrationDate.$lte = new Date(`${req.query.registrationEnd}T23:59:59.999Z`);
  }
  if (req.query.search) {
    const expression = new RegExp(escapeRegex(String(req.query.search).slice(0, 100)), 'i');
    filter.$or = [{ fullName: expression }, { phone: expression }, { customerId: expression }];
  }
  const [records, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Customer.countDocuments(filter)
  ]);
  return success(res, 'Customers retrieved successfully.', records.map(customerResponse), 200, pageMeta(page, limit, total));
});

const getCustomer = asyncHandler(async (req, res) => {
  const record = await publicQuery(Customer, req.params.id, 'customerId');
  if (!record) return res.status(404).json({ success: false, message: 'Customer not found.' });
  assertRecordAccess(req.user, record, ['createdBy', 'assignedTo']);
  return success(res, 'Customer retrieved successfully.', customerResponse(record));
});

const updateCustomer = asyncHandler(async (req, res) => {
  const record = await publicQuery(Customer, req.params.id, 'customerId');
  if (!record) return res.status(404).json({ success: false, message: 'Customer not found.' });
  assertRecordAccess(req.user, record, ['createdBy', 'assignedTo']);
  const fields = ['fullName', 'gender', 'dateOfBirth', 'phone', 'email', 'address', 'identityNumber', 'occupation'];
  fields.forEach((field) => {
    if (req.body[field] !== undefined) record[field] = req.body[field];
  });
  record.updatedBy = req.user._id;
  await record.save();
  await recordActivity({ user: req.user, action: 'update', module: 'customers', recordId: record.customerId, description: `Updated customer ${record.customerId}.`, ipAddress: req.ip });
  return success(res, 'Customer updated successfully.', customerResponse(record));
});

const updateCustomerStatus = asyncHandler(async (req, res) => {
  const record = await publicQuery(Customer, req.params.id, 'customerId');
  if (!record) return res.status(404).json({ success: false, message: 'Customer not found.' });
  assertRecordAccess(req.user, record, ['createdBy', 'assignedTo']);
  record.status = req.body.status;
  record.updatedBy = req.user._id;
  await record.save();
  await recordActivity({ user: req.user, action: 'change_status', module: 'customers', recordId: record.customerId, description: `Set customer status to ${record.status}.`, ipAddress: req.ip });
  return success(res, 'Customer status updated successfully.', customerResponse(record));
});

async function findCustomer(req) {
  const record = await publicQuery(Customer, req.params.id, 'customerId');
  if (!record) {
    const error = new Error('Customer not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, record, ['createdBy', 'assignedTo']);
  return record;
}

const customerLoans = asyncHandler(async (req, res) => {
  const customer = await findCustomer(req);
  const filter = { customerId: customer._id, ...recordFilter(req.user, ['officer', 'assignedTo']) };
  const records = await Loan.find(filter).sort({ applicationDate: -1 });
  return success(res, 'Customer loans retrieved successfully.', records.map(loanResponse));
});

const customerPayments = asyncHandler(async (req, res) => {
  const customer = await findCustomer(req);
  const filter = { customerId: customer._id, ...recordFilter(req.user, ['assignedTo']) };
  const records = await Payment.find(filter).sort({ paymentDate: -1 });
  return success(res, 'Customer payments retrieved successfully.', records.map(paymentResponse));
});

const creditHistory = asyncHandler(async (req, res) => {
  const customer = await findCustomer(req);
  const filter = { customerId: customer._id, ...recordFilter(req.user, ['officer', 'assignedTo']) };
  const [loans, payments, activities] = await Promise.all([
    Loan.find(filter).sort({ applicationDate: -1 }),
    Payment.find(filter).sort({ paymentDate: -1 }),
    ActivityLog.find({ ...recordFilter(req.user, ['userId']), recordId: customer.customerId }).sort({ timestamp: -1 }).limit(50)
  ]);
  return success(res, 'Customer credit history retrieved successfully.', {
    customer: customerResponse(customer),
    loans: loans.map(loanResponse),
    payments: payments.map(paymentResponse),
    totalBorrowed: fromCents(loans.reduce((sum, loan) => sum + (loan.approvedAmountCents || loan.requestedAmountCents), 0)),
    totalPaid: fromCents(payments.reduce((sum, payment) => sum + payment.amountPaidCents, 0)),
    activities
  });
});

module.exports = { createCustomer, listCustomers, getCustomer, updateCustomer, updateCustomerStatus, customerLoans, customerPayments, creditHistory };
