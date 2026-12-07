(function () {
  const MF = window.MF;
  const V = window.MFViews;
  const content = document.getElementById('pageContent');
  const modalEl = document.getElementById('appModal');
  const modal = () => bootstrap.Modal.getOrCreateInstance(modalEl);
  let charts = [];
  const tableStates = new WeakMap();
  let currentRoute = 'dashboard';
  let appReady = false;
  let reportState = { type: 'all', start: '', end: '', status: '' };
  const pageMeta = {
    dashboard: ['Dashboard', 'Overview'], customers: ['Customers', 'Customer directory'],
    loans: ['Loan management', 'Loan portfolio'], applications: ['Loan applications', 'Application pipeline'],
    disbursements: ['Disbursements', 'Payout transactions'], schedule: ['Repayment schedule', 'Installment tracking'],
    payments: ['Payments', 'Payment management'], overdue: ['Overdue loans', 'Collections monitoring'],
    reports: ['Reports', 'Financial insights'], users: ['User management', 'Access administration'],
    settings: ['Settings', 'Workspace configuration'], 'customer-details': ['Customer profile', 'Customer details'],
    'loan-details': ['Loan details', 'Facility details'], receipt: ['Payment receipt', 'Receipt']
  };
  const allowedDetail = { 'customer-details': 'customers', 'loan-details': 'loans', receipt: 'payments' };
  const esc = V.esc;
  const titleCase = (value) => value.replace(/-/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase());

  function parseRoute() {
    const raw = (location.hash || '#dashboard').slice(1);
    const [path, query] = raw.split('?');
    const segments = path.split('/').filter(Boolean);
    const route = segments[0] || 'dashboard';
    return { route, id: segments[1] || new URLSearchParams(query || '').get('id') };
  }
  function render() {
    if (!appReady) return;
    const session = MF.getSession();
    if (!session) { location.replace('login.html'); return; }
    const { route, id } = parseRoute();
    const pageKey = allowedDetail[route] || route;
    if (!MF.can(pageKey, session)) {
      showToast('Access restricted', `The ${session.role} demo role does not have permission to open this page.`, 'warning');
      location.hash = '#dashboard';
      return;
    }
    if (route !== currentRoute) document.getElementById('globalSearch').value = '';
    currentRoute = route;
    const title = pageMeta[route]?.[0] || 'Dashboard';
    const settings = MF.getData().settings || {};
    document.title = `${title} · ${settings.institutionName || 'Microfinance'}`;
    document.getElementById('pageTitle').innerHTML = route === 'dashboard' ? `Good morning, ${esc(session.name.split(' ')[0])} <span class="wave">✦</span>` : title;
    document.getElementById('breadcrumbPage').textContent = title;
    content.setAttribute('aria-busy', 'true');
    content.innerHTML = pageRenderer(route, id);
    enhanceTables();
    syncShell(session);
    applyFilters();
    renderNotifications();
    if (route === 'dashboard') initDashboardCharts();
    if (route === 'reports') initReportCharts();
    if (route === 'receipt') document.querySelector('.receipt-paper')?.classList.add('printable');
    content.setAttribute('aria-busy', 'false');
    content.focus({ preventScroll: true });
  }
  function pageRenderer(route, id) {
    switch (route) {
      case 'dashboard': return V.renderDashboard();
      case 'customers': return V.renderCustomers();
      case 'customer-details': return V.renderCustomerDetails(id);
      case 'loans': return V.renderLoans();
      case 'loan-details': return V.renderLoanDetails(id);
      case 'applications': return V.renderApplications();
      case 'disbursements': return V.renderDisbursements();
      case 'schedule': return V.renderSchedule();
      case 'payments': return V.renderPayments();
      case 'receipt': return V.renderReceipt(id);
      case 'overdue': return V.renderOverdue();
      case 'reports': return V.renderReports();
      case 'users': return V.renderUsers();
      case 'settings': return V.renderSettings();
      default: return V.renderDashboard();
    }
  }
  function syncShell(session) {
    document.querySelectorAll('.side-link[data-page]').forEach((link) => {
      const page = link.dataset.page;
      link.classList.toggle('active', page === currentRoute || (currentRoute === 'customer-details' && page === 'customers') || (currentRoute === 'loan-details' && page === 'loans') || (currentRoute === 'receipt' && page === 'payments'));
      link.classList.toggle('d-none', !MF.can(page, session));
    });
    const customersCount = MF.getData().customers.length;
    const data = MF.getData();
    const overdueCount = data.schedules.filter((x) => x.status === 'Overdue').length;
    const pendingCount = data.loans.filter((x) => ['Pending', 'Under Review'].includes(x.status)).length;
    const settings = data.settings || {};
    document.getElementById('brandName').textContent = settings.institutionName || 'Microfinance';
    document.getElementById('footerInstitution').textContent = settings.institutionName || 'Microfinance';
    document.getElementById('customerNavCount').textContent = String(customersCount).padStart(2, '0');
    document.getElementById('customerNavCount').classList.toggle('d-none', !MF.can('customers', session));
    document.getElementById('applicationNavCount').textContent = String(pendingCount);
    document.getElementById('applicationNavCount').classList.toggle('d-none', !MF.can('applications', session) || pendingCount === 0);
    document.getElementById('overdueNavCount').textContent = overdueCount > 9 ? '9+' : String(overdueCount || '!');
    document.getElementById('overdueNavCount').classList.toggle('d-none', !MF.can('overdue', session));
    document.getElementById('topUserName').textContent = session.name;
    document.getElementById('topUserRole').textContent = session.role;
    document.getElementById('menuUserName').textContent = session.name;
    document.getElementById('menuUserEmail').textContent = session.email;
    document.getElementById('profileSettingsLink').classList.toggle('d-none', !MF.can('settings', session));
    document.getElementById('topAvatar').textContent = V.initials(session.name);
    document.getElementById('menuAvatar').textContent = V.initials(session.name);
    document.getElementById('footerYear').textContent = new Date().getFullYear();
    const searchable = content.querySelector('.table-search, tbody tr[data-search]');
    document.getElementById('globalSearchWrap').classList.toggle('search-unavailable', !searchable);
    const currentNav = document.querySelector(`.side-link[data-page="${currentRoute}"]`);
    if (!currentNav && currentRoute === 'customer-details') document.querySelector('[data-page="customers"]')?.classList.add('active');
  }
  function renderNotifications() {
    const d = MF.getData();
    if (!d.settings.notifications) { document.getElementById('notificationList').innerHTML = '<div class="empty-state">In-app notifications are muted in Settings.</div>'; document.querySelector('.notification-ping')?.classList.add('d-none'); return; }
    const overdue = MF.can('overdue') ? d.schedules.filter((x) => x.status === 'Overdue').length : 0;
    const pending = MF.can('applications') ? d.loans.filter((x) => ['Pending', 'Under Review'].includes(x.status)).length : 0;
    const list = [];
    if (pending) list.push(`<div class="notification-item"><span class="notification-icon info"><i class="bi bi-file-earmark-text"></i></span><div><strong>${pending} applications need review</strong><p>New and in-review loan requests are in your pipeline.</p></div></div>`);
    if (overdue) list.push(`<div class="notification-item"><span class="notification-icon warn"><i class="bi bi-exclamation-triangle"></i></span><div><strong>${overdue} overdue installments</strong><p>Follow up on late customer repayments.</p></div></div>`);
    if (!list.length) list.push(`<div class="empty-state">You're all caught up.</div>`);
    document.querySelector('.notification-ping')?.classList.toggle('d-none', !pending && !overdue);
    document.getElementById('notificationList').innerHTML = list.join('');
  }
  function showToast(title, message, type = 'success') {
    const icon = type === 'warning' ? 'exclamation-triangle' : type === 'danger' ? 'x-circle' : 'check-circle';
    const id = `toast-${Date.now()}`;
    document.getElementById('toastContainer').insertAdjacentHTML('beforeend', `<div id="${id}" class="toast" role="status"><div class="toast-header"><i class="bi bi-${icon} me-2" style="color:${type === 'success' ? '#159b8e' : type === 'warning' ? '#d99a2b' : '#d94b4b'}"></i><strong class="me-auto" style="font-size:11px">${esc(title)}</strong><small class="text-muted">now</small><button type="button" class="btn-close ms-2" data-bs-dismiss="toast"></button></div><div class="toast-body">${esc(message)}</div></div>`);
    const node = document.getElementById(id);
    const instance = new bootstrap.Toast(node, { delay: 3600 });
    node.addEventListener('hidden.bs.toast', () => node.remove());
    instance.show();
  }
  function openModal(title, body, footer) {
    document.getElementById('appModalTitle').textContent = title;
    document.getElementById('appModalBody').innerHTML = body;
    document.getElementById('appModalFooter').innerHTML = footer || '<button class="btn btn-light" data-bs-dismiss="modal">Close</button>';
    modal().show();
  }
  function closeModal() { modal().hide(); }
  async function runAction(action) {
    try {
      await action();
    } catch (error) {
      showToast('Action failed', error.message || 'The server could not complete this request.', 'danger');
    }
  }
  function runFormAction(form, action) {
    const submit = document.querySelector(`[type="submit"][form="${form.id}"]`) || form.querySelector('[type="submit"]');
    if (!submit) return runAction(action);
    const label = submit.innerHTML;
    submit.disabled = true;
    submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Saving…';
    runAction(action).finally(() => {
      submit.disabled = false;
      submit.innerHTML = label;
    });
  }
  function field(label, name, value = '', type = 'text', required = true, hint = '') {
    const val = value === undefined || value === null ? '' : value;
    return `<div class="mb-3"><label class="form-label" for="f-${name}">${label}</label><input class="form-control" id="f-${name}" name="${name}" type="${type}" ${type === 'number' ? 'step="any"' : ''} value="${esc(val)}" ${required ? 'required' : ''}>${hint ? `<div class="form-text">${hint}</div>` : ''}</div>`;
  }
  function selectField(label, name, options, selected = '', required = true) {
    return `<div class="mb-3"><label class="form-label" for="f-${name}">${label}</label><select class="form-select" id="f-${name}" name="${name}" ${required ? 'required' : ''}>${options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(selected) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>`;
  }
  function textareaField(label, name, value = '', required = false) {
    return `<div class="mb-3"><label class="form-label" for="f-${name}">${label}</label><textarea class="form-control" id="f-${name}" name="${name}" rows="3" ${required ? 'required' : ''}>${esc(value)}</textarea></div>`;
  }
  function modalFooter(submitLabel = 'Save changes') { return `<button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button type="submit" form="entityForm" class="btn btn-primary"><i class="bi bi-check2"></i>${submitLabel}</button>`; }
  function customerForm(id) {
    if (!MF.canPerform('manageCustomers')) { showToast('Permission required', 'Your role cannot manage customer profiles.', 'warning'); return; }
    const c = id ? MF.customer(id) : { name:'', gender:'Female', dob:'', phone:'', email:'', address:'', identity:'', occupation:'', status:'Active' };
    if (!c) return;
    openModal(id ? 'Edit customer profile' : 'Register new customer', `<form id="entityForm" data-form="customer" data-id="${id || ''}"><div class="alert-soft mb-3"><i class="bi bi-person-vcard"></i>Use fictional contact and identity information for this frontend demonstration.</div><div class="row g-3"><div class="col-md-6">${field('Full name','name',c.name)}</div><div class="col-md-6">${selectField('Gender','gender',['Female','Male','Other'].map(x=>({value:x,label:x})),c.gender)}</div><div class="col-md-6">${field('Date of birth','dob',c.dob,'date')}</div><div class="col-md-6">${field('Phone number','phone',c.phone,'tel')}</div><div class="col-md-6">${field('Email address','email',c.email,'email',false)}</div><div class="col-md-6">${field('Identity number','identity',c.identity)}</div><div class="col-md-6">${field('Occupation','occupation',c.occupation)}</div><div class="col-md-6">${selectField('Customer status','status',['Active','Inactive'].map(x=>({value:x,label:x})),c.status)}</div><div class="col-12">${field('Residential address','address',c.address)}</div></div></form>`, modalFooter(id ? 'Save customer' : 'Create customer'));
  }
  function applicationForm(customerId = '') {
    if (!MF.canPerform('createApplication')) { showToast('Permission required', 'Your role cannot create loan applications.', 'warning'); return; }
    if (!MF.getData().customers.length) { showToast('Add a customer first', 'A loan application must be linked to an existing customer.', 'warning'); return; }
    const customers = MF.getData().customers.filter((c) => c.status === 'Active');
    const options = customers.map((c)=>({value:c.id,label:`${c.name} · ${c.id}`}));
    const preferred = customerId || options[0]?.value;
    openModal('Create loan application', `<form id="entityForm" data-form="application"><div class="alert-soft mb-3"><i class="bi bi-calculator"></i>Estimates use a flat-rate method: principal × annual rate × term in years. The same method is used when the repayment schedule is generated.</div><div class="row g-3"><div class="col-md-6">${selectField('Select customer','customerId',options,preferred)}</div><div class="col-md-6">${field('Requested loan amount','amount','1500','number')}</div><div class="col-md-4">${field('Annual interest rate (%)','rate','18','number')}</div><div class="col-md-4">${field('Loan term (months)','term','12','number')}</div><div class="col-md-4">${selectField('Payment frequency','frequency',['Monthly','Bi-weekly','Weekly'].map(x=>({value:x,label:x})), 'Monthly')}</div><div class="col-12">${field('Loan purpose','purpose','','text')}</div><div class="col-12">${textareaField('Notes','notes','',false)}</div></div><div class="p-3 rounded-3 mt-1" style="background:#f5faf9;border:1px solid #e3f0ed"><div class="d-flex justify-content-between"><span class="text-muted-custom" style="font-size:9px">Estimated total repayment</span><strong id="applicationEstimate" style="font-size:12px;color:#148c80">—</strong></div><small id="applicationInstallment" class="text-muted-custom" style="font-size:9px">Enter loan terms to calculate the installment estimate.</small></div></form>`, modalFooter('Submit application'));
    updateApplicationEstimate();
  }
  function updateApplicationEstimate() {
    const form = document.querySelector('#entityForm[data-form="application"]');
    if (!form) return;
    const v = new FormData(form);
    const calc = MF.calcLoan(v.get('amount'), v.get('rate'), v.get('term'), v.get('frequency'));
    document.getElementById('applicationEstimate').textContent = MF.money(calc.total);
    document.getElementById('applicationInstallment').textContent = `${calc.periods} installments · ${MF.money(calc.installment)} each · Interest ${MF.money(calc.interest)}`;
  }
  function loanEditForm(id) {
    if (!['Admin','Loan Officer'].includes(MF.getSession()?.role)) { showToast('Permission required', 'Only Admin and Loan Officer roles can edit loan terms.', 'warning'); return; }
    const l = MF.loan(id);
    if (!l || !['Pending','Under Review'].includes(l.status)) { showToast('Loan cannot be edited', 'Only pending or in-review applications can be edited.', 'warning'); return; }
    openModal(`Edit loan · ${l.id}`, `<form id="entityForm" data-form="loan-edit" data-id="${esc(l.id)}"><div class="row g-3"><div class="col-md-6">${field('Principal amount','amount',l.amount,'number')}</div><div class="col-md-6">${field('Annual interest rate (%)','rate',l.rate,'number')}</div><div class="col-md-6">${field('Loan term (months)','term',l.term,'number')}</div><div class="col-md-6">${selectField('Payment frequency','frequency',['Monthly','Bi-weekly','Weekly'].map(x=>({value:x,label:x})),l.frequency)}</div><div class="col-12">${field('Loan purpose','purpose',l.purpose)}</div><div class="col-12">${textareaField('Internal notes','notes',l.notes || '')}</div></div></form>`, modalFooter('Save loan'));
  }
  function reviewForm(id) {
    const l = MF.loan(id); if (!l) return;
    if (!MF.canApprove()) { showToast('Permission required', 'Only Admin and Branch Manager roles can approve or reject loans.', 'warning'); return; }
    const c = MF.customer(l.customerId) || {};
    const calc = MF.calcLoan(l.amount,l.rate,l.term,l.frequency);
    openModal(`Review application · ${l.id}`, `<div class="d-flex align-items-center gap-3 mb-3 p-3 rounded-3" style="background:#f7fafb"><span class="customer-avatar" style="width:42px;height:42px">${V.initials(c.name)}</span><div><strong class="d-block" style="font-size:12px">${esc(c.name || 'Customer')}</strong><small class="text-muted-custom">${esc(c.id || '')} · ${esc(c.phone || '')}</small></div>${V.badge(l.status)}</div><div class="row g-3 mb-3"><div class="col-6"><small class="text-muted-custom d-block" style="font-size:8px">REQUESTED PRINCIPAL</small><strong style="font-family:var(--display);font-size:18px">${MF.money(l.amount)}</strong></div><div class="col-6"><small class="text-muted-custom d-block" style="font-size:8px">ESTIMATED TOTAL</small><strong style="font-family:var(--display);font-size:18px">${MF.money(calc.total)}</strong></div><div class="col-4"><small class="text-muted-custom d-block" style="font-size:8px">INTEREST</small><strong style="font-size:10px">${l.rate}% p.a.</strong></div><div class="col-4"><small class="text-muted-custom d-block" style="font-size:8px">TERM</small><strong style="font-size:10px">${l.term} months</strong></div><div class="col-4"><small class="text-muted-custom d-block" style="font-size:8px">FREQUENCY</small><strong style="font-size:10px">${esc(l.frequency)}</strong></div></div><div class="alert-soft mb-3"><i class="bi bi-info-circle"></i>Review customer repayment capacity and supporting information before making a decision. The server validates and records the outcome.</div><form id="reviewForm" data-form="review" data-id="${esc(l.id)}">${textareaField('Rejection reason (required only when rejecting)','reason','',false)}</form>`, `<button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button type="button" class="btn btn-outline-danger" data-action="reject-application" data-id="${esc(l.id)}"><i class="bi bi-x-lg"></i>Reject</button><button type="button" class="btn btn-primary" data-action="approve-application" data-id="${esc(l.id)}"><i class="bi bi-check2"></i>Approve application</button>`);
  }
  function disbursementForm(id = '') {
    if (!MF.canPerform('recordDisbursement')) { showToast('Permission required', 'Only Finance Staff and Admin can record disbursements.', 'warning'); return; }
    const approved = MF.getData().loans.filter((l)=>l.status==='Approved');
    if (id && !approved.some((l)=>l.id===id)) { showToast('Not eligible', 'Only approved loans can be disbursed.', 'warning'); return; }
    if (!approved.length) { showToast('No approved loans', 'Approve a loan application before recording a disbursement.', 'warning'); return; }
    const opts = approved.map((l)=>({value:l.id,label:`${l.id} · ${MF.customer(l.customerId)?.name || ''} · ${MF.money(l.amount)}`}));
    openModal('Record loan disbursement', `<form id="entityForm" data-form="disbursement"><div class="alert-soft mb-3"><i class="bi bi-shield-check"></i>Only applications with Approved status can be disbursed. A repayment schedule will be generated automatically.</div>${selectField('Approved loan','loanId',opts,id || opts[0].value)}<div class="row g-3"><div class="col-md-6">${field('Disbursement date','date',MF.formatUSDate(MF.todayISO()),'text',true,'Enter as MM/DD/YYYY.')}</div><div class="col-md-6">${selectField('Disbursement method','method',['Cash','Bank Transfer','Mobile Money'].map(x=>({value:x,label:x})),'Bank Transfer')}</div><div class="col-12">${field('Transaction reference','reference',`TRX-${Date.now().toString().slice(-7)}`)}</div></div><div id="disbursementPreview" class="p-3 rounded-3" style="background:#f7fafb;font-size:10px"></div></form>`, modalFooter('Confirm disbursement'));
    const dateInput = document.querySelector('#entityForm[data-form="disbursement"] input[name="date"]');
    dateInput.placeholder = 'MM/DD/YYYY';
    dateInput.inputMode = 'numeric';
    dateInput.maxLength = 10;
    dateInput.pattern = '(0[1-9]|1[0-2])/(0[1-9]|[12][0-9]|3[01])/[0-9]{4}';
    dateInput.title = 'Enter a valid date in MM/DD/YYYY format.';
    updateDisbursementPreview();
  }
  function updateDisbursementPreview() {
    const form = document.querySelector('#entityForm[data-form="disbursement"]'); if (!form) return;
    const l = MF.loan(new FormData(form).get('loanId'));
    document.getElementById('disbursementPreview').innerHTML = l ? `<div class="d-flex justify-content-between"><span class="text-muted-custom">Customer</span><strong>${esc(MF.customer(l.customerId)?.name || '')}</strong></div><div class="d-flex justify-content-between mt-2"><span class="text-muted-custom">Approved amount</span><strong style="color:#159b8e">${MF.money(l.amount)}</strong></div><div class="d-flex justify-content-between mt-2"><span class="text-muted-custom">Expected installments</span><strong>${MF.calcLoan(l.amount,l.rate,l.term,l.frequency).periods}</strong></div>` : 'Select an approved loan.';
  }
  function paymentForm() {
    if (!MF.canPerform('recordPayment')) { showToast('Permission required', 'Only Finance Staff and Admin can record payments.', 'warning'); return; }
    const active = MF.getData().loans.filter((l)=>l.status==='Active' && Number(l.outstanding)>0);
    if (!active.length) { showToast('No eligible loans', 'Payments require an active, disbursed loan with an outstanding balance. Approve and disburse a loan first.', 'warning'); return; }
    const opts = active.map((l)=>({value:l.id,label:`${l.id} · ${MF.customer(l.customerId)?.name || ''} · ${MF.money(l.outstanding)} outstanding`}));
    openModal('Record customer payment', `<form id="entityForm" data-form="payment"><div class="alert-soft mb-3"><i class="bi bi-receipt"></i>Payments are applied to the oldest unpaid installments first. The amount cannot exceed the current loan outstanding balance.</div>${selectField('Select loan','loanId',opts,opts[0].value)}<div class="row g-3"><div class="col-md-6">${field('Amount due (next unpaid installment)','amountDue','','text',false)}</div><div class="col-md-6">${field('Outstanding balance','outstanding','','text',false)}</div><div class="col-md-6">${field('Amount paid','amount','','number')}</div><div class="col-md-6">${field('Payment date','date',MF.todayISO(),'date')}</div><div class="col-md-6">${selectField('Payment method','method',['Cash','Mobile Money','Bank Transfer','Cheque'].map(x=>({value:x,label:x})),'Mobile Money')}</div><div class="col-md-6">${field('Transaction reference','reference',`PMT-${Date.now().toString().slice(-7)}`,'text',false)}</div><div class="col-12">${textareaField('Notes','notes','',false)}</div></div></form>`, modalFooter('Save payment'));
    updatePaymentPreview();
  }
  function updatePaymentPreview() {
    const form = document.querySelector('#entityForm[data-form="payment"]'); if (!form) return;
    const v = new FormData(form); const l = MF.loan(v.get('loanId')); if (!l) return;
    const next = MF.loanSchedules(l.id).filter((r)=>r.remaining>0).sort((a,b)=>a.dueDate.localeCompare(b.dueDate))[0];
    form.elements.amountDue.readOnly = true; form.elements.outstanding.readOnly = true;
    form.elements.amountDue.value = next ? `${MF.money(next.remaining)} · installment #${next.installment}` : 'No scheduled balance';
    form.elements.outstanding.value = MF.money(l.outstanding || 0);
    if (!form.dataset.amountTouched && next) form.elements.amount.value = next.remaining.toFixed(2);
    form.dataset.max = String(l.outstanding || 0);
  }

  function loanCalculatorModal() {
    openModal('Loan repayment calculator', `<form id="calculatorForm"><div class="alert-soft mb-3"><i class="bi bi-calculator"></i>Flat-rate interest is calculated as principal × annual rate × term in years. This estimate matches application and repayment schedule calculations.</div><div class="row g-3"><div class="col-md-6">${field('Principal amount','principal','2500','number')}</div><div class="col-md-6">${field('Annual interest rate (%)','rate','18','number')}</div><div class="col-md-6">${field('Loan term (months)','term','12','number')}</div><div class="col-md-6">${selectField('Payment frequency','frequency',['Monthly','Bi-weekly','Weekly'].map(x=>({value:x,label:x})),'Monthly')}</div></div></form><div class="p-3 rounded-3 mt-2" style="background:#f5faf9;border:1px solid #e3f0ed"><div class="row g-3"><div class="col-6"><small class="text-muted-custom d-block" style="font-size:8px">ESTIMATED INTEREST</small><strong id="calcInterest" style="font-size:14px;color:#344b5b">—</strong></div><div class="col-6"><small class="text-muted-custom d-block" style="font-size:8px">TOTAL REPAYMENT</small><strong id="calcTotal" style="font-size:14px;color:#159b8e">—</strong></div><div class="col-6"><small class="text-muted-custom d-block" style="font-size:8px">INSTALLMENT COUNT</small><strong id="calcPeriods" style="font-size:14px;color:#344b5b">—</strong></div><div class="col-6"><small class="text-muted-custom d-block" style="font-size:8px">ESTIMATED INSTALLMENT</small><strong id="calcInstallment" style="font-size:14px;color:#159b8e">—</strong></div></div></div>`, `<button type="button" class="btn btn-light" data-bs-dismiss="modal">Close</button><button type="button" class="btn btn-primary" data-action="calculator-to-application"><i class="bi bi-file-earmark-plus"></i>Use in application</button>`);
    updateLoanCalculator();
  }
  function updateLoanCalculator() {
    const form=document.getElementById('calculatorForm'); if(!form)return;
    const v=new FormData(form); const calc=MF.calcLoan(v.get('principal'),v.get('rate'),v.get('term'),v.get('frequency'));
    document.getElementById('calcInterest').textContent=MF.money(calc.interest);
    document.getElementById('calcTotal').textContent=MF.money(calc.total);
    document.getElementById('calcPeriods').textContent=String(calc.periods);
    document.getElementById('calcInstallment').textContent=MF.money(calc.installment);
  }

  function followUpForm(loanId) {
    if (!MF.canPerform('addFollowUp')) { showToast('Permission required', 'Your role cannot add collection follow-up notes.', 'warning'); return; }
    const l = MF.loan(loanId); if (!l) return;
    const c = MF.customer(l.customerId);
    openModal('Add collection follow-up note', `<div class="d-flex align-items-center gap-2 mb-3"><span class="customer-avatar">${V.initials(c?.name)}</span><div><strong style="font-size:11px">${esc(c?.name || '')}</strong><small class="d-block text-muted-custom" style="font-size:9px">${esc(loanId)}</small></div></div><form id="entityForm" data-form="followup" data-id="${esc(loanId)}">${textareaField('Follow-up note','note','',true)}<div class="form-text">Record the customer contact outcome, agreed next step or reminder.</div></form>`, modalFooter('Save follow-up'));
  }
  function userForm(id) {
    if (!MF.canManageUsers()) return;
    const data = MF.getData();
    const u = id ? data.users.find((x)=>x.id===id) : { name:'', username:'', email:'', role:'Loan Officer', status:'Active', branchId:'' };
    if (!u) return;
    const branchOptions = [{ value: '', label: 'No branch (Admin only)' }, ...(data.branches || []).map((branch) => ({ value: branch.branchId, label: branch.name }))];
    openModal(id ? 'Edit system user' : 'Add system user', `<form id="entityForm" data-form="user" data-id="${id || ''}"><div class="alert-soft mb-3"><i class="bi bi-person-gear"></i>These are login accounts and role assignments, not staff HR records.</div><div class="row g-3"><div class="col-md-6">${field('Full name','name',u.name)}</div><div class="col-md-6">${field('Username','username',u.username || '')}</div><div class="col-md-6">${field('Email address','email',u.email,'email')}</div>${id ? '' : `<div class="col-md-6"><label class="form-label" for="f-password">Temporary password</label><input class="form-control" id="f-password" name="password" type="password" minlength="12" autocomplete="new-password" required><div class="form-text">Use at least 12 characters. Share it through a secure channel.</div></div>`}<div class="col-md-6">${selectField('System role','role',['Admin','Loan Officer','Finance Staff','Branch Manager'].map(x=>({value:x,label:x})),u.role)}</div><div class="col-md-6">${selectField('Branch','branchId',branchOptions,u.branchId || '',false)}</div><div class="col-md-6">${selectField('Account status','status',['Active','Inactive'].map(x=>({value:x,label:x})),u.status)}</div></div></form>`, modalFooter(id ? 'Save user' : 'Create user'));
  }
  function branchForm(id) {
    const data = MF.getData();
    const branch = id ? (data.branches || []).find((item) => item.branchId === id) : { branchId: '', name: '', address: '', status: 'active' };
    if (!branch) return;
    const managers = [{ value: '', label: 'Unassigned' }, ...data.users
      .filter((user) => user.role === 'Branch Manager' && user.status === 'Active')
      .map((user) => ({ value: user.id, label: user.name }))];
    const managerId = (data.users || []).find((user) => user.branchId === branch.branchId && user.role === 'Branch Manager')?.id || '';
    const branchIdField = id
      ? `<div class="col-md-6"><label class="form-label">Branch ID</label><input class="form-control" value="${esc(branch.branchId)}" disabled></div>`
      : `<div class="col-md-6"><label class="form-label" for="f-branchId">Branch ID</label><input class="form-control" id="f-branchId" name="branchId" pattern="[a-z0-9][a-z0-9-]{1,39}" required></div>`;
    openModal(id ? 'Edit branch' : 'Create branch', `<form id="entityForm" data-form="branch" data-id="${esc(id || '')}"><div class="row g-3">${branchIdField}<div class="col-md-6">${field('Branch name','name',branch.name)}</div><div class="col-12">${field('Address','address',branch.address || '')}</div><div class="col-md-6">${selectField('Branch manager','managerId',managers,managerId,false)}</div>${id ? `<div class="col-md-6">${selectField('Status','status',[{value:'active',label:'Active'},{value:'inactive',label:'Inactive'}],branch.status)}</div>` : ''}</div></form>`, modalFooter(id ? 'Save branch' : 'Create branch'));
  }
  function resetUserPasswordForm(id) {
    openModal('Reset user password', `<form id="entityForm" data-form="reset-password" data-id="${esc(id)}"><div class="alert-soft mb-3"><i class="bi bi-shield-lock"></i>Deliver the new password to the user through a secure channel.</div><label class="form-label" for="f-password">New password</label><input class="form-control" id="f-password" name="password" type="password" minlength="12" maxlength="128" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).{12,128}" autocomplete="new-password" required><div class="form-text">At least 12 characters, including lowercase, uppercase, and a number.</div></form>`, modalFooter('Reset password'));
  }
  function confirmModal(title, message, confirmAction, id, danger = false) {
    openModal(title, `<div class="d-flex gap-3 align-items-start"><span class="stat-icon ${danger ? 'red' : 'gold'}" style="width:36px;height:36px;flex-shrink:0"><i class="bi bi-${danger ? 'exclamation-triangle' : 'info-circle'}"></i></span><p style="font-size:11px;color:#637483;line-height:1.65;margin:2px 0 0">${message}</p></div>`, `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="${confirmAction}" data-id="${esc(id || '')}">Confirm</button>`);
  }

  async function handleFormSubmit(form) {
    const type = form.dataset.form;
    const values = Object.fromEntries(new FormData(form).entries());
    const d = MF.getData();
    const roles = { Admin: 'admin', 'Loan Officer': 'loan_officer', 'Finance Staff': 'finance_staff', 'Branch Manager': 'branch_manager' };
    const frequencies = { Monthly: 'monthly', 'Bi-weekly': 'bi_weekly', Weekly: 'weekly' };
    const methods = { Cash: 'cash', 'Bank Transfer': 'bank_transfer', 'Mobile Money': 'other', Cheque: 'other' };
    if (type === 'customer') {
      const id = form.dataset.id;
      const body = { fullName: values.name, gender: values.gender, dateOfBirth: values.dob, phone: values.phone, email: values.email, address: values.address, identityNumber: values.identity, occupation: values.occupation };
      if (id) {
        const customer = MF.customer(id);
        await MFAPI.request(`/customers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
        if (customer.status !== values.status) await MFAPI.request(`/customers/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: values.status.toLowerCase() }) });
      } else {
        const created = await MFAPI.request('/customers', { method: 'POST', body: JSON.stringify(body) });
        if (values.status === 'Inactive') await MFAPI.request(`/customers/${encodeURIComponent(created.data.customerId)}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'inactive' }) });
      }
      await MFAPI.refreshData();
      closeModal();
      showToast(id ? 'Customer updated' : 'Customer registered', 'Customer information was saved to the server.');
      render();
    }
    if (type === 'application') {
      const calc = MF.calcLoan(values.amount, values.rate, values.term, values.frequency);
      const result = await MFAPI.request('/loans', { method: 'POST', body: JSON.stringify({
        customerId: values.customerId, requestedAmount: Number(values.amount), interestRate: Number(values.rate),
        interestMethod: 'flat', loanTermMonths: Number(values.term),
        paymentFrequency: frequencies[values.frequency], loanPurpose: values.purpose, notes: values.notes
      }) });
      await MFAPI.refreshData();
      closeModal();
      showToast('Application submitted', `${result.data.loanId} submitted for review · estimated total ${MF.money(calc.total)}.`);
      location.hash = '#applications';
    }
    if (type === 'loan-edit') {
      if (!(Number(values.amount) > 0) || !(Number(values.rate) >= 0) || !(Number.isInteger(Number(values.term)) && Number(values.term) > 0) || Number(values.term) > 120) { showToast('Check loan terms', 'Principal and term must be greater than zero. Term must be a whole number from 1 to 120 months and interest cannot be negative.', 'warning'); return; }
      const id = form.dataset.id;
      await MFAPI.request(`/loans/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({
        requestedAmount: Number(values.amount), interestRate: Number(values.rate),
        loanTermMonths: Number(values.term), paymentFrequency: frequencies[values.frequency],
        loanPurpose: values.purpose, notes: values.notes
      }) });
      await MFAPI.refreshData();
      closeModal();
      showToast('Loan updated', `${id} changes saved.`);
      render();
    }
    if (type === 'disbursement') {
      const l = MF.loan(values.loanId);
      if (!l || l.status !== 'Approved') { showToast('Disbursement blocked', 'The selected loan is no longer eligible for disbursement.', 'danger'); return; }
      const disbursementDate = MF.parseUSDate(values.date);
      if (!disbursementDate) { showToast('Invalid disbursement date', 'Enter a valid date in MM/DD/YYYY format.', 'warning'); return; }
      await MFAPI.request('/disbursements', { method: 'POST', body: JSON.stringify({
        loanId: l.id, amount: l.amount, disbursementDate,
        disbursementMethod: methods[values.method] || 'other',
        transactionReference: values.reference
      }) });
      await MFAPI.refreshData();
      closeModal();
      showToast('Loan disbursed', `${l.id} is active and its repayment schedule was generated.`);
      location.hash = '#disbursements';
    }
    if (type === 'payment') {
      const l = MF.loan(values.loanId); const amount = Number(values.amount);
      if (!l || l.status !== 'Active') { showToast('Payment blocked', 'Select an active loan.', 'danger'); return; }
      if (!Number.isFinite(amount) || amount <= 0) { showToast('Invalid amount', 'Enter a payment amount greater than zero.', 'warning'); return; }
      if (amount - Number(l.outstanding || 0) > 0.005) { showToast('Payment exceeds balance', `Maximum payment allowed is ${MF.money(l.outstanding)}.`, 'danger'); return; }
      const result = await MFAPI.request('/payments', { method: 'POST', body: JSON.stringify({
        loanId: l.id, amountPaid: amount, paymentDate: values.date,
        paymentMethod: methods[values.method] || 'other',
        transactionReference: values.reference || `PMT-${Date.now()}`, notes: values.notes
      }) });
      await MFAPI.refreshData();
      closeModal();
      showToast('Payment recorded', `${MF.money(amount)} applied to ${l.id}. Receipt ${result.data.receiptNumber} generated.`);
      location.hash = `#receipt/${result.data.id}`;
    }
    if (type === 'followup') {
      const loan = MF.loan(form.dataset.id);
      await MFAPI.request(`/overdue/${encodeURIComponent(loan.id)}/follow-ups`, { method: 'POST', body: JSON.stringify({ note: values.note }) });
      await MFAPI.refreshData();
      closeModal();
      showToast('Follow-up saved', 'The collection note was added to the activity log.');
      render();
    }
    if (type === 'user') {
      const id = form.dataset.id;
      if (id) {
        const u = d.users.find((x)=>x.id===id);
        if (!u) return;
        if (u.id === MF.getSession().id && values.status === 'Inactive') { showToast('Cannot deactivate current user', 'You cannot deactivate the account currently signed in.', 'warning'); return; }
        const userUpdate = { fullName: values.name, username: values.username, email: values.email };
        if (values.branchId) userUpdate.branchId = values.branchId;
        await MFAPI.request(`/users/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(userUpdate) });
        if (u.role !== values.role) await MFAPI.request(`/users/${encodeURIComponent(id)}/role`, { method: 'PATCH', body: JSON.stringify({ role: roles[values.role] }) });
        if ((u.status === 'Active') !== (values.status === 'Active')) await MFAPI.request(`/users/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ isActive: values.status === 'Active' }) });
      } else {
        await MFAPI.request('/users', { method: 'POST', body: JSON.stringify({
          fullName: values.name, username: values.username, email: values.email,
          password: values.password, role: roles[values.role], branchId: values.branchId || null, isActive: values.status === 'Active'
        }) });
      }
      await MFAPI.refreshData();
      closeModal();
      showToast(id ? 'User updated' : 'User created', 'System account and role assignment were saved to the server.');
      render();
    }
    if (type === 'branch') {
      const id = form.dataset.id;
      const body = { name: values.name, address: values.address || '', managerId: values.managerId || null };
      if (id) {
        body.status = values.status;
        await MFAPI.request(`/branches/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        body.branchId = values.branchId;
        if (!values.managerId) delete body.managerId;
        await MFAPI.request('/branches', { method: 'POST', body: JSON.stringify(body) });
      }
      await MFAPI.refreshData();
      closeModal();
      showToast(id ? 'Branch updated' : 'Branch created', 'Branch information was saved to the server.');
      render();
    }
    if (type === 'settings') {
      if (d.settings.serverManaged) {
        await MFAPI.request('/settings', {
          method: 'PATCH',
          body: JSON.stringify({
            institutionName: values.institutionName,
            currency: values.currency,
            notifications: values.notifications === 'on'
          })
        });
        await MFAPI.refreshData();
        showToast('Settings saved', 'Institution settings were updated on the server.');
        render();
      } else {
        closeModal();
        showToast('Settings unavailable', 'Workspace settings are managed by the backend.', 'warning');
      }
    }
    if (type === 'reset-password') {
      const userId = form.dataset.id;
      await MFAPI.request(`/users/${encodeURIComponent(form.dataset.id)}/password`, {
        method: 'PATCH', body: JSON.stringify({ newPassword: values.password })
      });
      closeModal();
      if (userId === MF.getSession().id) {
        MF.clearSession();
        location.replace('login.html');
        return;
      }
      showToast('Password reset', 'The password was changed. Deliver it to the user through a secure channel.');
    }
  }

  async function approveApplication(id) {
    if (!MF.canApprove()) return;
    const l = MF.loan(id); if (!l || !['Pending','Under Review'].includes(l.status)) return;
    await MFAPI.request(`/loans/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });
    await MFAPI.refreshData();
    closeModal();
    showToast('Application approved', `${id} is ready for disbursement.`);
    render();
  }
  async function rejectApplication(id) {
    if (!MF.canApprove()) return;
    const form = document.getElementById('reviewForm'); const reason = form?.elements.reason.value.trim();
    if (!reason) { form?.elements.reason.focus(); showToast('Reason required', 'Enter a rejection reason before rejecting this application.', 'warning'); return; }
    const l = MF.loan(id); if (!l) return;
    await MFAPI.request(`/loans/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'rejected', rejectionReason: reason }) });
    await MFAPI.refreshData();
    closeModal();
    showToast('Application rejected', `${id} was marked as rejected.`);
    render();
  }
  async function archiveCustomer(id) {
    if (!MF.canPerform('manageCustomers')) { showToast('Permission required', 'Your role cannot archive customer profiles.', 'warning'); return; }
    const c = MF.customer(id); if (!c) return;
    await MFAPI.request(`/customers/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'inactive' }) });
    await MFAPI.refreshData();
    closeModal();
    showToast('Customer archived', `${c.name} is now marked inactive.`);
    render();
  }
  async function toggleUser(id) {
    const u = MF.getData().users.find((x)=>x.id===id); if (!u) return;
    if (u.id === MF.getSession().id) { showToast('Action not allowed', 'You cannot deactivate the account currently signed in.', 'warning'); return; }
    const isActive = u.status !== 'Active';
    await MFAPI.request(`/users/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
    await MFAPI.refreshData();
    showToast('Account status updated', `${u.name} is now ${isActive ? 'active' : 'inactive'}.`);
    render();
  }
  function enhanceTables() {
    content.querySelectorAll('.table').forEach((table) => {
      const body = table.tBodies[0];
      if (!body) return;
      const rows = [...body.rows].filter((row) => !row.querySelector('.table-empty'));
      const state = { page: 0, pageSize: 10, sortIndex: -1, sortDirection: 1 };
      tableStates.set(table, state);
      [...table.tHead?.rows[0]?.cells || []].forEach((header, index) => {
        if (!header.textContent.trim()) return;
        header.dataset.sortIndex = String(index);
        header.tabIndex = 0;
        header.setAttribute('aria-label', `Sort by ${header.textContent.trim()}`);
        header.setAttribute('aria-sort', 'none');
        header.insertAdjacentHTML('beforeend', ' <i class="bi bi-arrow-down-up table-sort-icon" aria-hidden="true"></i>');
      });
      if (rows.length > state.pageSize) {
        const pager = document.createElement('div');
        pager.className = 'table-pagination';
        pager.innerHTML = '<span class="table-page-info" aria-live="polite"></span><div class="table-page-actions"><button class="btn btn-light btn-sm" type="button" data-table-page="-1" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button><button class="btn btn-light btn-sm" type="button" data-table-page="1" aria-label="Next page"><i class="bi bi-chevron-right"></i></button></div>';
        table.closest('.table-wrap').insertAdjacentElement('afterend', pager);
        state.pager = pager;
      }
    });
  }
  function renderTablePage(table) {
    const state = tableStates.get(table);
    if (!state) return;
    const body = table.tBodies[0];
    const rows = [...body.rows].filter((row) => !row.querySelector('.table-empty'));
    const matching = rows.filter((row) => row.dataset.filteredOut !== 'true');
    const pageCount = Math.max(1, Math.ceil(matching.length / state.pageSize));
    state.page = Math.min(state.page, pageCount - 1);
    const first = state.page * state.pageSize;
    const pageRows = new Set(matching.slice(first, first + state.pageSize));
    rows.forEach((row) => row.classList.toggle('d-none', !pageRows.has(row)));
    if (!state.pager) return;
    state.pager.querySelector('.table-page-info').textContent = matching.length
      ? `Showing ${first + 1}–${Math.min(first + state.pageSize, matching.length)} of ${matching.length}`
      : 'No matching records';
    state.pager.querySelector('[data-table-page="-1"]').disabled = state.page === 0;
    state.pager.querySelector('[data-table-page="1"]').disabled = state.page >= pageCount - 1;
  }
  function applyFilters() {
    const search = (content.querySelector('.table-search')?.value || document.getElementById('globalSearch').value || '').trim().toLowerCase();
    const gender = content.querySelector('#customerGenderFilter')?.value || '';
    const statusIds = ['customerStatusFilter','loanStatusFilter','applicationStatusFilter','userStatusFilter'];
    const statusFilter = statusIds.map((id)=>content.querySelector(`#${id}`)?.value).find((v)=>v !== undefined) || '';
    const roleFilter = content.querySelector('#userRoleFilter')?.value || '';
    const branchFilter = content.querySelector('#userBranchFilter')?.value || '';
    const scheduleFilter = content.querySelector('#scheduleFilter')?.value || '';
    const paymentDate = content.querySelector('#paymentDateFilter')?.value || '';
    const overdueDays = Number(content.querySelector('#overdueDaysFilter')?.value || 0);
    const now = new Date(`${MF.todayISO()}T12:00:00`);
    content.querySelectorAll('.table').forEach((table) => {
      const rows = [...table.querySelectorAll('tbody tr')].filter((row) => !row.querySelector('.table-empty'));
      rows.forEach((row) => {
        const date = row.dataset.date;
        const due = date ? new Date(`${date}T12:00:00`) : null;
        const searchableText = (row.dataset.search || row.textContent || '').toLowerCase();
        let show = !search || searchableText.includes(search);
        if (gender && row.dataset.gender !== gender) show = false;
        if (statusFilter && row.dataset.status !== statusFilter) show = false;
        if (roleFilter && row.dataset.role !== roleFilter) show = false;
        if (branchFilter && row.dataset.branch !== branchFilter) show = false;
        if (paymentDate && row.dataset.date !== paymentDate) show = false;
        if (overdueDays && Number(row.dataset.days || 0) < overdueDays) show = false;
        if (scheduleFilter === 'overdue' && row.dataset.status !== 'Overdue') show = false;
        if (scheduleFilter === 'completed' && row.dataset.status !== 'Paid') show = false;
        if (scheduleFilter === 'today' && (!due || date !== MF.todayISO())) show = false;
        if (scheduleFilter === 'week' && (!due || due < now || due > new Date(now.getTime() + 7 * 86400000))) show = false;
        if (scheduleFilter === 'month' && (!date || date.slice(0, 7) !== MF.todayISO().slice(0, 7))) show = false;
        row.dataset.filteredOut = String(!show);
      });
      const state = tableStates.get(table);
      if (state) state.page = 0;
      renderTablePage(table);
    });
    const visible = content.querySelectorAll('tbody tr[data-filtered-out="false"]').length;
    const meta = content.querySelector('.pagination-meta');
    if (meta && (search || gender || statusFilter || scheduleFilter || paymentDate || overdueDays)) meta.textContent = `${visible} matching records`;
  }

  function monthKeys(count = 6) {
    const d = new Date(); d.setDate(1);
    const keys = [];
    for (let i = count - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth()-i, 1); keys.push(`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}`); }
    return keys;
  }
  function sumByMonth(records, dateKey, amountKey, keys) { return keys.map((key)=>records.filter((r)=>(r[dateKey]||'').slice(0,7)===key).reduce((s,r)=>s+Number(r[amountKey]||0),0)); }
  function chartBaseOptions() { return { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false},tooltip:{backgroundColor:'#173447',padding:10,titleFont:{family:'DM Sans',size:10},bodyFont:{family:'DM Sans',size:10},displayColors:true}}, scales:{x:{grid:{display:false},ticks:{color:'#91a0aa',font:{family:'DM Sans',size:9}}},y:{grid:{color:'#edf1f4',drawBorder:false},ticks:{color:'#91a0aa',font:{family:'DM Sans',size:9},callback:(v)=>MF.money(v,true)},beginAtZero:true}}}; }
  function destroyCharts() { charts.forEach((chart)=>{try{chart.destroy();}catch(_){}}); charts=[]; }
  function initDashboardCharts() {
    destroyCharts(); if (!window.Chart) return;
    const d = MF.getData(); const keys = monthKeys(6); const labels = keys.map((key)=>new Date(`${key}-01T12:00:00`).toLocaleDateString('en-US',{month:'short'}));
    const disbursed = sumByMonth(d.disbursements,'date','amount',keys); const paid = sumByMonth(d.payments,'date','amount',keys);
    const base = chartBaseOptions();
    const portfolio = document.getElementById('portfolioChart');
    if (portfolio) charts.push(new Chart(portfolio,{type:'line',data:{labels,datasets:[{label:'Disbursements',data:disbursed,borderColor:'#159b8e',backgroundColor:'rgba(21,155,142,.10)',fill:true,tension:.38,borderWidth:2,pointRadius:3,pointBackgroundColor:'#159b8e'},{label:'Repayments',data:paid,borderColor:'#7ca9ee',backgroundColor:'rgba(124,169,238,.06)',fill:true,tension:.38,borderWidth:2,pointRadius:3,pointBackgroundColor:'#7ca9ee'}]},options:{...base,interaction:{intersect:false,mode:'index'}}}));
    const statusKeys = ['Active','Pending','Under Review','Approved','Completed','Rejected']; const statusCounts = statusKeys.map((status)=>d.loans.filter((l)=>l.status===status).length); const statusColors = ['#159b8e','#f4b34e','#77a9e9','#8c7bd4','#7bb7a5','#e58c8c'];
    const mix = document.getElementById('loanMixChart');
    if (mix) charts.push(new Chart(mix,{type:'doughnut',data:{labels:statusKeys,datasets:[{data:statusCounts,backgroundColor:statusColors,borderWidth:3,borderColor:'#fff',hoverOffset:4}]},options:{responsive:true,maintainAspectRatio:false,cutout:'73%',plugins:{legend:{display:false},tooltip:{backgroundColor:'#173447',padding:9}}}}));
    const legend = document.getElementById('loanMixLegend');
    if (legend) legend.innerHTML = statusKeys.map((s,i)=>`<div><div class="donut-legend-row"><span><i class="legend-dot" style="background:${statusColors[i]}"></i>${s}</span><strong>${statusCounts[i]}</strong></div><div class="mini-bar"><span style="width:${d.loans.length ? statusCounts[i]/d.loans.length*100 : 0}%;background:${statusColors[i]}"></span></div></div>`).join('');
    const perf = document.getElementById('paymentPerformanceChart');
    if (perf) {
      const due = keys.map((key)=>d.schedules.filter((r)=>r.dueDate.slice(0,7)===key).reduce((s,r)=>s+r.totalDue,0));
      const got = keys.map((key)=>d.payments.filter((r)=>r.date.slice(0,7)===key).reduce((s,r)=>s+r.amount,0));
      charts.push(new Chart(perf,{type:'bar',data:{labels,datasets:[{label:'Scheduled',data:due,backgroundColor:'#dce8ef',borderRadius:5},{label:'Collected',data:got,backgroundColor:'#159b8e',borderRadius:5}]},options:{...base,barPercentage:.56,categoryPercentage:.7}}));
    }
  }
  function initReportCharts() {
    destroyCharts(); if (!window.Chart) return;
    const d = MF.getData(); const keys=monthKeys(6); const labels=keys.map((key)=>new Date(`${key}-01T12:00:00`).toLocaleDateString('en-US',{month:'short'})); const base=chartBaseOptions();
    const movement=document.getElementById('reportMovementChart'); if(movement) charts.push(new Chart(movement,{type:'bar',data:{labels,datasets:[{label:'Disbursed',data:sumByMonth(d.disbursements,'date','amount',keys),backgroundColor:'#159b8e',borderRadius:5},{label:'Collected',data:sumByMonth(d.payments,'date','amount',keys),backgroundColor:'#9bb8e7',borderRadius:5}]},options:{...base,barPercentage:.58,categoryPercentage:.7}}));
    const status=document.getElementById('reportStatusChart'); if(status){const statusKeys=['Active','Pending','Under Review','Approved','Completed','Rejected'];charts.push(new Chart(status,{type:'doughnut',data:{labels:statusKeys,datasets:[{data:statusKeys.map(s=>d.loans.filter(l=>l.status===s).length),backgroundColor:['#159b8e','#f4b34e','#77a9e9','#8c7bd4','#7bb7a5','#e58c8c'],borderWidth:3,borderColor:'#fff'}]},options:{responsive:true,maintainAspectRatio:false,cutout:'66%',plugins:{legend:{position:'bottom',labels:{boxWidth:8,boxHeight:8,padding:12,font:{size:9,family:'DM Sans'},color:'#788994'}},tooltip:{backgroundColor:'#173447'}}}}));}
  }

  function reportRecords() {
    const d = MF.getData(); const start=document.getElementById('reportStart')?.value || ''; const end=document.getElementById('reportEnd')?.value || ''; const type=document.getElementById('reportType')?.value || 'all'; const status=document.getElementById('reportStatus')?.value || '';
    const dateOk=(date)=> (!start || date>=start) && (!end || date<=end);
    if(type==='customers') return d.customers.filter((x)=>dateOk(x.registered)).map((x)=>({Customer_ID:x.id,Name:x.name,Gender:x.gender,Phone:x.phone,Occupation:x.occupation,Status:x.status,Registered:x.registered}));
    if(type==='disbursements') return d.disbursements.filter((x)=>dateOk(x.date)).map((x)=>({Disbursement_ID:x.id,Loan_ID:x.loanId,Customer:MF.customer(x.customerId)?.name,Amount:x.amount,Date:x.date,Method:x.method,Reference:x.reference,Status:x.status}));
    if(type==='payments') return d.payments.filter((x)=>dateOk(x.date)).map((x)=>({Receipt:x.receiptNo,Loan_ID:x.loanId,Customer:MF.customer(x.customerId)?.name,Amount:x.amount,Date:x.date,Method:x.method,Reference:x.reference}));
    if(type==='overdue') return d.schedules.filter((x)=>x.remaining>0&&x.dueDate<MF.todayISO()&&dateOk(x.dueDate)).map((x)=>({Loan_ID:x.loanId,Customer:MF.customer(x.customerId)?.name,Installment:x.installment,Due_Date:x.dueDate,Amount_Due:x.remaining,Status:x.status}));
    if(type==='outstanding') return d.loans.filter((x)=>Number(x.outstanding||0)>0 && (!status||x.status===status)).map((x)=>({Loan_ID:x.id,Customer:MF.customer(x.customerId)?.name,Principal:x.amount,Outstanding:x.outstanding,Status:x.status}));
    return d.loans.filter((x)=>dateOk(x.applicationDate)&&(!status||x.status===status)).map((x)=>({Loan_ID:x.id,Customer:MF.customer(x.customerId)?.name,Principal:x.amount,Rate_Percent:x.rate,Term_Months:x.term,Frequency:x.frequency,Application_Date:x.applicationDate,Status:x.status,Outstanding:x.outstanding||0}));
  }
  function renderReportPreview() {
    const records=reportRecords(); const wrap=document.getElementById('reportTableWrap'); if(!wrap) return;
    const keys=records.length?Object.keys(records[0]):[];
    wrap.innerHTML=records.length?`<table class="table"><thead><tr>${keys.map(k=>`<th>${esc(k.replace(/_/g,' '))}</th>`).join('')}</tr></thead><tbody>${records.slice(0,100).map(r=>`<tr>${keys.map(k=>`<td>${esc(typeof r[k]==='number'&&['Amount','Principal','Outstanding','Amount_Due'].includes(k)?MF.money(r[k]):r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`:`<div class="table-empty"><i class="bi bi-inbox"></i>No report rows match the selected filters.</div>`;
    document.getElementById('reportRowCount').textContent=`${records.length} records`;
    document.getElementById('reportDataCaption').textContent=`${document.getElementById('reportType').selectedOptions[0].text} · ${document.getElementById('reportStart').value || 'Any start'} to ${document.getElementById('reportEnd').value || 'Any end'}`;
    reportState={type:document.getElementById('reportType').value,start:document.getElementById('reportStart').value,end:document.getElementById('reportEnd').value,status:document.getElementById('reportStatus').value};
  }
  function csvExport(records, filename) {
    if (!records.length) { showToast('Nothing to export','There are no records for the current report filters.','warning'); return; }
    const headers=Object.keys(records[0]); const csv=[headers.join(','),...records.map((row)=>headers.map((h)=>`"${String(row[h] ?? '').replace(/"/g,'""')}"`).join(','))].join('\r\n');
    const blob=new Blob([`\ufeff${csv}`],{type:'text/csv;charset=utf-8;'}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);showToast('Export ready',`${records.length} records exported as CSV.`);
  }
  function printReceipt(id, pdf = false) {
    const p=MF.getData().payments.find((x)=>x.id===id); if(!p) return;
    const c=MF.customer(p.customerId)||{}; const l=MF.loan(p.loanId)||{}; const settings=MF.getData().settings;
    const html=`<!doctype html><html><head><title>${esc(p.receiptNo)}</title><style>body{font-family:Arial,sans-serif;color:#233847;padding:38px;max-width:760px;margin:auto}.head{display:flex;justify-content:space-between;border-bottom:1px dashed #aab9c1;padding-bottom:22px}.brand{font-size:21px;font-weight:bold;color:#126f70}.muted{color:#778792;font-size:12px;line-height:1.6}.tag{color:#138d78;font-size:11px;font-weight:bold}.amount{background:#f1f8f6;padding:22px;border-radius:10px;margin:24px 0;color:#137d73}.amount strong{font-size:32px;display:block;margin-top:5px}.grid{display:flex;justify-content:space-between;margin:22px 0}.grid strong{font-size:14px}.line{display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid #edf1f3;font-size:12px}.sig{display:flex;justify-content:space-between;gap:60px;margin-top:70px}.sig div{width:45%;border-top:1px solid #83949e;padding-top:8px;color:#778792;font-size:11px}.foot{text-align:center;color:#96a3ab;font-size:10px;margin-top:35px}@media print{body{padding:10px}}</style></head><body><div class="head"><div><div class="brand">◈ ${esc(settings.institutionName)}</div><div class="muted">${esc(settings.branchName)}<br>Customer repayment acknowledgement</div></div><div style="text-align:right"><span class="tag">PAYMENT RECEIVED</span><h2>RECEIPT</h2><div class="muted">${esc(p.receiptNo)}</div></div></div><div class="grid"><div><div class="muted">RECEIVED FROM</div><strong>${esc(c.name||'Customer')}</strong><div class="muted">Customer ID: ${esc(c.id||'')}</div></div><div style="text-align:right"><div class="muted">PAYMENT DATE</div><strong>${MF.date(p.date)}</strong><div class="muted">Loan ID: ${esc(p.loanId)}</div></div></div><div class="amount"><span class="muted">AMOUNT RECEIVED</span><strong>${MF.money(p.amount)}</strong><span class="muted">${Number(p.amount).toLocaleString('en-US',{maximumFractionDigits:2})} ${esc(settings.currency)} only</span></div><div class="line"><span class="muted">Payment method</span><strong>${esc(p.method)}</strong></div><div class="line"><span class="muted">Transaction reference</span><strong>${esc(p.reference||'—')}</strong></div><div class="line"><span class="muted">Loan principal</span><strong>${MF.money(l.amount||0)}</strong></div><div class="line"><span class="muted">Remaining balance</span><strong>${MF.money(l.outstanding||0)}</strong></div><div class="line"><span class="muted">Received by</span><strong>${esc(p.receivedBy||'Authorized cashier')}</strong></div><div class="sig"><div>Customer signature</div><div>Authorized signature</div></div><div class="foot">Thank you for choosing ${esc(settings.institutionName)}.<br>Generated from a fictional frontend demonstration.</div><script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`;
    const win=window.open('','_blank','width=850,height=900');
    if(!win){showToast('Pop-up blocked','Allow pop-ups to print or save the receipt as PDF.','warning');return;}
    win.document.open();win.document.write(html);win.document.close();
    if(pdf) showToast('Save as PDF','In the print dialog, choose “Save as PDF” as the destination.');
  }

  document.addEventListener('click',(event)=>{
    const btn=event.target.closest('[data-action]'); if(!btn) return;
    const action=btn.dataset.action; const id=btn.dataset.id;
    switch(action){
      case 'logout': event.preventDefault(); confirmModal('Sign out','You will be returned to the sign-in page. Your account session will be revoked.','confirm-logout',''); break;
      case 'confirm-logout': MF.clearSession(); location.href='login.html'; break;
      case 'navigate': location.hash=`#${btn.dataset.page}`; break;
      case 'add-customer': customerForm(); break;
      case 'edit-customer': customerForm(id); break;
      case 'view-customer': location.hash=`#customer-details/${id}`; break;
      case 'delete-customer': confirmModal('Archive customer','This will mark the customer as inactive. Their loan and payment history will remain available for audit.','confirm-archive-customer',id,true); break;
      case 'confirm-archive-customer': runAction(() => archiveCustomer(id)); break;
      case 'new-application': applicationForm(btn.dataset.customer||''); break;
      case 'loan-calculator': loanCalculatorModal(); break;
      case 'calculator-to-application': { const f=document.getElementById('calculatorForm'); if(f){const v=new FormData(f); closeModal(); modalEl.addEventListener('hidden.bs.modal',()=>{applicationForm();const app=document.getElementById('entityForm');if(app){app.elements.amount.value=v.get('principal');app.elements.rate.value=v.get('rate');app.elements.term.value=v.get('term');app.elements.frequency.value=v.get('frequency');updateApplicationEstimate();}},{once:true});} break; }
      case 'view-loan': location.hash=`#loan-details/${id}`; break;
      case 'edit-loan': loanEditForm(id); break;
      case 'review-application': reviewForm(id); break;
      case 'approve-application': runAction(() => approveApplication(id)); break;
      case 'reject-application': runAction(() => rejectApplication(id)); break;
      case 'open-disbursement': disbursementForm(); break;
      case 'disburse-loan': disbursementForm(id); break;
      case 'record-payment': paymentForm(); break;
      case 'view-receipt': location.hash=`#receipt/${id}`; break;
      case 'print-receipt': printReceipt(id,false); break;
      case 'download-receipt': printReceipt(id,true); break;
      case 'add-followup': followUpForm(id); break;
      case 'add-user': userForm(); break;
      case 'edit-user': userForm(id); break;
      case 'add-branch': branchForm(); break;
      case 'edit-branch': branchForm(id); break;
      case 'toggle-user': runAction(() => toggleUser(id)); break;
      case 'reset-user-password': resetUserPasswordForm(id); break;
      case 'reset-demo': showToast('Reset unavailable', 'Server data cannot be reset from the frontend. Contact an administrator.', 'warning'); break;
      case 'confirm-reset-demo': showToast('Reset unavailable', 'Server data cannot be reset from the frontend. Contact an administrator.', 'warning'); break;
      case 'export-backup': {const blob=new Blob([JSON.stringify(MF.getData(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='mekong-data-export.json';a.click();URL.revokeObjectURL(url);showToast('Data exported','The currently loaded server data was exported as JSON.');break;}
      case 'import-backup': showToast('Import unavailable', 'Importing browser backups into the server is not supported.', 'warning'); break;
      case 'export-report': csvExport(reportRecords(),`mekong-${reportState.type}-report.csv`); break;
      case 'print-report': window.print(); break;
      case 'reset-report': {document.getElementById('reportStart').value='';document.getElementById('reportEnd').value=MF.todayISO();document.getElementById('reportType').value='all';document.getElementById('reportStatus').value='';renderReportPreview();break;}
    }
  });

  document.addEventListener('submit',(event)=>{
    const form=event.target;
    if(form.id==='entityForm'){event.preventDefault();if(!form.reportValidity())return;runFormAction(form, () => handleFormSubmit(form));}
    if(form.id==='settingsForm'){event.preventDefault();if(!form.reportValidity())return;runFormAction(form, () => handleFormSubmit(form));}
    if(form.id==='reportFilters'){event.preventDefault();renderReportPreview();}
  });
  document.addEventListener('input',(event)=>{
    if(event.target.matches('.table-search')) {
      document.getElementById('globalSearch').value = event.target.value;
      applyFilters();
    }
    if(event.target.closest('#entityForm[data-form="application"]')) updateApplicationEstimate();
    if(event.target.closest('#calculatorForm')) updateLoanCalculator();
    if(event.target.closest('#entityForm[data-form="payment"]')) {
      if(event.target.name==='amount') event.target.form.dataset.amountTouched='1';
      updatePaymentPreview();
    }
  });
  document.addEventListener('change',(event)=>{
    if(event.target.closest('#entityForm[data-form="application"]')) updateApplicationEstimate();
    if(event.target.closest('#calculatorForm')) updateLoanCalculator();
    if(event.target.matches('#customerGenderFilter,#customerStatusFilter,#loanStatusFilter,#applicationStatusFilter,#userRoleFilter,#userBranchFilter,#userStatusFilter,#scheduleFilter,#paymentDateFilter,#overdueDaysFilter')) applyFilters();
    if(event.target.matches('#overdueSort')) {
      const tbody=content.querySelector('tbody'); if(tbody){const rows=[...tbody.querySelectorAll('tr[data-days]')];rows.sort((a,b)=>event.target.value==='newest'?Number(a.dataset.days)-Number(b.dataset.days):event.target.value==='highest'?Number(b.querySelector('td:nth-child(5)')?.textContent.replace(/[^\d.]/g,'')||0)-Number(a.querySelector('td:nth-child(5)')?.textContent.replace(/[^\d.]/g,'')||0):Number(b.dataset.days)-Number(a.dataset.days));rows.forEach(r=>tbody.appendChild(r));}
    }
    if(event.target.matches('#entityForm[data-form="disbursement"] select[name="loanId"]')) updateDisbursementPreview();
    if(event.target.matches('#entityForm[data-form="payment"] select[name="loanId"]')) updatePaymentPreview();
  });
  document.addEventListener('click',(event)=>{
    const link=event.target.closest('a[href^="#"]');if(link&&link.closest('.side-nav'))closeMobileSidebar();
  });
  document.addEventListener('click',(event)=>{
    const header = event.target.closest('th[data-sort-index]');
    if (header) {
      const table = header.closest('table');
      const state = tableStates.get(table);
      if (!state) return;
      const index = Number(header.dataset.sortIndex);
      state.sortDirection = state.sortIndex === index ? -state.sortDirection : 1;
      state.sortIndex = index;
      table.querySelectorAll('th[data-sort-index]').forEach((item) => {
        item.setAttribute('aria-sort', item === header ? (state.sortDirection === 1 ? 'ascending' : 'descending') : 'none');
      });
      const body = table.tBodies[0];
      [...body.rows].sort((a, b) => {
        const left = a.cells[index]?.textContent.trim() || '';
        const right = b.cells[index]?.textContent.trim() || '';
        const leftDate = Date.parse(left);
        const rightDate = Date.parse(right);
        const bothDates = /[a-z]/i.test(left) && /[a-z]/i.test(right) && Number.isFinite(leftDate) && Number.isFinite(rightDate);
        const leftNumber = Number(left.replace(/[^\d.-]/g, ''));
        const rightNumber = Number(right.replace(/[^\d.-]/g, ''));
        const bothNumeric = left && right && Number.isFinite(leftNumber) && Number.isFinite(rightNumber);
        const comparison = bothDates
          ? leftDate - rightDate
          : bothNumeric
          ? leftNumber - rightNumber
          : left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
        return comparison * state.sortDirection;
      }).forEach((row) => body.appendChild(row));
      state.page = 0;
      renderTablePage(table);
      return;
    }
    const pageButton = event.target.closest('[data-table-page]');
    if (pageButton) {
      const table = pageButton.closest('.table-pagination')?.previousElementSibling?.querySelector('table');
      const state = table && tableStates.get(table);
      if (!state) return;
      const matchingCount = [...table.tBodies[0].rows].filter((row) => row.dataset.filteredOut !== 'true' && !row.querySelector('.table-empty')).length;
      state.page = Math.max(0, Math.min(Math.ceil(matchingCount / state.pageSize) - 1, state.page + Number(pageButton.dataset.tablePage)));
      renderTablePage(table);
    }
  });
  document.addEventListener('keydown',(event)=>{
    const header = event.target.closest?.('th[data-sort-index]');
    if (header && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      header.click();
    }
  });
  function closeMobileSidebar(){document.getElementById('sidebar').classList.remove('mobile-open');document.getElementById('sidebarBackdrop').classList.remove('show');document.getElementById('mobileMenuToggle').setAttribute('aria-expanded','false');}
  document.getElementById('sidebarCollapse').addEventListener('click',()=>document.getElementById('appRoot').classList.toggle('sidebar-collapsed'));
  document.getElementById('mobileMenuToggle').addEventListener('click',()=>{document.getElementById('sidebar').classList.add('mobile-open');document.getElementById('sidebarBackdrop').classList.add('show');document.getElementById('mobileMenuToggle').setAttribute('aria-expanded','true');});
  document.getElementById('sidebarBackdrop').addEventListener('click',closeMobileSidebar);
  document.getElementById('globalSearch').addEventListener('input',(event)=>{const input=content.querySelector('.table-search');if(input)input.value=event.target.value;applyFilters();});
  document.addEventListener('keydown',(event)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();document.getElementById('globalSearch').focus();}if(event.key==='Escape')closeMobileSidebar();});
  window.addEventListener('hashchange',()=>{closeMobileSidebar();render();});
  window.addEventListener('mf:data-updated',()=>{syncShell(MF.getSession()||{});renderNotifications();});
  window.MFAPI.initialize().then((session) => {
    MF.setSession(session, true);
    appReady = true;
    render();
    if (MF.getData().truncated) {
      showToast('Large dataset', 'The frontend cache is capped. Use paginated API endpoints for the complete dataset.', 'warning');
    }
  }).catch((error) => {
    MF.clearSession();
    content.setAttribute('aria-busy', 'false');
    if (error.status === 401) {
      location.replace('login.html');
      return;
    }
    content.innerHTML = `<div class="alert-soft" role="alert"><i class="bi bi-exclamation-circle"></i><div><strong>Unable to load the application data.</strong><br>${esc(error.message)} Start the API and MongoDB, then reload this page.</div></div>`;
  });
})();
