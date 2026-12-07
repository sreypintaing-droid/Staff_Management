const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const Disbursement = require('../models/Disbursement');
const RepaymentSchedule = require('../models/RepaymentSchedule');
const Payment = require('../models/Payment');
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const Branch = require('../models/Branch');
const SystemSetting = require('../models/SystemSetting');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter } = require('../middleware/roleMiddleware');
const { customerResponse, loanResponse, scheduleResponse, paymentResponse } = require('../utils/records');
const { fromCents } = require('../utils/money');
const { dateOnly } = require('../utils/dateHelper');
const { success } = require('../utils/responseHandler');

const loadSnapshot = asyncHandler(async (req, res) => {
  const includePayments = ['admin', 'finance_staff', 'branch_manager'].includes(req.user.role);
  const includeDisbursements = ['admin', 'finance_staff', 'branch_manager'].includes(req.user.role);
  const [customers, loans, schedules, payments, disbursements, users, followUps, branches, systemSettings, currentBranch] = await Promise.all([
    Customer.find(recordFilter(req.user, ['createdBy', 'assignedTo'])).sort({ createdAt: -1 }).limit(1000),
    Loan.find(recordFilter(req.user, ['officer', 'assignedTo'])).sort({ applicationDate: -1 }).limit(1000).populate('officer', 'fullName'),
    RepaymentSchedule.find(recordFilter(req.user, ['assignedTo'])).sort({ dueDate: 1, installmentNumber: 1 }).limit(5000),
    includePayments ? Payment.find(recordFilter(req.user, ['assignedTo'])).sort({ paymentDate: -1 }).limit(5000).populate('recordedBy', 'fullName') : [],
    includeDisbursements ? Disbursement.find(recordFilter(req.user, ['assignedTo'])).sort({ disbursementDate: -1 }).limit(1000).populate('recordedBy', 'fullName') : [],
    req.user.role === 'admin' ? User.find().sort({ createdAt: -1 }).limit(500) : [],
    ActivityLog.find({ ...recordFilter(req.user, ['userId']), action: 'follow_up' }).sort({ timestamp: -1 }).limit(200).populate('userId', 'fullName'),
    ['admin', 'branch_manager'].includes(req.user.role)
      ? Branch.find(req.user.role === 'admin' ? {} : { branchId: req.user.branchId }).sort({ name: 1 })
      : [],
    SystemSetting.findOne({ key: 'default' }),
    req.user.branchId ? Branch.findOne({ branchId: req.user.branchId }).select('name') : null
  ]);
  const today = dateOnly(new Date());
  const loanRows = loans.map((record) => {
    const value = loanResponse(record);
    value.status = value.status.replace(/(^|_)(\w)/g, (_match, separator, letter) => `${separator ? ' ' : ''}${letter.toUpperCase()}`);
    value.officer = record.officer ? record.officer.fullName : '';
    value.disbursedDate = value.disbursementDate;
    value.approvedDate = value.approvalDate;
    return value;
  });
  const scheduleRows = schedules.map((record) => {
    if (record.remainingCents > 0 && record.dueDate < today) record.status = 'overdue';
    const value = scheduleResponse(record);
    value.status = value.status[0].toUpperCase() + value.status.slice(1);
    return value;
  });
  const paymentRows = payments.map((record) => ({
    ...paymentResponse(record),
    receivedBy: record.recordedBy ? record.recordedBy.fullName : ''
  }));
  const disbursementRows = disbursements.map((record) => ({
    id: record.disbursementId,
    loanId: record.loanPublicId,
    customerId: record.customerPublicId,
    amount: fromCents(record.amountCents),
    date: record.disbursementDate,
    method: record.disbursementMethod === 'bank_transfer' ? 'Bank Transfer' : record.disbursementMethod,
    reference: record.transactionReference,
    status: record.status === 'successful' ? 'Successful' : 'Reversed',
    recordedBy: record.recordedBy ? record.recordedBy.fullName : ''
  }));
  const userRows = users.map((user) => ({
    id: user.userId, name: user.fullName, email: user.email,
    username: user.username,
    role: ({ admin: 'Admin', loan_officer: 'Loan Officer', finance_staff: 'Finance Staff', branch_manager: 'Branch Manager' })[user.role],
    status: user.isActive ? 'Active' : 'Inactive', lastLogin: user.lastLogin || null
  }));
  const followUpRows = followUps.map((log) => ({
    id: String(log._id),
    loanId: log.recordId,
    customerId: loans.find((loan) => loan.loanId === log.recordId)?.customerPublicId || '',
    date: log.timestamp,
    note: log.description,
    by: log.userId ? log.userId.fullName : 'System'
  }));
  return success(res, 'Application data loaded.', {
    customers: customers.map(customerResponse),
    loans: loanRows,
    schedules: scheduleRows,
    payments: paymentRows,
    disbursements: disbursementRows,
    users: userRows,
    branches: branches.map((branch) => ({
      branchId: branch.branchId,
      name: branch.name,
      address: branch.address,
      managerId: branch.managerId ? String(branch.managerId) : null,
      status: branch.status
    })),
    followUps: followUpRows,
    settings: {
      institutionName: systemSettings ? systemSettings.institutionName : process.env.INSTITUTION_NAME || 'Mekong Microfinance',
      branchName: currentBranch ? currentBranch.name : (req.user.role === 'admin' ? 'All branches' : 'Unassigned'),
      currency: systemSettings ? systemSettings.currency : process.env.CURRENCY || 'USD',
      interestMethod: 'Flat rate',
      notifications: systemSettings ? systemSettings.notifications : true,
      serverManaged: true
    },
    truncated: customers.length === 1000 || loans.length === 1000 || schedules.length === 5000
  });
});

module.exports = { loadSnapshot };
