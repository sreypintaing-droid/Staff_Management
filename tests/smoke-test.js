/* Dependency-free smoke test for the demo data, renderers, role UI and finance helpers. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const store = {};
const context = {
  console, Intl, Date, Math, JSON, Number, String, Object, Array, Set, Map, Promise,
  CustomEvent: function CustomEvent(name) { this.type = name; },
  localStorage: {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => { store[key] = value; },
    removeItem: (key) => { delete store[key]; }
  },
  sessionStorage: {
    getItem: (key) => store[`session:${key}`] ?? null,
    setItem: (key, value) => { store[`session:${key}`] = value; },
    removeItem: (key) => { delete store[`session:${key}`]; }
  },
  window: {},
  dispatchEvent: () => {}
};
context.window = context;
context.window.addEventListener = () => {};
vm.createContext(context);

for (const file of ['mock-data.js', 'core.js', 'views.js']) {
  const source = fs.readFileSync(path.join(root, 'assets', 'js', file), 'utf8');
  vm.runInContext(source, context, { filename: file });
}

const MF = context.MF;
const V = context.MFViews;
const data = MF.getData();
const checks = [];
function assert(condition, message) {
  if (!condition) throw new Error(message);
  checks.push(message);
}

assert(data.customers.length >= 8, 'seed customers are loaded');
assert(data.loans.length >= 8, 'seed loans are loaded');
assert(data.schedules.length > 0, 'repayment schedules are seeded');
assert(data.payments.length > 0, 'payment history is seeded');
assert(MF.formatUSDate('2026-12-07') === '12/07/2026', 'ISO date displays in MM/DD/YYYY format');
assert(MF.parseUSDate('12/07/2026') === '2026-12-07', 'US date converts to the API ISO format');
assert(MF.parseUSDate('02/29/2024') === '2024-02-29', 'valid leap-day date converts correctly');
assert(MF.parseUSDate('02/29/2025') === '', 'invalid leap-day date is rejected');
assert(MF.parseUSDate('13/07/2026') === '', 'out-of-range US date is rejected');

const appShell = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert(!appShell.includes('class="branch-switcher"'), 'branch card is removed from the sidebar');
assert(!appShell.includes('class="help-card"'), 'sidebar help card is removed');

MF.setSession(data.users[0], false);
const views = [
  ['dashboard', () => V.renderDashboard()],
  ['customers', () => V.renderCustomers()],
  ['customer details', () => V.renderCustomerDetails('CUS-1001')],
  ['loans', () => V.renderLoans()],
  ['loan details', () => V.renderLoanDetails('LN-2001')],
  ['applications', () => V.renderApplications()],
  ['disbursements', () => V.renderDisbursements()],
  ['repayment schedule', () => V.renderSchedule()],
  ['payments', () => V.renderPayments()],
  ['receipt', () => V.renderReceipt(data.payments[0].id)],
  ['overdue', () => V.renderOverdue()],
  ['reports', () => V.renderReports()],
  ['users', () => V.renderUsers()],
  ['settings', () => V.renderSettings()]
];
for (const [name, render] of views) {
  const html = render();
  assert(typeof html === 'string' && html.length > 500, `${name} view renders markup`);
}
const dashboard = V.renderDashboard();
assert(/Total disbursed/.test(dashboard), 'dashboard reports recorded disbursements');
assert(/Collected this month/.test(dashboard), 'dashboard distinguishes monthly collections from revenue');

MF.setSession(data.users.find((user) => user.role === 'Finance Staff'), false);
const financeLoans = V.renderLoans();
const financeDashboard = V.renderDashboard();
const financeOverdue = V.renderOverdue();
assert(MF.canRecordFinance(), 'Finance Staff can record payments and disbursements');
assert(!MF.canPerform('addFollowUp'), 'Finance Staff cannot add collection follow-ups');
assert(!/data-action="add-followup|view-customer"/.test(financeOverdue), 'Finance Staff does not see unavailable overdue actions');
assert(/data-action="record-payment"/.test(V.renderPayments()), 'Finance Staff can open payment recording');
assert(/data-action="record-payment"/.test(financeDashboard), 'Finance Staff sees the payment shortcut');
assert(!/data-search="LN-2004/.test(financeLoans), 'Finance Staff does not see pending loan requests in the loan list');
assert(!/data-action="new-application"/.test(financeLoans), 'Finance Staff cannot start a loan application from the loan list');
assert(/href="#payments"/.test(financeDashboard), 'Finance Staff has payment navigation from the dashboard');
assert(!/data-action="add-customer"/.test(financeDashboard), 'Finance Staff does not get customer creation shortcuts');

MF.setSession(data.users.find((user) => user.role === 'Loan Officer'), false);
const officerDashboard = V.renderDashboard();
assert(!/data-action="record-payment"/.test(officerDashboard), 'Loan Officer does not get payment-recording shortcuts');
assert(!/href="#payments"/.test(officerDashboard), 'Loan Officer dashboard does not link to payment management');

MF.setSession(data.users.find((user) => user.role === 'Branch Manager'), false);
assert(MF.canApprove(), 'Branch Manager can review loan applications');
assert(!MF.canRecordFinance(), 'Branch Manager cannot record payments or disbursements');
const managerApplications = V.renderApplications();
const managerCustomers = V.renderCustomers();
const managerOverdue = V.renderOverdue();
assert(/data-action="review-application"/.test(managerApplications), 'Branch Manager sees application review controls');
assert(!/data-action="new-application"/.test(managerApplications), 'Branch Manager cannot see loan-creation controls');
assert(!/data-action="add-customer|edit-customer|delete-customer"/.test(managerCustomers), 'Branch Manager can view, but not change, customer profiles');
assert(MF.canPerform('addFollowUp') && /data-action="add-followup"/.test(managerOverdue), 'Branch Manager can add permitted collection follow-ups');

// Approved loan -> disbursement schedule -> partial repayment -> completed balance.
const testLoan = {
  id: 'LN-TEST', customerId: 'CUS-1001', amount: 1200, rate: 18, term: 6,
  frequency: 'Monthly', status: 'Active', outstanding: 0, repaid: 0
};
const schedule = MF.scheduleForLoan(testLoan, MF.todayISO());
data.loans.push(testLoan);
data.schedules.push(...schedule);
testLoan.outstanding = schedule.reduce((sum, row) => sum + row.remaining, 0);
const openingBalance = testLoan.outstanding;
schedule[0].amountPaid = 100;
schedule[0].remaining = Number((schedule[0].totalDue - 100).toFixed(2));
MF.refreshScheduleStatuses();
assert(schedule[0].status === 'Partial', 'partial payment sets installment status to Partial');
assert(testLoan.outstanding < openingBalance, 'partial payment reduces loan outstanding balance');
for (const row of schedule) {
  row.amountPaid = row.totalDue;
  row.remaining = 0;
}
MF.refreshScheduleStatuses();
assert(testLoan.outstanding === 0 && testLoan.status === 'Completed', 'fully paid loan moves to Completed');
const estimate = MF.calcLoan(1200, 18, 6, 'Monthly');
assert(estimate.total === 1308 && estimate.periods === 6, 'flat-rate calculator matches generated schedule total');

const apiSource = fs.readFileSync(path.join(root, 'assets', 'js', 'api.js'), 'utf8');
function apiBase(hostname, origin, override) {
  const apiWindow = { location: { hostname, origin }, MF_API_BASE: override };
  vm.runInNewContext(apiSource, { window: apiWindow });
  return apiWindow.MFAPI.API_BASE;
}
assert(apiBase('localhost', 'http://localhost:5501') === 'http://localhost:3000/api', 'localhost frontend and API share a host for CSRF cookies');
assert(apiBase('127.0.0.1', 'http://127.0.0.1:5501') === 'http://127.0.0.1:3000/api', '127.0.0.1 frontend and API share a host for CSRF cookies');
assert(apiBase('app.example.com', 'https://app.example.com') === 'https://app.example.com/api', 'deployed frontend routes API requests through its same origin');
assert(apiBase('app.example.com', 'https://app.example.com', 'https://api.example.com/api') === 'https://api.example.com/api', 'explicit API base override is respected');

console.log(`Smoke test passed: ${checks.length} checks.`);
for (const check of checks) console.log(`✓ ${check}`);
