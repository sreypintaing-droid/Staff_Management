const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const Disbursement = require('../models/Disbursement');
const Payment = require('../models/Payment');
const RepaymentSchedule = require('../models/RepaymentSchedule');
const ActivityLog = require('../models/ActivityLog');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter } = require('../middleware/roleMiddleware');
const { success } = require('../utils/responseHandler');
const { fromCents } = require('../utils/money');
const { dateOnly } = require('../utils/dateHelper');

const summary = asyncHandler(async (req, res) => {
  const customerScope = recordFilter(req.user, ['createdBy', 'assignedTo']);
  const loanScope = recordFilter(req.user, ['officer', 'assignedTo']);
  const paymentScope = recordFilter(req.user, ['assignedTo']);
  const scheduleScope = recordFilter(req.user, ['assignedTo']);
  const disbursementScope = recordFilter(req.user, ['assignedTo']);
  const today = dateOnly(new Date());
  const canViewFinanceMetrics = req.user.role !== 'loan_officer';
  const [customers, statusCounts, disbursements, payments, schedules, overdueGroups] = await Promise.all([
    Customer.countDocuments({ ...customerScope, status: 'active' }),
    Loan.aggregate([
      { $match: loanScope },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    canViewFinanceMetrics ? Disbursement.aggregate([
      { $match: { ...disbursementScope, status: 'successful' } },
      { $group: { _id: null, amountCents: { $sum: '$amountCents' }, count: { $sum: 1 } } }
    ]) : [],
    canViewFinanceMetrics ? Payment.aggregate([
      { $match: paymentScope },
      { $group: { _id: null, amountCents: { $sum: '$amountPaidCents' }, count: { $sum: 1 } } }
    ]) : [],
    RepaymentSchedule.aggregate([
      { $match: { ...scheduleScope, remainingCents: { $gt: 0 } } },
      { $group: { _id: null, outstandingCents: { $sum: '$remainingCents' } } }
    ]),
    RepaymentSchedule.aggregate([
      { $match: { ...scheduleScope, dueDate: { $lt: today }, remainingCents: { $gt: 0 } } },
      { $group: { _id: '$loanPublicId' } }
    ])
  ]);
  const count = Object.fromEntries(statusCounts.map((item) => [item._id, item.count]));
  const totalDisbursed = disbursements[0] || { amountCents: 0, count: 0 };
  const totalPayments = payments[0] || { amountCents: 0, count: 0 };
  return success(res, 'Dashboard summary retrieved successfully.', {
    totalCustomers: customers,
    activeLoans: count.active || 0,
    pendingApplications: (count.pending || 0) + (count.under_review || 0),
    approvedLoans: count.approved || 0,
    totalDisbursedAmount: fromCents(totalDisbursed.amountCents),
    totalPaymentsCollected: fromCents(totalPayments.amountCents),
    outstandingBalance: fromCents(schedules[0] ? schedules[0].outstandingCents : 0),
    overdueLoans: overdueGroups.length,
    countsByStatus: count
  });
});

const loanStatistics = asyncHandler(async (req, res) => {
  const rows = await Loan.aggregate([
    { $match: recordFilter(req.user, ['officer', 'assignedTo']) },
    { $group: { _id: '$status', count: { $sum: 1 }, requestedCents: { $sum: '$requestedAmountCents' }, approvedCents: { $sum: { $ifNull: ['$approvedAmountCents', 0] } } } },
    { $sort: { _id: 1 } }
  ]);
  return success(res, 'Loan statistics retrieved successfully.', rows.map((row) => ({
    status: row._id,
    count: row.count,
    requestedAmount: fromCents(row.requestedCents),
    approvedAmount: fromCents(row.approvedCents)
  })));
});

const paymentStatistics = asyncHandler(async (req, res) => {
  const rows = await Payment.aggregate([
    { $match: recordFilter(req.user, ['assignedTo']) },
    { $group: { _id: '$paymentMethod', count: { $sum: 1 }, amountCents: { $sum: '$amountPaidCents' } } },
    { $sort: { _id: 1 } }
  ]);
  return success(res, 'Payment statistics retrieved successfully.', rows.map((row) => ({
    paymentMethod: row._id,
    count: row.count,
    amount: fromCents(row.amountCents)
  })));
});

const monthlyStatistics = asyncHandler(async (req, res) => {
  const disbursementScope = recordFilter(req.user, ['assignedTo']);
  const paymentScope = recordFilter(req.user, ['assignedTo']);
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const [loans, payments] = await Promise.all([
    Disbursement.aggregate([
      { $match: { ...disbursementScope, disbursementDate: { $gte: from }, status: 'successful' } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$disbursementDate' } }, count: { $sum: 1 }, amountCents: { $sum: '$amountCents' } } }
    ]),
    Payment.aggregate([
      { $match: { ...paymentScope, paymentDate: { $gte: from } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paymentDate' } }, count: { $sum: 1 }, amountCents: { $sum: '$amountPaidCents' } } }
    ])
  ]);
  const byMonth = new Map();
  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = date.toISOString().slice(0, 7);
    byMonth.set(key, { month: key, disbursements: 0, payments: 0, disbursementCount: 0, paymentCount: 0 });
  }
  loans.forEach((row) => {
    const item = byMonth.get(row._id);
    if (item) { item.disbursements = fromCents(row.amountCents); item.disbursementCount = row.count; }
  });
  payments.forEach((row) => {
    const item = byMonth.get(row._id);
    if (item) { item.payments = fromCents(row.amountCents); item.paymentCount = row.count; }
  });
  return success(res, 'Monthly statistics retrieved successfully.', [...byMonth.values()]);
});

const recentActivities = asyncHandler(async (req, res) => {
  const logs = await ActivityLog.find(recordFilter(req.user, ['userId'])).sort({ timestamp: -1 }).limit(20)
    .populate('userId', 'fullName userId');
  return success(res, 'Recent activities retrieved successfully.', logs.map((log) => ({
    action: log.action,
    module: log.module,
    recordId: log.recordId,
    description: log.description,
    timestamp: log.timestamp,
    user: log.userId ? log.userId.fullName : 'Unknown'
  })));
});

module.exports = { summary, loanStatistics, paymentStatistics, monthlyStatistics, recentActivities };
