# Microfinance Management API

Secure Node.js, Express and MongoDB REST backend for the existing Mekong Microfinance frontend. Staff are system users; customers are borrowers. All seed identities and transactions are fictional.

## Requirements

- Node.js 20+
- MongoDB 6+ configured as a replica set (transactions are required for disbursement and payment writes)
- A random JWT signing key of at least 32 characters
- An AWS SES verified sender and an AWS identity with `ses:SendEmail` permission to enable password recovery

MongoDB transactions are not available on a standalone `mongod`. For local development, start MongoDB with replica set mode, then initialize the set once:

```javascript
mongosh
rs.initiate()
```

Use the replica-set URI shown in `.env.example`.

## Install and run

```powershell
cd microfinance-backend
npm install
Copy-Item .env.example .env
```

Set a private random `JWT_SECRET`, the correct `MONGODB_URI`, and the frontend origin(s) in `.env`. Multiple allowed browser origins can be comma-separated in `CLIENT_URL`.
To enable password recovery, set `AWS_REGION`, `SES_FROM_EMAIL` (a verified SES identity), and `PASSWORD_RESET_URL` (the public login page URL). The AWS SDK uses its default credential chain; locally use an AWS profile or environment credentials, and in AWS attach a least-privilege instance role. Do not put AWS credentials in frontend files or commit them.

```powershell
npm run seed       # optional; development/test environments only
npm run migrate:ownership  # existing database upgrade; backfills branches/record ownership
npm run dev
```

The API listens on `http://localhost:3000`; health check: `GET /health`; Swagger UI: `http://localhost:3000/api-docs`.
The existing frontend can be served from the project root using VS Code Live Server (`http://localhost:5501`).

## Demo accounts

`npm run seed` is disabled when `NODE_ENV=production`. It creates these fictional users with the development-only password `DemoPassword@123`:

| Email | Role |
|---|---|
| `admin@microfinance.test` | `admin` |
| `loan@microfinance.test` | `loan_officer` |
| `finance@microfinance.test` | `finance_staff` |
| `manager@microfinance.test` | `branch_manager` |
| `loan.sr@microfinance.test` | `loan_officer` (Siem Reap branch) |
| `finance.sr@microfinance.test` | `finance_staff` (Siem Reap branch) |
| `manager.sr@microfinance.test` | `branch_manager` (Siem Reap branch) |

Set `DEMO_PASSWORD` to override the seed password locally. Never use these accounts or credentials in production. Passwords are hashed with bcrypt before storage.

## Authentication and access

- `POST /api/auth/login` accepts `identifier`, `email`, or `username` plus `password`.
- A JWT is returned in a `Secure`/`HttpOnly` cookie (secure flag enabled in production). Do not store it in browser localStorage. API clients may instead send an `Authorization: Bearer <token>` header.
- Browser Fetch calls must set `credentials: 'include'`.
- Cookie-authenticated writes require the matching `mf_csrf_token` cookie/header pair. Unsafe requests also reject untrusted browser `Origin`/`Referer` values.
- `POST /api/auth/logout` revokes issued tokens by incrementing the account token version. `GET /api/auth/me` returns the current account. `POST /api/auth/change-password` changes password and invalidates prior tokens.
- `POST /api/auth/forgot-password` sends a generic response and emails a one-time link only for an active account. Reset tokens are random, stored as SHA-256 hashes, expire after 30 minutes, and are consumed once; a successful reset invalidates existing sessions. Recovery requests and token submissions are rate-limited. If SES is not configured, requests fail with HTTP 503 rather than silently pretending to send email.
- Loan officers can access only customers they created/are assigned and records for loans assigned to them, including schedules, payments, receipts, reports and exports. Finance staff and branch managers are scoped to their assigned active branch. Admins have system-wide access.
- Non-admin users must have an active branch assignment. The API checks branch status during authentication; inactive branches block staff access.
- Before upgrading an existing database, create a backup, then run `npm run migrate:ownership`; assign any legacy non-admin users with no branch from Admin > User management.
- Every protected endpoint checks role on the server. An inactive account or revoked/expired JWT cannot access protected routes.
- Login attempts are limited by IP, failed attempts are audited, and successful login updates `lastLogin`.

Roles:

| Role | Main capabilities |
|---|---|
| `admin` | All modules, users, roles, activity logs, reports |
| `loan_officer` | Customer records, applications, loan information and schedules |
| `finance_staff` | Approved loan disbursements, repayment schedules, payments, receipts and finance reports |
| `branch_manager` | Application decisions, branch monitoring, dashboard and reports |

Admins can manage branches through `GET/POST /api/branches` and `PUT /api/branches/:branchId`. User creation and branch changes validate that non-admin users are assigned to an active branch.

## API reference

All endpoints use `/api`. Successful JSON responses have `{ "success": true, "message": "...", "data": ... }`; list responses also include pagination metadata. Errors use `{ "success": false, "message": "...", "errors": [...] }` where applicable. Pagination defaults to `page=1&limit=25` and caps `limit` at 100.

