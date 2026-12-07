const Loan = require('../models/Loan');
const Payment = require('../models/Payment');
const RepaymentSchedule = require('../models/RepaymentSchedule');
const { runTransaction } = require('./transactionService');
const { refreshScheduleStatus } = require('./repaymentService');
const { recordActivity } = require('./auditService');

async function recordPayment({ loan, user, amountCents, paymentDate, paymentMethod, transactionReference, notes, ipAddress }) {
  return runTransaction(async (session) => {
    const currentLoan = await Loan.findById(loan._id).session(session);
    if (!currentLoan || currentLoan.status !== 'active') {
      const error = new Error('Payments can only be recorded against active loans.');
      error.status = 409;
      throw error;
    }
    const schedules = await RepaymentSchedule.find({
      loanId: currentLoan._id,
      remainingCents: { $gt: 0 },
      branchId: currentLoan.branchId
    }).sort({ dueDate: 1, installmentNumber: 1 }).session(session);
    const balance = schedules.reduce((sum, item) => sum + item.remainingCents, 0);
    if (amountCents > balance) {
      const error = new Error('Payment amount exceeds the outstanding loan balance.');
      error.status = 422;
      throw error;
    }
    let unallocated = amountCents;
    const allocations = [];
    for (const schedule of schedules) {
      if (!unallocated) break;
      const amount = Math.min(unallocated, schedule.remainingCents);
      schedule.amountPaidCents += amount;
      schedule.remainingCents -= amount;
      refreshScheduleStatus(schedule);
      await schedule.save({ session });
      allocations.push({ scheduleId: schedule._id, schedulePublicId: schedule.scheduleId, amountCents: amount });
      unallocated -= amount;
    }
    if (unallocated !== 0 || !allocations.length) {
      const error = new Error('Payment could not be allocated to the repayment schedule.');
      error.status = 409;
      throw error;
    }
    const payment = await Payment.create([{
      loanId: currentLoan._id,
      loanPublicId: currentLoan.loanId,
      customerId: currentLoan.customerId,
      customerPublicId: currentLoan.customerPublicId,
      scheduleId: allocations[0].scheduleId,
      amountPaidCents: amountCents,
      remainingBalanceAfterCents: balance - amountCents,
      paymentDate,
      paymentMethod,
      transactionReference,
      recordedBy: user._id,
      notes,
      allocations,
      createdBy: user._id,
      assignedTo: currentLoan.assignedTo || currentLoan.officer,
      branchId: currentLoan.branchId
    }], { session });
    currentLoan.remainingBalanceCents = balance - amountCents;
    if (currentLoan.remainingBalanceCents === 0) currentLoan.status = 'completed';
    await currentLoan.save({ session });
    await recordActivity({
      user,
      action: 'record_payment',
      module: 'payments',
      recordId: payment[0].paymentId,
      description: `Recorded a payment for loan ${currentLoan.loanId}.`,
      ipAddress
    }, { session });
    return payment[0];
  });
}

module.exports = { recordPayment };
