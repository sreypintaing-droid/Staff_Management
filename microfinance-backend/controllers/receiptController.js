const PDFDocument = require('pdfkit');
const Payment = require('../models/Payment');
const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');
const { recordFilter, assertRecordAccess } = require('../middleware/roleMiddleware');
const { success } = require('../utils/responseHandler');
const { fromCents } = require('../utils/money');

async function receiptData(req) {
  const payment = await Payment.findOne({ receiptNumber: req.params.receiptNumber, ...recordFilter(req.user, ['assignedTo']) });
  if (!payment) {
    const error = new Error('Receipt not found.');
    error.status = 404;
    throw error;
  }
  assertRecordAccess(req.user, payment, ['assignedTo']);
  const [customer, loan, recorder] = await Promise.all([
    Customer.findById(payment.customerId),
    Loan.findById(payment.loanId),
    User.findById(payment.recordedBy)
  ]);
  if (!customer || !loan) {
    const error = new Error('Receipt details are unavailable.');
    error.status = 500;
    throw error;
  }
  return {
    institutionName: process.env.INSTITUTION_NAME || 'Microfinance Institution',
    receiptNumber: payment.receiptNumber,
    customerName: customer.fullName,
    customerId: customer.customerId,
    loanId: loan.loanId,
    paymentDate: payment.paymentDate,
    amountPaid: fromCents(payment.amountPaidCents),
    paymentMethod: payment.paymentMethod,
    remainingBalance: fromCents(payment.remainingBalanceAfterCents),
    recordedBy: recorder ? recorder.fullName : 'System user',
    transactionReference: payment.transactionReference
  };
}

const getReceipt = asyncHandler(async (req, res) => {
  return success(res, 'Receipt retrieved successfully.', await receiptData(req));
});

const getReceiptPdf = asyncHandler(async (req, res) => {
  const data = await receiptData(req);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${data.receiptNumber}.pdf"`);
  const pdf = new PDFDocument({ size: 'A4', margin: 56 });
  pdf.pipe(res);
  pdf.fontSize(20).text(data.institutionName, { align: 'center' });
  pdf.moveDown().fontSize(16).text('PAYMENT RECEIPT', { align: 'center' });
  pdf.moveDown(2).fontSize(11);
  [
    ['Receipt Number', data.receiptNumber],
    ['Customer', `${data.customerName} (${data.customerId})`],
    ['Loan ID', data.loanId],
    ['Payment Date', new Date(data.paymentDate).toISOString().slice(0, 10)],
    ['Amount Paid', data.amountPaid.toFixed(2)],
    ['Payment Method', data.paymentMethod],
    ['Remaining Balance', data.remainingBalance.toFixed(2)],
    ['Transaction Reference', data.transactionReference || '—'],
    ['Recorded By', data.recordedBy]
  ].forEach(([label, value]) => pdf.text(`${label}: ${value}`));
  pdf.moveDown(2).fontSize(9).fillColor('#667085').text('Keep this receipt for your records.', { align: 'center' });
  pdf.end();
});

module.exports = { getReceipt, getReceiptPdf };
