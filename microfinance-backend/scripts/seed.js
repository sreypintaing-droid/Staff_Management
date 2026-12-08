require("dotenv").config();
const connectDatabase = require("../config/db");
const User = require("../models/User");
const Branch = require("../models/Branch");
const Customer = require("../models/Customer");
const Loan = require("../models/Loan");
const { toCents } = require("../utils/money");
const { rateToBasisPoints } = require("../services/loanCalculationService");

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seed data is disabled in production.");
  }
  await connectDatabase();
  const demoPassword = process.env.DEMO_PASSWORD || "DemoPassword@123";
  await Branch.updateOne(
    { branchId: "branch-pp" },
    {
      $setOnInsert: {
        name: "Phnom Penh Demo Branch",
        address: "Fictional demo address",
      },
    },
    { upsert: true },
  );
  await Branch.updateOne(
    { branchId: "branch-sr" },
    {
      $setOnInsert: {
        name: "Siem Reap Demo Branch",
        address: "Fictional demo address",
      },
    },
    { upsert: true },
  );
  const users = [
    [
      "admin",
      "admin@microfinance.test",
      "admin",
      "System Admin",
      "admin",
      null,
    ],
    [
      "loan_officer",
      "loan@microfinance.test",
      "loan-officer",
      "Loan Officer",
      "loan_officer",
      "branch-pp",
    ],
    [
      "finance_staff",
      "finance@microfinance.test",
      "finance",
      "Finance Staff",
      "finance_staff",
      "branch-pp",
    ],
    [
      "branch_manager",
      "manager@microfinance.test",
      "manager",
      "Branch Manager",
      "branch_manager",
      "branch-pp",
    ],
    [
      "loan_officer_b",
      "loan.sr@microfinance.test",
      "loan-officer-sr",
      "Loan Officer Siem Reap",
      "loan_officer",
      "branch-sr",
    ],
    [
      "finance_staff_b",
      "finance.sr@microfinance.test",
      "finance-sr",
      "Finance Staff Siem Reap",
      "finance_staff",
      "branch-sr",
    ],
    [
      "branch_manager_b",
      "manager.sr@microfinance.test",
      "manager-sr",
      "Branch Manager Siem Reap",
      "branch_manager",
      "branch-sr",
    ],
  ];
  const savedUsers = {};
  for (const [key, email, username, fullName, role, branchId] of users) {
    let user = await User.findOne({ email }).select("+password");
    if (!user) {
      user = await User.create({
        email,
        username,
        fullName,
        password: demoPassword,
        role,
        branchId,
      });
    } else {
      user.fullName = fullName;
      user.role = role;
      user.branchId = branchId;
      user.password = demoPassword;
      await user.save();
    }
    savedUsers[key] = user;
  }
  await Branch.updateOne(
    { branchId: "branch-pp" },
    { $set: { managerId: savedUsers.branch_manager._id } },
  );
  await Branch.updateOne(
    { branchId: "branch-sr" },
    { $set: { managerId: savedUsers.branch_manager_b._id } },
  );

  let customer = await Customer.findOne({ customerId: "CUS-DEMO-001" });
  if (!customer) {
    customer = await Customer.create({
      customerId: "CUS-DEMO-001",
      fullName: "Sample Borrower",
      gender: "Female",
      dateOfBirth: new Date("1991-04-18T12:00:00Z"),
      phone: "+855 12 000 001",
      email: "borrower@example.test",
      address: "Fictional demo address, Phnom Penh",
      identityNumber: "DEMO-ID-001",
      occupation: "Market vendor",
      createdBy: savedUsers.loan_officer._id,
      assignedTo: savedUsers.loan_officer._id,
      branchId: "branch-pp",
    });
  }
  customer.createdBy = savedUsers.loan_officer._id;
  customer.assignedTo = savedUsers.loan_officer._id;
  customer.branchId = "branch-pp";
  await customer.save();

  let loan = await Loan.findOne({ loanId: "LN-DEMO-001" });
  if (!loan) {
    loan = await Loan.create({
      loanId: "LN-DEMO-001",
      customerId: customer._id,
      customerPublicId: customer.customerId,
      requestedAmountCents: toCents(1200),
      interestRateBps: rateToBasisPoints(18),
      interestMethod: "flat",
      loanTermMonths: 6,
      paymentFrequency: "monthly",
      loanPurpose: "Fictional business inventory",
      status: "pending",
      createdBy: savedUsers.loan_officer._id,
      officer: savedUsers.loan_officer._id,
      assignedTo: savedUsers.loan_officer._id,
      branchId: "branch-pp",
    });
  }
  loan.createdBy = savedUsers.loan_officer._id;
  loan.assignedTo = savedUsers.loan_officer._id;
  loan.branchId = "branch-pp";
  await loan.save();

  let customerB = await Customer.findOne({ customerId: "CUS-DEMO-002" });
  if (!customerB) {
    customerB = await Customer.create({
      customerId: "CUS-DEMO-002",
      fullName: "Demo Borrower Two",
      gender: "Male",
      dateOfBirth: new Date("1988-09-11T12:00:00Z"),
      phone: "+855 12 000 002",
      email: "borrower.two@example.test",
      address: "Fictional demo address, Siem Reap",
      identityNumber: "DEMO-ID-002",
      occupation: "Repair shop owner",
      createdBy: savedUsers.loan_officer_b._id,
      assignedTo: savedUsers.loan_officer_b._id,
      branchId: "branch-sr",
    });
  }
  customerB.createdBy = savedUsers.loan_officer_b._id;
  customerB.assignedTo = savedUsers.loan_officer_b._id;
  customerB.branchId = "branch-sr";
  await customerB.save();
  let loanB = await Loan.findOne({ loanId: "LN-DEMO-002" });
  if (!loanB) {
    loanB = await Loan.create({
      loanId: "LN-DEMO-002",
      customerId: customerB._id,
      customerPublicId: customerB.customerId,
      requestedAmountCents: toCents(900),
      interestRateBps: rateToBasisPoints(16),
      interestMethod: "flat",
      loanTermMonths: 6,
      paymentFrequency: "monthly",
      loanPurpose: "Fictional repair equipment",
      status: "pending",
      createdBy: savedUsers.loan_officer_b._id,
      officer: savedUsers.loan_officer_b._id,
      assignedTo: savedUsers.loan_officer_b._id,
      branchId: "branch-sr",
    });
  }
  loanB.createdBy = savedUsers.loan_officer_b._id;
  loanB.assignedTo = savedUsers.loan_officer_b._id;
  loanB.branchId = "branch-sr";
  await loanB.save();

  console.log("Development demo data is ready.");
  console.log("Demo password for all seeded users:", demoPassword);
  console.log("Seeded users:", users.map(([, email]) => email).join(", "));
}

seed()
  .catch((error) => {
    console.error("Unable to seed demo data:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    const mongoose = require("mongoose");
    await mongoose.disconnect();
  });
