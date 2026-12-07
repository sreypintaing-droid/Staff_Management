jest.mock('../services/passwordResetEmailService', () => ({
  assertEmailConfiguration: jest.fn(),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined)
}));

const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const request = require('supertest');
const User = require('../models/User');
const Branch = require('../models/Branch');
const ActivityLog = require('../models/ActivityLog');
const PasswordResetToken = require('../models/PasswordResetToken');
const { sendPasswordResetEmail } = require('../services/passwordResetEmailService');
const Customer = require('../models/Customer');
const Loan = require('../models/Loan');
const RepaymentSchedule = require('../models/RepaymentSchedule');
const Payment = require('../models/Payment');
const connectDatabase = require('../config/db');

let replicaSet;
let app;
let tokens;

async function login(email) {
  const response = await request(app).post('/api/auth/login').send({ email, password: 'TestPassword@123' });
  expect(response.status).toBe(200);
  const cookies = response.headers['set-cookie'].map((value) => value.split(';')[0]);
  const csrf = cookies.find((value) => value.startsWith('mf_csrf_token=')).split('=')[1];
  return { Cookie: cookies.join('; '), 'X-CSRF-Token': csrf };
}

async function createSession(email) {
  const user = await User.findOne({ email }).select('+tokenVersion');
  const token = jwt.sign(
    { sub: String(user._id), ver: user.tokenVersion },
    process.env.JWT_SECRET,
    { expiresIn: '1h', algorithm: 'HS256' }
  );
  const csrf = crypto.randomBytes(32).toString('hex');
  return {
    Cookie: `mf_access_token=${token}; mf_csrf_token=${csrf}`,
    'X-CSRF-Token': csrf
  };
}

function auth(role) {
  return tokens[role];
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-only-secret-that-is-long-enough-123456';
  process.env.CLIENT_URL = 'http://localhost:5501';
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replicaSet.getUri();
  await connectDatabase();
  app = require('../app')();
  await Branch.create([
    { branchId: 'branch-a', name: 'Branch A' },
    { branchId: 'branch-b', name: 'Branch B' }
  ]);
  await User.create([
    { fullName: 'Test Admin', username: 'admin', email: 'admin@test.local', password: 'TestPassword@123', role: 'admin' },
    { fullName: 'Test Officer', username: 'officer', email: 'officer@test.local', password: 'TestPassword@123', role: 'loan_officer', branchId: 'branch-a' },
    { fullName: 'Other Officer', username: 'officer-b', email: 'officer-b@test.local', password: 'TestPassword@123', role: 'loan_officer', branchId: 'branch-a' },
    { fullName: 'Branch B Officer', username: 'officer-c', email: 'officer-c@test.local', password: 'TestPassword@123', role: 'loan_officer', branchId: 'branch-b' },
    { fullName: 'Test Finance', username: 'finance', email: 'finance@test.local', password: 'TestPassword@123', role: 'finance_staff', branchId: 'branch-a' },
    { fullName: 'Test Manager', username: 'manager', email: 'manager@test.local', password: 'TestPassword@123', role: 'branch_manager', branchId: 'branch-a' },
    { fullName: 'Other Branch Manager', username: 'manager-b', email: 'manager-b@test.local', password: 'TestPassword@123', role: 'branch_manager', branchId: 'branch-b' },
    { fullName: 'Recovery User', username: 'recovery-user', email: 'recovery@test.local', password: 'TestPassword@123', role: 'loan_officer', branchId: 'branch-a' }
  ]);
  await User.create({ fullName: 'Inactive User', username: 'inactive', email: 'inactive@test.local', password: 'TestPassword@123', role: 'loan_officer', branchId: 'branch-a', isActive: false });
  tokens = {
    admin: await createSession('admin@test.local'),
    officer: await login('officer@test.local'),
    officerB: await createSession('officer-b@test.local'),
    officerBranchB: await createSession('officer-c@test.local'),
    finance: await createSession('finance@test.local'),
    manager: await createSession('manager@test.local'),
    managerB: await createSession('manager-b@test.local'),
    recovery: await createSession('recovery@test.local')
  };
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replicaSet) await replicaSet.stop();
});