| Module | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Customers | `POST /customers`, `GET /customers`, `GET /customers/:id`, `PUT /customers/:id`, `PATCH /customers/:id/status`, `GET /customers/:id/loans`, `GET /customers/:id/payments`, `GET /customers/:id/credit-history` |
| Loans | `POST /loans`, `GET /loans`, `GET /loans/:id`, `PUT /loans/:id`, `PATCH /loans/:id/status`, `GET /loans/:id/schedule`, `POST /loans/calculate` |
| Disbursements | `POST /disbursements`, `GET /disbursements`, `GET /disbursements/:id`, `GET /disbursements/loan/:loanId` |
| Repayments | `GET /repayments`, `GET /repayments/:id`, `GET /repayments/overdue`, `GET /repayments/upcoming` |
| Payments and receipts | `POST /payments`, `GET /payments`, `GET /payments/:id`, `GET /payments/loan/:loanId`, `GET /receipts/:receiptNumber`, `GET /receipts/:receiptNumber/pdf` |
| Overdue | `GET /overdue`, `GET /overdue/:loanId`, `GET /overdue/summary`, `POST /overdue/:loanId/follow-ups` |
| Dashboard | `GET /dashboard/summary`, `/dashboard/loan-statistics`, `/dashboard/payment-statistics`, `/dashboard/monthly-statistics`, `/dashboard/recent-activities` |
| Reports | `GET /reports/customers`, `/reports/loans`, `/reports/disbursements`, `/reports/payments`, `/reports/outstanding`, `/reports/overdue` |
| Users | `POST /users`, `GET /users`, `GET /users/:id`, `PUT /users/:id`, `PATCH /users/:id/status`, `/users/:id/role`, `/users/:id/password`, `GET /users/activity-logs` |
| Branches | `GET /branches`, `POST /branches`, `PUT /branches/:branchId` |
| Settings | `GET /settings`, `PATCH /settings` (Admin only for updates) |

Reports accept `startDate`, `endDate`, resource-specific filters, `page`, and `limit`. Append `format=csv` for CSV downloads. CSV cells are escaped to reduce spreadsheet formula injection.

## Financial calculation policy

All persisted currency is integer cents; request amounts must have no more than two decimal places. Annual rates are percentages from 0% through 100%; monthly, weekly, and bi-weekly schedules use 12, 52, and 26 periods per year. The number of installments is the ceiling of term months × periods per year / 12.

- **Flat:** total interest = principal × annual rate × term months / 12. Interest and principal are divided into installments in cents, with rounding remainder assigned to the final installment.
- **Reducing balance:** fixed payment uses the periodic rate (annual nominal rate divided by periods per year); each period's interest is rounded half-up to cents and principal is the remaining payment amount. The final installment clears any remaining principal.
- Monthly dates retain the disbursement day when possible and clamp to each month's last day (e.g. Jan 31 → Feb 28). Weekly and bi-weekly dates advance by 7 and 14 calendar days.
- Payments apply to the oldest outstanding installments first and can be split across installments. Each payment stores an immutable allocation list. Overpayment is rejected.

These are explicit demonstration assumptions, not a regulated lender's accounting policy. Obtain institution approval for the interest convention and statutory rules before production use.

## Frontend integration

The existing frontend authenticates through the API and loads a role-scoped snapshot from `GET /api/bootstrap`. Customer, loan application, approval/rejection, disbursement, payment, follow-up, and user-management actions are sent to their API endpoints and refresh the snapshot after successful writes. The frontend displays server errors and does not fall back to writing these records to browser LocalStorage.

Admins can update institution name, reporting currency and in-app notification preference through `/api/settings`; branch name is derived from the signed-in user's branch. Import/reset operations are not exposed and do not change server data. Export downloads the currently loaded snapshot. The backend does not silently migrate browser-only records. Configure the allowed browser origin in `CLIENT_URL`, and never trust UI role checks in place of server authorization.

Set `window.MF_API_BASE` before loading `assets/js/api.js` to override the default `http://localhost:3000/api`.

Example:

```js
const response = await fetch('http://localhost:3000/api/auth/me', {
  credentials: 'include'
});
const result = await response.json();
if (!response.ok || !result.success) throw new Error(result.message);
```

## Tests

```powershell
npm test
```

The test suite includes database-independent access-scope, CSRF and SES email-service tests plus an in-memory MongoDB replica-set workflow suite. The workflow suite covers authentication, password recovery and session revocation, role protection, cross-officer and cross-branch access, ownership tampering, disbursement, schedules, payments, receipts, reports and dashboard access. It does not connect to a real database.

## Security notes

- Configure a production-only secret, TLS termination, a restrictive `CLIENT_URL`, database authentication, encrypted backups and monitoring.
- Helmet, CORS allowlisting, Origin validation, a double-submit CSRF token for cookie-authenticated writes, JSON body limits, login rate limiting, validation and centralized error handling are enabled.
- Activity logs omit passwords and tokens, and include actor, role, IP, timestamp and success/failure status. Logs are read-only through the API. Payment records are append-only; customer removal is implemented as status archival.
- Password recovery uses AWS SES. In the SES sandbox, recipients must also be verified; request production sending access before offering recovery to customers. The sender must be verified in the configured region. The email link must use the public HTTPS login URL in production.
- This project is a backend implementation prototype and has not been independently security-audited. Do not store real customer financial data until security, privacy, lending-policy, and deployment reviews are complete.
