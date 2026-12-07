const id = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };
const secure = [{ bearerAuth: [] }, { cookieAuth: [] }];
const ok = { description: 'Successful response' };
const paths = {
  '/api/auth/login': { post: { summary: 'Authenticate by email or username', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['password'], properties: { identifier: { type: 'string' }, email: { type: 'string', format: 'email' }, username: { type: 'string' }, password: { type: 'string' } } } } } }, responses: { '200': ok, '401': { description: 'Invalid credentials' } } } },
  '/api/auth/forgot-password': { post: { summary: 'Email a one-time password reset link when the account is active', responses: { '200': { description: 'Generic response to prevent account enumeration' }, '422': { description: 'Invalid email address' }, '429': { description: 'Too many recovery requests' }, '503': { description: 'Email service is unavailable' } } } },
  '/api/auth/reset-password': { post: { summary: 'Set a new password with a one-time reset token', responses: { '200': ok, '400': { description: 'Reset token is invalid, expired, or used' }, '422': { description: 'Invalid token or password' }, '429': { description: 'Too many password reset attempts' } } } },
  '/api/auth/logout': { post: { security: secure, summary: 'Revoke the current account tokens', responses: { '200': ok } } },
  '/api/auth/me': { get: { security: secure, summary: 'Get current user', responses: { '200': ok } } },
  '/api/auth/change-password': { post: { security: secure, summary: 'Change current password', responses: { '200': ok, '422': { description: 'Invalid password' } } } },
  '/api/customers': {
    get: { security: secure, summary: 'Search and paginate customers', parameters: [{ name: 'page', in: 'query', schema: { type: 'integer' } }, { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 100 } }, { name: 'search', in: 'query', schema: { type: 'string' } }, { name: 'status', in: 'query', schema: { type: 'string' } }], responses: { '200': ok } },
    post: { security: secure, summary: 'Create a customer', responses: { '201': ok, '422': { description: 'Validation failed' } } }
  },
  '/api/customers/{id}': {
    parameters: [id],
    get: { security: secure, summary: 'Get a customer', responses: { '200': ok, '404': { description: 'Not found' } } },
    put: { security: secure, summary: 'Update a customer', responses: { '200': ok } }
  },
  '/api/customers/{id}/status': { patch: { security: secure, summary: 'Archive or reactivate customer', parameters: [id], responses: { '200': ok } } },
  '/api/customers/{id}/loans': { get: { security: secure, summary: 'List customer loans', parameters: [id], responses: { '200': ok } } },
  '/api/customers/{id}/payments': { get: { security: secure, summary: 'List customer payments', parameters: [id], responses: { '200': ok } } },
  '/api/customers/{id}/credit-history': { get: { security: secure, summary: 'Get customer credit history', parameters: [id], responses: { '200': ok } } },
  '/api/loans': {
    get: { security: secure, summary: 'Search and paginate loans', responses: { '200': ok } },
    post: { security: secure, summary: 'Create a loan application', responses: { '201': ok } }
  },
  '/api/loans/calculate': { post: { security: secure, summary: 'Calculate flat or reducing-balance repayment schedule', responses: { '200': ok, '422': { description: 'Invalid loan terms' } } } },
  '/api/loans/{id}': { parameters: [id], get: { security: secure, summary: 'Get a loan', responses: { '200': ok } }, put: { security: secure, summary: 'Update an eligible application', responses: { '200': ok } } },
  '/api/loans/{id}/status': { patch: { security: secure, summary: 'Review, approve, or reject an application', parameters: [id], responses: { '200': ok, '403': { description: 'Forbidden' } } } },
  '/api/loans/{id}/schedule': { get: { security: secure, summary: 'Get loan repayment schedule', parameters: [id], responses: { '200': ok } } },
  '/api/disbursements': { get: { security: secure, summary: 'List disbursements', responses: { '200': ok } }, post: { security: secure, summary: 'Disburse an approved loan and create its schedule', responses: { '201': ok, '409': { description: 'Loan is not approved or already disbursed' } } } },
  '/api/disbursements/{id}': { get: { security: secure, summary: 'Get a disbursement', parameters: [id], responses: { '200': ok } } },
  '/api/disbursements/loan/{loanId}': { get: { security: secure, summary: 'Get disbursement by loan', parameters: [{ ...id, name: 'loanId' }], responses: { '200': ok } } },
  '/api/repayments': { get: { security: secure, summary: 'List schedules with filters', responses: { '200': ok } } },
  '/api/repayments/{id}': { get: { security: secure, summary: 'Get a repayment schedule', parameters: [id], responses: { '200': ok } } },
  '/api/repayments/overdue': { get: { security: secure, summary: 'List overdue installments', responses: { '200': ok } } },
  '/api/repayments/upcoming': { get: { security: secure, summary: 'List upcoming installments', responses: { '200': ok } } },
  '/api/payments': { get: { security: secure, summary: 'List payments', responses: { '200': ok } }, post: { security: secure, summary: 'Record payment transactionally and issue receipt', responses: { '201': ok, '422': { description: 'Overpayment or invalid payment' } } } },
  '/api/payments/{id}': { get: { security: secure, summary: 'Get a payment', parameters: [id], responses: { '200': ok } } },
  '/api/payments/loan/{loanId}': { get: { security: secure, summary: 'List payments for a loan', parameters: [{ ...id, name: 'loanId' }], responses: { '200': ok } } },
  '/api/receipts/{receiptNumber}': { get: { security: secure, summary: 'Get printable receipt data', parameters: [{ ...id, name: 'receiptNumber' }], responses: { '200': ok } } },
  '/api/receipts/{receiptNumber}/pdf': { get: { security: secure, summary: 'Download PDF receipt', parameters: [{ ...id, name: 'receiptNumber' }], responses: { '200': { description: 'PDF document', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } } } } },
  '/api/overdue': { get: { security: secure, summary: 'List overdue installments with customer details', responses: { '200': ok } } },
  '/api/overdue/{loanId}': { get: { security: secure, summary: 'Get overdue details by loan', parameters: [{ ...id, name: 'loanId' }], responses: { '200': ok } } },
  '/api/overdue/summary': { get: { security: secure, summary: 'Get overdue portfolio summary', responses: { '200': ok } } },
  '/api/overdue/{loanId}/follow-ups': { post: { security: secure, summary: 'Record a collection follow-up note', parameters: [{ ...id, name: 'loanId' }], responses: { '201': ok } } },
  '/api/bootstrap': { get: { security: secure, summary: 'Load role-scoped data for the existing frontend', responses: { '200': ok } } },
  '/api/dashboard/summary': { get: { security: secure, summary: 'Get dashboard totals', responses: { '200': ok } } },
  '/api/dashboard/loan-statistics': { get: { security: secure, summary: 'Get loan status statistics', responses: { '200': ok } } },
  '/api/dashboard/payment-statistics': { get: { security: secure, summary: 'Get payment method statistics', responses: { '200': ok } } },
  '/api/dashboard/monthly-statistics': { get: { security: secure, summary: 'Get monthly disbursement and collection statistics', responses: { '200': ok } } },
  '/api/dashboard/recent-activities': { get: { security: secure, summary: 'Get recent branch activity', responses: { '200': ok } } },
  '/api/reports/customers': { get: { security: secure, summary: 'Customer report; append format=csv for CSV export', responses: { '200': ok } } },
  '/api/reports/loans': { get: { security: secure, summary: 'Loan report', responses: { '200': ok } } },
  '/api/reports/disbursements': { get: { security: secure, summary: 'Disbursement report', responses: { '200': ok } } },
  '/api/reports/payments': { get: { security: secure, summary: 'Payment report', responses: { '200': ok } } },
  '/api/reports/outstanding': { get: { security: secure, summary: 'Outstanding balances report', responses: { '200': ok } } },
  '/api/reports/overdue': { get: { security: secure, summary: 'Overdue installment report', responses: { '200': ok } } },
  '/api/users': { get: { security: secure, summary: 'Admin: list users', responses: { '200': ok } }, post: { security: secure, summary: 'Admin: create user', responses: { '201': ok } } },
  '/api/users/{id}': { get: { security: secure, summary: 'Admin: get user', parameters: [id], responses: { '200': ok } }, put: { security: secure, summary: 'Admin: update user', parameters: [id], responses: { '200': ok } } },
  '/api/users/{id}/status': { patch: { security: secure, summary: 'Admin: activate or deactivate user', parameters: [id], responses: { '200': ok } } },
  '/api/users/{id}/role': { patch: { security: secure, summary: 'Admin: assign role', parameters: [id], responses: { '200': ok } } },
  '/api/users/{id}/password': { patch: { security: secure, summary: 'Admin: reset user password', parameters: [id], responses: { '200': ok } } },
  '/api/users/activity-logs': { get: { security: secure, summary: 'Admin: search activity logs', responses: { '200': ok } } },
  '/api/branches': {
    get: { security: secure, summary: 'List branches for the administrator or assigned branch manager', responses: { '200': ok } },
    post: { security: secure, summary: 'Admin: create a branch', responses: { '201': ok, '403': { description: 'Forbidden' } } }
  },
  '/api/branches/{branchId}': {
    put: { security: secure, summary: 'Admin: update a branch', parameters: [{ ...id, name: 'branchId' }], responses: { '200': ok, '404': { description: 'Not found' } } }
  },
  '/api/settings': {
    get: { security: secure, summary: 'Read system settings', responses: { '200': ok } },
    patch: { security: secure, summary: 'Admin: update institution settings', responses: { '200': ok, '403': { description: 'Forbidden' } } }
  }
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Microfinance Management API',
    version: '1.0.0',
    description: 'Node.js, Express, MongoDB API for customer lending and repayments.'
  },
  servers: [{ url: 'http://localhost:3000' }],
  components: { securitySchemes: {
    bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    cookieAuth: { type: 'apiKey', in: 'cookie', name: 'mf_access_token' }
  } },
  paths
};