describe('secured microfinance workflow', () => {
  let customerId;
  let loanId;
  let receiptNumber;

  test('authenticates, rejects invalid credentials, and protects private routes', async () => {
    const invalid = await request(app).post('/api/auth/login').send({ email: 'admin@test.local', password: 'wrong-password' });
    expect(invalid.status).toBe(401);
    const privateResponse = await request(app).get('/api/customers');
    expect(privateResponse.status).toBe(401);
    const inactiveLogin = await request(app).post('/api/auth/login').send({ email: 'inactive@test.local', password: 'TestPassword@123' });
    expect(inactiveLogin.status).toBe(401);
    const failedLoginLog = await ActivityLog.findOne({ username: 'inactive', action: 'failed_login' });
    expect(failedLoginLog.success).toBe(false);
    const me = await request(app).get('/api/auth/me').set(auth('officer'));
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('officer@test.local');
    const csrfRejected = await request(app).post('/api/auth/logout').set({ Cookie: tokens.finance.Cookie });
    expect(csrfRejected.status).toBe(403);
    const officerRecord = await User.findOne({ email: 'officer@test.local' });
    const expiredToken = jwt.sign({ sub: String(officerRecord._id), ver: 0 }, process.env.JWT_SECRET, { expiresIn: -1, algorithm: 'HS256' });
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expiredToken}`)).status).toBe(401);
    expect((await request(app).post('/api/users').set(auth('officer')).send({})).status).toBe(403);
    expect((await request(app).patch('/api/users/USR-000000000000000000000000/role').set(auth('officer')).send({ role: 'admin' })).status).toBe(403);
    expect((await request(app).get('/api/settings').set(auth('finance'))).status).toBe(200);
    expect((await request(app).patch('/api/settings').set(auth('finance')).send({
      institutionName: 'Unauthorized Update', currency: 'USD', notifications: true
    })).status).toBe(403);
    expect((await request(app).patch('/api/settings').set(auth('admin')).send({
      institutionName: 'Test Institution', currency: 'KHR', notifications: false
    })).status).toBe(200);
  });

  test('password recovery uses a one-time hashed token and revokes existing sessions', async () => {
    const unknownAccount = await request(app).post('/api/auth/forgot-password').send({ email: 'unknown@test.local' });
    const recoveryRequest = await request(app).post('/api/auth/forgot-password').send({ email: 'recovery@test.local' });
    expect(unknownAccount.status).toBe(200);
    expect(recoveryRequest.status).toBe(200);
    expect(unknownAccount.body.message).toBe(recoveryRequest.body.message);
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    const [recipient, token] = sendPasswordResetEmail.mock.calls[0];
    expect(recipient).toBe('recovery@test.local');
    const savedToken = await PasswordResetToken.findOne({ userId: (await User.findOne({ email: recipient }))._id });
    expect(savedToken.tokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'));
    expect(savedToken.tokenHash).not.toBe(token);
    expect(savedToken.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const expiredToken = 'c'.repeat(64);
    await PasswordResetToken.create({
      userId: savedToken.userId,
      tokenHash: crypto.createHash('sha256').update(expiredToken).digest('hex'),
      expiresAt: new Date(Date.now() - 1000)
    });
    expect((await request(app).post('/api/auth/reset-password').send({
      token: expiredToken,
      newPassword: 'NewSecurePassword@567'
    })).status).toBe(400);

    const reset = await request(app).post('/api/auth/reset-password').send({
      token,
      newPassword: 'NewSecurePassword@567'
    });
    expect(reset.status).toBe(200);
    expect((await request(app).post('/api/auth/reset-password').send({
      token,
      newPassword: 'AnotherSecurePassword@789'
    })).status).toBe(400);
    expect((await request(app).get('/api/auth/me').set(auth('recovery'))).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({
      email: recipient,
      password: 'TestPassword@123'
    })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({
      email: recipient,
      password: 'NewSecurePassword@567'
    })).status).toBe(200);
  });

  test('creates customer and restricts loan approval to a manager', async () => {
    const created = await request(app).post('/api/customers').set(auth('officer')).send({
      fullName: 'Fictional Customer', gender: 'Female', dateOfBirth: '1990-04-18',
      phone: '+855 12 345 678', address: 'Demo address', identityNumber: 'TEST-ID-001', occupation: 'Vendor'
    });
    expect(created.status).toBe(201);
    customerId = created.body.data.customerId;
    expect((await request(app).get('/api/customers').set(auth('officer'))).body.data).toHaveLength(1);

    const loan = await request(app).post('/api/loans').set(auth('officer')).send({
      customerId, requestedAmount: 1200, interestRate: 18, interestMethod: 'flat',
      loanTermMonths: 6, paymentFrequency: 'monthly', loanPurpose: 'Demo business inventory'
    });
    expect(loan.status).toBe(201);
    loanId = loan.body.data.loanId;
    const forbidden = await request(app).patch(`/api/loans/${loanId}/status`).set(auth('officer')).send({ status: 'approved' });
    expect(forbidden.status).toBe(403);
    expect((await request(app).patch(`/api/loans/${loanId}/status`).set(auth('finance')).send({ status: 'approved' })).status).toBe(403);
    const approved = await request(app).patch(`/api/loans/${loanId}/status`).set(auth('manager')).send({ status: 'approved' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('approved');
  });

  test('isolates same-branch officer ownership and blocks cross-branch manager access', async () => {
    const hiddenCustomer = await request(app).get(`/api/customers/${customerId}`).set(auth('officerB'));
    expect(hiddenCustomer.status).toBe(404);
    expect((await request(app).get('/api/customers').set(auth('officerB'))).body.data).toHaveLength(0);
    expect((await request(app).get('/api/reports/customers').set(auth('officerB'))).status).toBe(403);
    expect((await request(app).get(`/api/loans/${loanId}`).set(auth('officerB'))).status).toBe(404);
    expect((await request(app).get(`/api/loans/${loanId}`).set(auth('managerB'))).status).toBe(404);
    const csv = await request(app).get('/api/reports/customers?format=csv').set(auth('officerB'));
    expect(csv.status).toBe(403);
    expect(csv.text).not.toContain(customerId);

    const attemptedReassignment = await request(app).put(`/api/customers/${customerId}`).set(auth('officer')).send({
      assignedTo: 'officer-b', branchId: 'branch-b', fullName: 'Fictional Customer'
    });
    expect(attemptedReassignment.status).toBe(200);
    const stored = await Customer.findOne({ customerId });
    const officerRecord = await User.findOne({ email: 'officer@test.local' });
    expect(String(stored.assignedTo)).toBe(String(officerRecord._id));
    expect(stored.branchId).toBe('branch-a');

    const branchBCustomer = await request(app).post('/api/customers').set(auth('officerBranchB')).send({
      fullName: 'Branch B Fictional Customer', gender: 'Male', dateOfBirth: '1989-06-15',
      phone: '+855 12 300 456', address: 'Fictional Branch B address',
      identityNumber: 'BRANCH-B-TEST-ID', occupation: 'Shopkeeper'
    });
    expect(branchBCustomer.status).toBe(201);
    expect((await request(app).get(`/api/customers/${branchBCustomer.body.data.customerId}`).set(auth('managerB'))).status).toBe(200);
    expect((await request(app).get(`/api/customers/${branchBCustomer.body.data.customerId}`).set(auth('manager'))).status).toBe(404);
    expect((await request(app).get(`/api/customers/${branchBCustomer.body.data.customerId}`).set(auth('admin'))).status).toBe(200);
  });

  test('disburses once, records partial payment transactionally, and prevents overpayment', async () => {
    const disbursed = await request(app).post('/api/disbursements').set(auth('finance')).send({
      loanId, amount: 1200, disbursementDate: '2026-12-01',
      disbursementMethod: 'bank_transfer', transactionReference: 'DISB-TEST-1'
    });
    expect(disbursed.status).toBe(201);
    expect(disbursed.body.data.scheduleCount).toBe(6);
    expect(await RepaymentSchedule.countDocuments()).toBe(6);
    const duplicate = await request(app).post('/api/disbursements').set(auth('finance')).send({
      loanId, amount: 1200, disbursementDate: '2026-12-01',
      disbursementMethod: 'bank_transfer', transactionReference: 'DISB-TEST-2'
    });
    expect(duplicate.status).toBe(409);

    const payment = await request(app).post('/api/payments').set(auth('finance')).send({
      loanId, amountPaid: 50, paymentDate: '2026-12-02',
      paymentMethod: 'cash', transactionReference: 'PAY-TEST-1'
    });
    expect(payment.status).toBe(201);
    receiptNumber = payment.body.data.receiptNumber;
    const overpayment = await request(app).post('/api/payments').set(auth('finance')).send({
      loanId, amountPaid: 2000, paymentDate: '2026-12-02',
      paymentMethod: 'cash', transactionReference: 'PAY-TEST-2'
    });
    expect(overpayment.status).toBe(422);
    expect(await Payment.countDocuments()).toBe(1);
    expect((await Loan.findOne({ loanId })).remainingBalanceCents).toBe(125800);
  });

  test('serves receipt, overdue and dashboard data and revokes tokens on logout', async () => {
    const receipt = await request(app).get(`/api/receipts/${receiptNumber}`).set(auth('finance'));
    expect(receipt.status).toBe(200);
    expect(receipt.body.data.amountPaid).toBe(50);
    expect((await request(app).get('/api/dashboard/summary').set(auth('manager'))).status).toBe(200);
    expect((await request(app).get('/api/reports/payments').set(auth('finance'))).status).toBe(200);
    const logout = await request(app).post('/api/auth/logout').set(auth('finance'));
    expect(logout.status).toBe(200);
    expect((await request(app).get('/api/payments').set(auth('finance'))).status).toBe(401);
  });
});
