const mongoose = require('mongoose');
const { fromCents } = require('./money');

function publicQuery(Model, value, publicField) {
  if (mongoose.isValidObjectId(value)) {
    return Model.findOne({ $or: [{ [publicField]: value }, { _id: value }] });
  }
  return Model.findOne({ [publicField]: value });
}

function customerResponse(record) {
  const value = record.toObject ? record.toObject() : record;
  return {
    id: value.customerId,
    customerId: value.customerId,
    fullName: value.fullName,
    name: value.fullName,
    gender: value.gender,
    dateOfBirth: value.dateOfBirth,
    dob: value.dateOfBirth,
    phone: value.phone,
    email: value.email,
    address: value.address,
    identityNumber: value.identityNumber,
    identity: value.identityNumber,
    occupation: value.occupation,
    registrationDate: value.registrationDate,
    registered: value.registrationDate,
    status: value.status === 'active' ? 'Active' : 'Inactive',
    branchId: value.branchId
  };
}

function loanResponse(record) {
  const value = record.toObject ? record.toObject() : record;
  return {
    id: value.loanId,
    loanId: value.loanId,
    customerId: value.customerPublicId,
    requestedAmount: fromCents(value.requestedAmountCents),
    approvedAmount: value.approvedAmountCents === null ? null : fromCents(value.approvedAmountCents),
    amount: fromCents(value.approvedAmountCents || value.requestedAmountCents),
    interestRate: value.interestRateBps / 100,
    rate: value.interestRateBps / 100,
    interestMethod: value.interestMethod,
    method: value.interestMethod === 'flat' ? 'Flat rate' : 'Reducing balance',
    loanTermMonths: value.loanTermMonths,
    term: value.loanTermMonths,
    paymentFrequency: value.paymentFrequency,
    frequency: value.paymentFrequency,
    loanPurpose: value.loanPurpose,
    purpose: value.loanPurpose,
    applicationDate: value.applicationDate,
    approvalDate: value.approvalDate,
    disbursementDate: value.disbursementDate,
    totalInterest: fromCents(value.totalInterestCents),
    totalRepayment: fromCents(value.totalRepaymentCents),
    remainingBalance: fromCents(value.remainingBalanceCents),
    outstanding: fromCents(value.remainingBalanceCents),
    status: value.status,
    reviewedBy: value.reviewedBy,
    approvedBy: value.approvedBy,
    notes: value.notes,
    branchId: value.branchId
  };
}

function scheduleResponse(record) {
  const value = record.toObject ? record.toObject() : record;
  return {
    id: value.scheduleId,
    scheduleId: value.scheduleId,
    loanId: value.loanPublicId,
    customerId: value.customerPublicId,
    installmentNumber: value.installmentNumber,
    installment: value.installmentNumber,
    dueDate: value.dueDate,
    principalAmount: fromCents(value.principalCents),
    principal: fromCents(value.principalCents),
    interestAmount: fromCents(value.interestCents),
    interest: fromCents(value.interestCents),
    totalDue: fromCents(value.totalDueCents),
    amountPaid: fromCents(value.amountPaidCents),
    remainingAmount: fromCents(value.remainingCents),
    remaining: fromCents(value.remainingCents),
    status: value.status
  };
}

function paymentResponse(record) {
  const value = record.toObject ? record.toObject() : record;
  return {
    id: value.paymentId,
    paymentId: value.paymentId,
    receiptNumber: value.receiptNumber,
    receiptNo: value.receiptNumber,
    loanId: value.loanPublicId,
    customerId: value.customerPublicId,
    scheduleId: value.scheduleId,
    amountPaid: fromCents(value.amountPaidCents),
    amount: fromCents(value.amountPaidCents),
    remainingBalanceAfter: fromCents(value.remainingBalanceAfterCents),
    paymentDate: value.paymentDate,
    date: value.paymentDate,
    paymentMethod: value.paymentMethod,
    method: value.paymentMethod,
    transactionReference: value.transactionReference,
    reference: value.transactionReference,
    recordedBy: value.recordedBy,
    notes: value.notes,
    allocations: (value.allocations || []).map((allocation) => ({
      scheduleId: allocation.schedulePublicId,
      amountPaid: fromCents(allocation.amountCents)
    }))
  };
}

module.exports = { publicQuery, customerResponse, loanResponse, scheduleResponse, paymentResponse };
