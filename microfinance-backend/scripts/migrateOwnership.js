require('dotenv').config();
const connectDatabase = require('../config/db');
const Branch = require('../models/Branch');
const User = require('../models/User');
const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const Disbursement = require('../models/Disbursement');
const Payment = require('../models/Payment');
const RepaymentSchedule = require('../models/RepaymentSchedule');

async function migrateOwnership() {
  const branchIds = new Set();
  for (const Model of [User, Customer, Loan, Disbursement, Payment, RepaymentSchedule]) {
    (await Model.distinct('branchId')).filter(Boolean).forEach((branchId) => branchIds.add(branchId));
  }
  for (const branchId of branchIds) {
    await Branch.updateOne(
      { branchId },
      { $setOnInsert: { name: `Branch ${branchId}` } },
      { upsert: true }
    );
  }

  const customers = await Customer.find({ assignedTo: null, createdBy: { $ne: null } });
  for (const customer of customers) {
    customer.assignedTo = customer.createdBy;
    await customer.save();
  }

  const loans = await Loan.find({
    $or: [{ assignedTo: null }, { createdBy: null }]
  });
  for (const loan of loans) {
    if (!loan.createdBy) loan.createdBy = loan.officer;
    if (!loan.assignedTo) loan.assignedTo = loan.officer;
    await loan.save();
  }

  for (const Model of [Disbursement, Payment, RepaymentSchedule]) {
    const records = await Model.find({ assignedTo: null });
    for (const record of records) {
      const loan = await Loan.findById(record.loanId).select('createdBy assignedTo officer branchId');
      if (!loan) continue;
      record.createdBy = record.createdBy || loan.createdBy || loan.officer;
      record.assignedTo = loan.assignedTo || loan.officer;
      record.branchId = record.branchId || loan.branchId;
      await record.save();
    }
  }
}

if (require.main === module) {
  connectDatabase()
    .then(migrateOwnership)
    .then(() => console.log('Ownership and branch migration completed.'))
    .catch((error) => {
      console.error('Ownership migration failed:', error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      const mongoose = require('mongoose');
      await mongoose.disconnect();
    });
}

module.exports = migrateOwnership;
