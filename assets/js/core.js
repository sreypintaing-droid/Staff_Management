(function () {
  const STORAGE_KEY = 'mekong_microfinance_demo_v1';
  const SESSION_KEY = 'mekong_microfinance_session_v1';
  const ROLE_PAGES = {
    Admin: ['dashboard', 'customers', 'loans', 'applications', 'disbursements', 'schedule', 'payments', 'overdue', 'reports', 'users', 'settings'],
    'Loan Officer': ['dashboard', 'customers', 'loans', 'applications', 'schedule', 'overdue'],
    'Finance Staff': ['dashboard', 'loans', 'disbursements', 'schedule', 'payments', 'overdue', 'reports'],
    'Branch Manager': ['dashboard', 'customers', 'loans', 'applications', 'schedule', 'overdue', 'reports']
  };
  const ROLE_ACTIONS = {
    manageCustomers: ['Admin', 'Loan Officer'],
    createApplication: ['Admin', 'Loan Officer'],
    recordPayment: ['Admin', 'Finance Staff'],
    recordDisbursement: ['Admin', 'Finance Staff'],
    reviewApplication: ['Admin', 'Branch Manager'],
    addFollowUp: ['Admin', 'Loan Officer', 'Branch Manager'],
    manageUsers: ['Admin']
  };

  const clone = (value) => JSON.parse(JSON.stringify(value));
  function loadData() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch (error) { console.warn('Could not read demo data; loading fresh sample data.', error); }
    const seeded = clone(window.MF_SEED);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
  let data = loadData();

  function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent('mf:data-updated'));
  }
  function resetData() {
    data = clone(window.MF_SEED);
    saveData();
    return data;
  }
  function getData() { return data; }
  function setData(next) { data = next; saveData(); }
  function replaceData(next) { data = next; window.dispatchEvent(new CustomEvent('mf:data-updated')); }
  function getSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || 'null'); }
    catch (_) { return null; }
  }
  function setSession(user, remember) {
    const session = { id: user.id, name: user.name, email: user.email, role: user.role };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    if (remember) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
    return session;
  }
  function clearSession() { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); }
  function can(page, user = getSession()) { return !!user && (ROLE_PAGES[user.role] || []).includes(page); }
  function canPerform(action, user = getSession()) { return !!user && (ROLE_ACTIONS[action] || []).includes(user.role); }
  function canApprove(user = getSession()) { return canPerform('reviewApplication', user); }
  function canRecordFinance(user = getSession()) { return canPerform('recordPayment', user); }
  function canManageUsers(user = getSession()) { return canPerform('manageUsers', user); }
  function id(prefix, collection) {
    const numbers = collection.map((item) => Number(String(item.id).split('-').pop().replace(/\D/g, '')) || 0);
    return `${prefix}-${String(Math.max(0, ...numbers) + 1).padStart(4, '0')}`;
  }
  function money(value, compact = false) {
    const n = Number(value || 0);
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: data.settings.currency || 'USD', maximumFractionDigits: 2, notation: compact ? 'compact' : 'standard' }).format(n);
  }
  function date(value, options = {}) {
    if (!value) return '—';
    const d = new Date(`${value}T12:00:00`);
    return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short', year: 'numeric', ...options }).format(d);
  }
  function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function formatUSDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    return match ? `${match[2]}/${match[3]}/${match[1]}` : '';
  }
  function parseUSDate(value) {
    const match = /^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(\d{4})$/.exec(String(value || '').trim());
    if (!match) return '';
    const [, month, day, year] = match;
    const yearNumber = Number(year);
    const monthNumber = Number(month);
    const dayNumber = Number(day);
    const leapYear = yearNumber % 4 === 0 && (yearNumber % 100 !== 0 || yearNumber % 400 === 0);
    const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthNumber - 1];
    if (yearNumber === 0 || dayNumber > daysInMonth) return '';
    return `${year}-${month}-${day}`;
  }
  function customer(customerId) { return data.customers.find((item) => item.id === customerId); }
  function loan(loanId) { return data.loans.find((item) => item.id === loanId); }
  function customerLoans(customerId) { return data.loans.filter((item) => item.customerId === customerId); }
  function loanSchedules(loanId) { return data.schedules.filter((item) => item.loanId === loanId).sort((a, b) => a.installment - b.installment); }
  function loanPayments(loanId) { return data.payments.filter((item) => item.loanId === loanId).sort((a, b) => b.date.localeCompare(a.date)); }
  function calcLoan(principal, annualRate, termMonths, frequency) {
    const p = Math.max(0, Number(principal) || 0);
    const rate = Math.max(0, Number(annualRate) || 0);
    const months = Math.max(1, Number(termMonths) || 1);
    const periods = frequency === 'Weekly' ? Math.ceil(months * 4.345) : frequency === 'Bi-weekly' ? Math.ceil(months * 2) : months;
    const interest = p * (rate / 100) * (months / 12);
    const total = p + interest;
    return { principal: p, interest, total, periods, installment: total / periods, method: 'Flat rate · simple annual interest' };
  }
  function addMonthsClamped(dateString, months) {
    const date = new Date(`${dateString}T12:00:00`);
    const preferredDay = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + months);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(preferredDay, lastDay));
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function scheduleForLoan(loanRecord, disbursementDate) {
    const estimate = calcLoan(loanRecord.amount, loanRecord.rate, loanRecord.term, loanRecord.frequency);
    const rows = [];
    for (let index = 0; index < estimate.periods; index++) {
      const principal = index === estimate.periods - 1 ? Number((estimate.principal - rows.reduce((sum, row) => sum + row.principal, 0)).toFixed(2)) : Number((estimate.principal / estimate.periods).toFixed(2));
      const interest = index === estimate.periods - 1 ? Number((estimate.interest - rows.reduce((sum, row) => sum + row.interest, 0)).toFixed(2)) : Number((estimate.interest / estimate.periods).toFixed(2));
      let dueDate;
      if (loanRecord.frequency === 'Monthly') dueDate = addMonthsClamped(disbursementDate, index + 1);
      else {
        const due = new Date(`${disbursementDate}T12:00:00`);
        due.setDate(due.getDate() + (loanRecord.frequency === 'Weekly' ? 7 : 14) * (index + 1));
        dueDate = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
      }
      const totalDue = Number((principal + interest).toFixed(2));
      rows.push({ id: `${loanRecord.id}-S${String(index + 1).padStart(2, '0')}`, loanId: loanRecord.id, customerId: loanRecord.customerId, installment: index + 1, dueDate, principal, interest, totalDue, amountPaid: 0, remaining: totalDue, status: dueDate < todayISO() ? 'Overdue' : 'Pending' });
    }
    return rows;
  }
  function refreshLoanBalance(loanId) {
    const record = loan(loanId);
    if (!record) return;
    const rows = loanSchedules(loanId);
    record.repaid = Number(rows.reduce((sum, row) => sum + Number(row.amountPaid || 0), 0).toFixed(2));
    record.outstanding = Number(rows.reduce((sum, row) => sum + Number(row.remaining || 0), 0).toFixed(2));
    if (rows.length && record.outstanding <= 0.005) record.status = 'Completed';
    else if (rows.length && record.status === 'Completed') record.status = 'Active';
  }
  function refreshScheduleStatuses() {
    const today = todayISO();
    data.schedules.forEach((row) => {
      row.remaining = Number(Math.max(0, Number(row.totalDue) - Number(row.amountPaid)).toFixed(2));
      if (row.remaining <= 0.005) row.status = 'Paid';
      else if (row.amountPaid > 0) row.status = row.dueDate < today ? 'Overdue' : 'Partial';
      else row.status = row.dueDate < today ? 'Overdue' : 'Pending';
    });
    data.loans.forEach((item) => refreshLoanBalance(item.id));
  }

  window.MF = {
    STORAGE_KEY, ROLE_PAGES, ROLE_ACTIONS, getData, setData, replaceData, saveData, resetData,
    getSession, setSession, clearSession, can, canApprove, canRecordFinance, canManageUsers,
    canPerform,
    id, money, date, todayISO, formatUSDate, parseUSDate, customer, loan, customerLoans, loanSchedules, loanPayments,
    calcLoan, scheduleForLoan, refreshLoanBalance, refreshScheduleStatuses
  };
})();
