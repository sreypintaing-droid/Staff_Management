const RepaymentSchedule = require('../models/RepaymentSchedule');
const { calculateLoan } = require('./loanCalculationService');
const { dateOnly } = require('../utils/dateHelper');

async function createScheduleForLoan(loan, disbursementDate, session) {
  const calculated = calculateLoan({
    principalCents: loan.approvedAmountCents,
    annualInterestRate: loan.interestRateBps / 100,
    loanTermMonths: loan.loanTermMonths,
    paymentFrequency: loan.paymentFrequency,
    interestMethod: loan.interestMethod,
    disbursementDate: dateOnly(disbursementDate).toISOString().slice(0, 10)
  });
  const rows = calculated.schedule.map((item) => ({
    loanId: loan._id,
    loanPublicId: loan.loanId,
    customerId: loan.customerId,
    customerPublicId: loan.customerPublicId,
    installmentNumber: item.installmentNumber,
    dueDate: item.dueDate,
    principalCents: item.principalCents,
    interestCents: item.interestCents,
    totalDueCents: item.totalDueCents,
    remainingCents: item.totalDueCents,
    createdBy: loan.createdBy || loan.officer,
    assignedTo: loan.assignedTo || loan.officer,
    branchId: loan.branchId
  }));
  await RepaymentSchedule.insertMany(rows, { session });
  loan.totalInterestCents = calculated.totalInterestCents;
  loan.totalRepaymentCents = calculated.totalRepaymentCents;
  loan.remainingBalanceCents = calculated.totalRepaymentCents;
  loan.maturityDate = rows[rows.length - 1].dueDate;
  return calculated;
}

function refreshScheduleStatus(schedule, now = dateOnly(new Date())) {
  if (schedule.remainingCents === 0) schedule.status = 'paid';
  else if (schedule.amountPaidCents > 0) schedule.status = schedule.dueDate < now ? 'overdue' : 'partial';
  else schedule.status = schedule.dueDate < now ? 'overdue' : 'pending';
}

module.exports = { createScheduleForLoan, refreshScheduleStatus };
