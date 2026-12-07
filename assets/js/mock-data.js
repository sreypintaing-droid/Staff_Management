/* Demo-only seed data. All people and transactions are fictional. */
(function () {
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const shiftDays = (days) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + days); return iso(d); };
  const shiftMonths = (date, months) => { const d = new Date(`${date}T12:00:00`); d.setMonth(d.getMonth() + months); return iso(d); };
  const today = shiftDays(0);

  const customers = [
    { id: 'CUS-1001', name: 'Sokha Chan', gender: 'Female', dob: '1991-04-18', phone: '+855 12 345 678', email: 'sokha.chan@example.test', address: 'Boeung Keng Kang, Phnom Penh', identity: 'ID-DEMO-1001', occupation: 'Market vendor', registered: shiftDays(-210), status: 'Active' },
    { id: 'CUS-1002', name: 'Dara Vann', gender: 'Male', dob: '1986-09-03', phone: '+855 15 222 104', email: 'dara.vann@example.test', address: 'Sen Sok, Phnom Penh', identity: 'ID-DEMO-1002', occupation: 'Motorcycle mechanic', registered: shiftDays(-184), status: 'Active' },
    { id: 'CUS-1003', name: 'Malis Chea', gender: 'Female', dob: '1994-01-27', phone: '+855 96 330 7812', email: 'malis.chea@example.test', address: 'Chbar Ampov, Phnom Penh', identity: 'ID-DEMO-1003', occupation: 'Tailor', registered: shiftDays(-156), status: 'Active' },
    { id: 'CUS-1004', name: 'Vicheka Lim', gender: 'Female', dob: '1989-12-11', phone: '+855 10 640 552', email: 'vicheka.lim@example.test', address: 'Toul Kork, Phnom Penh', identity: 'ID-DEMO-1004', occupation: 'Food stall owner', registered: shiftDays(-120), status: 'Active' },
    { id: 'CUS-1005', name: 'Sovann Rith', gender: 'Male', dob: '1982-06-22', phone: '+855 17 883 210', email: 'sovann.rith@example.test', address: 'Meanchey, Phnom Penh', identity: 'ID-DEMO-1005', occupation: 'Agricultural trader', registered: shiftDays(-320), status: 'Active' },
    { id: 'CUS-1006', name: 'Bopha Nhem', gender: 'Female', dob: '1996-08-09', phone: '+855 88 901 2345', email: 'bopha.nhem@example.test', address: 'Russey Keo, Phnom Penh', identity: 'ID-DEMO-1006', occupation: 'Beauty salon owner', registered: shiftDays(-95), status: 'Active' },
    { id: 'CUS-1007', name: 'Piseth Khem', gender: 'Male', dob: '1990-02-14', phone: '+855 11 762 903', email: 'piseth.khem@example.test', address: 'Dangkao, Phnom Penh', identity: 'ID-DEMO-1007', occupation: 'Delivery operator', registered: shiftDays(-72), status: 'Inactive' },
    { id: 'CUS-1008', name: 'Sreymom Ouk', gender: 'Female', dob: '1988-11-30', phone: '+855 92 410 660', email: 'sreymom.ouk@example.test', address: 'Porsenchey, Phnom Penh', identity: 'ID-DEMO-1008', occupation: 'Grocery shop owner', registered: shiftDays(-58), status: 'Active' },
    { id: 'CUS-1009', name: 'Ravy Sok', gender: 'Male', dob: '1993-05-08', phone: '+855 70 510 884', email: 'ravy.sok@example.test', address: 'Chroy Changvar, Phnom Penh', identity: 'ID-DEMO-1009', occupation: 'Carpenter', registered: shiftDays(-34), status: 'Active' }
  ];

  const users = [
    { id: 'USR-001', name: 'Sopheak Mey', email: 'admin@mekong.demo', role: 'Admin', status: 'Active', lastLogin: 'Today, 09:42', password: 'Demo@123' },
    { id: 'USR-002', name: 'Chanthy Prum', email: 'officer@mekong.demo', role: 'Loan Officer', status: 'Active', lastLogin: 'Today, 08:16', password: 'Demo@123' },
    { id: 'USR-003', name: 'Vanna Keo', email: 'finance@mekong.demo', role: 'Finance Staff', status: 'Active', lastLogin: 'Yesterday, 16:54', password: 'Demo@123' },
    { id: 'USR-004', name: 'Sokun Dara', email: 'manager@mekong.demo', role: 'Branch Manager', status: 'Active', lastLogin: 'Today, 07:58', password: 'Demo@123' }
  ];

  const loans = [
    { id: 'LN-2001', customerId: 'CUS-1001', amount: 2500, rate: 18, term: 12, frequency: 'Monthly', purpose: 'Expand market inventory', applicationDate: shiftDays(-126), status: 'Active', method: 'Flat rate', notes: 'Repeat borrower with consistent payment history', disbursedDate: shiftMonths(today, -3), officer: 'Chanthy Prum' },
    { id: 'LN-2002', customerId: 'CUS-1002', amount: 1500, rate: 15, term: 10, frequency: 'Weekly', purpose: 'Purchase workshop tools', applicationDate: shiftDays(-104), status: 'Active', method: 'Flat rate', notes: 'Equipment financing', disbursedDate: shiftDays(-70), officer: 'Chanthy Prum' },
    { id: 'LN-2003', customerId: 'CUS-1003', amount: 4000, rate: 16, term: 18, frequency: 'Monthly', purpose: 'Sewing equipment and materials', applicationDate: shiftDays(-8), status: 'Approved', method: 'Flat rate', notes: 'Approved subject to disbursement', officer: 'Chanthy Prum' },
    { id: 'LN-2004', customerId: 'CUS-1004', amount: 900, rate: 20, term: 6, frequency: 'Monthly', purpose: 'Food stall renovation', applicationDate: shiftDays(-2), status: 'Pending', method: 'Flat rate', notes: 'New application', officer: 'Chanthy Prum' },
    { id: 'LN-2005', customerId: 'CUS-1005', amount: 3000, rate: 18, term: 12, frequency: 'Monthly', purpose: 'Seasonal produce purchase', applicationDate: shiftDays(-470), status: 'Completed', method: 'Flat rate', notes: 'Closed successfully', officer: 'Chanthy Prum', disbursedDate: shiftDays(-450) },
    { id: 'LN-2006', customerId: 'CUS-1006', amount: 2000, rate: 14, term: 8, frequency: 'Monthly', purpose: 'Salon refurbishment', applicationDate: shiftDays(-5), status: 'Under Review', method: 'Flat rate', notes: 'Awaiting manager review', officer: 'Chanthy Prum' },
    { id: 'LN-2007', customerId: 'CUS-1007', amount: 1200, rate: 19, term: 9, frequency: 'Weekly', purpose: 'Delivery vehicle repair', applicationDate: shiftDays(-38), status: 'Rejected', method: 'Flat rate', notes: 'Insufficient repayment capacity', officer: 'Chanthy Prum', rejectionReason: 'Cash flow documentation did not meet policy.' },
    { id: 'LN-2008', customerId: 'CUS-1008', amount: 5000, rate: 15, term: 24, frequency: 'Monthly', purpose: 'Grow neighborhood grocery', applicationDate: shiftDays(-98), status: 'Active', method: 'Flat rate', notes: 'Business expansion facility', officer: 'Chanthy Prum', disbursedDate: shiftMonths(today, -2) },
    { id: 'LN-2009', customerId: 'CUS-1009', amount: 1800, rate: 17, term: 12, frequency: 'Monthly', purpose: 'Purchase carpentry materials', applicationDate: shiftDays(-1), status: 'Pending', method: 'Flat rate', notes: 'Initial review not started', officer: 'Chanthy Prum' }
  ];

  function estimate(loan) {
    const months = Number(loan.term || 1);
    const periods = loan.frequency === 'Weekly' ? Math.ceil(months * 4.345) : loan.frequency === 'Bi-weekly' ? Math.ceil(months * 2) : months;
    const interest = Number(loan.amount) * (Number(loan.rate) / 100) * (months / 12);
    return { periods, interest, total: Number(loan.amount) + interest };
  }

  function createSchedule(loan, dueStart, paidCount) {
    const { periods, interest, total } = estimate(loan);
    const rows = [];
    let remainingTotal = total;
    for (let i = 0; i < periods; i++) {
      const principal = i === periods - 1 ? Number((Number(loan.amount) - rows.reduce((s, r) => s + r.principal, 0)).toFixed(2)) : Number((Number(loan.amount) / periods).toFixed(2));
      const interestPart = i === periods - 1 ? Number((interest - rows.reduce((s, r) => s + r.interest, 0)).toFixed(2)) : Number((interest / periods).toFixed(2));
      const totalDue = Number((principal + interestPart).toFixed(2));
      const dueDate = loan.frequency === 'Weekly'
        ? shiftDaysFrom(dueStart, (i + 1) * 7)
        : loan.frequency === 'Bi-weekly'
          ? shiftDaysFrom(dueStart, (i + 1) * 14)
          : shiftMonths(dueStart, i + 1);
      const paid = i < paidCount ? totalDue : 0;
      const remaining = Number((totalDue - paid).toFixed(2));
      remainingTotal = Number((remainingTotal - paid).toFixed(2));
      rows.push({ id: `${loan.id}-S${String(i + 1).padStart(2, '0')}`, loanId: loan.id, customerId: loan.customerId, installment: i + 1, dueDate, principal, interest: interestPart, totalDue, amountPaid: paid, remaining, status: remaining <= 0 ? 'Paid' : (dueDate < today ? 'Overdue' : 'Pending') });
    }
    return rows;
  }
  function shiftDaysFrom(date, days) { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return iso(d); }

  const schedules = [
    ...createSchedule(loans[0], loans[0].disbursedDate, 2),
    ...createSchedule(loans[1], loans[1].disbursedDate, 4),
    ...createSchedule(loans[7], loans[7].disbursedDate, 1),
    ...createSchedule(loans[4], loans[4].disbursedDate, 12)
  ];
  // Add one partial instalment to illustrate partial repayment tracking.
  const partial = schedules.find((row) => row.loanId === 'LN-2001' && row.installment === 3);
  if (partial) {
    partial.amountPaid = Number((partial.totalDue * 0.35).toFixed(2));
    partial.remaining = Number((partial.totalDue - partial.amountPaid).toFixed(2));
    partial.status = partial.dueDate < today ? 'Overdue' : 'Partial';
  }

  loans.forEach((loan) => {
    const rows = schedules.filter((row) => row.loanId === loan.id);
    loan.outstanding = Number(rows.reduce((sum, row) => sum + row.remaining, 0).toFixed(2));
    loan.repaid = Number(rows.reduce((sum, row) => sum + row.amountPaid, 0).toFixed(2));
    if (loan.status === 'Completed') loan.outstanding = 0;
  });

  const payments = [];
  let paymentCounter = 1;
  schedules.filter((row) => row.amountPaid > 0).forEach((row) => {
    const loan = loans.find((item) => item.id === row.loanId);
    payments.push({
      id: `PAY-${String(paymentCounter++).padStart(4, '0')}`,
      receiptNo: `RCP-${String(2026000 + paymentCounter).padStart(7, '0')}`,
      loanId: row.loanId,
      customerId: row.customerId,
      scheduleId: row.id,
      amount: row.amountPaid,
      date: row.dueDate,
      method: paymentCounter % 2 ? 'Mobile Money' : 'Cash',
      reference: `DEMO-${row.id}`,
      notes: row.remaining > 0 ? 'Partial installment settlement' : 'Scheduled installment payment',
      receivedBy: 'Vanna Keo'
    });
  });

  const disbursements = loans.filter((loan) => ['Active', 'Completed'].includes(loan.status)).map((loan, index) => ({
    id: `DSB-${String(index + 1).padStart(4, '0')}`,
    loanId: loan.id,
    customerId: loan.customerId,
    amount: loan.amount,
    date: loan.disbursedDate,
    method: index % 2 ? 'Bank Transfer' : 'Mobile Money',
    reference: `TRX-DEMO-${2000 + index}`,
    status: 'Successful',
    recordedBy: 'Vanna Keo'
  }));

  window.MF_SEED = {
    customers, loans, schedules, payments, disbursements, users,
    followUps: [
      { id: 'FU-001', loanId: 'LN-2001', customerId: 'CUS-1001', date: shiftDays(-1), note: 'Customer requested a reminder before the next market day.', by: 'Chanthy Prum' },
      { id: 'FU-002', loanId: 'LN-2002', customerId: 'CUS-1002', date: shiftDays(-3), note: 'Spoke with customer; partial payment expected this week.', by: 'Chanthy Prum' }
    ],
    settings: { institutionName: 'Mekong Microfinance', branchName: 'Phnom Penh Main Branch', currency: 'USD', interestMethod: 'Flat rate', notifications: true }
  };
})();
