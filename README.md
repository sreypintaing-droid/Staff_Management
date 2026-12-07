# Mekong Microfinance Management System

A responsive microfinance management application built with HTML5, CSS3, vanilla JavaScript, Bootstrap 5, Bootstrap Icons, Chart.js, and a Node.js/Express/MongoDB API. It demonstrates the customer-to-loan-to-payment workflow with server-side authentication and role checks.

> **Prototype:** Seed identities and transactions are fictional. Do not use this prototype with real customer data until it has passed security, privacy, lending-policy, and production-readiness reviews.

## Run locally

The backend requires Node.js 20+ and MongoDB running as a replica set (transactions are used for disbursements and payments). Follow [microfinance-backend/README.md](./microfinance-backend/README.md) to configure `.env`, seed development data, upgrade existing ownership fields, and start the API.

Serve the frontend over HTTP (not by opening the HTML file directly). VS Code Live Server on `http://localhost:5501` is supported. The frontend calls `http://localhost:3000/api` during local development.

For AWS EC2 deployment, use [aws/README.md](./aws/README.md). The deployment files serve the frontend and API on one HTTPS origin and connect to MongoDB Atlas.

## Demo accounts

Run the backend seed command in a development or staging environment to create these accounts. They use the development-only password `DemoPassword@123`.

| Role | Email | Main permissions |
|---|---|---|
| Admin | `admin@microfinance.test` | Full application access, including user management |
| Loan Officer | `loan@microfinance.test` | Customers, loan applications, loan records and credit / repayment views |
| Finance Staff | `finance@microfinance.test` | Approved-loan disbursements, repayment schedules, payments, receipts and reports |
| Branch Manager | `manager@microfinance.test` | Application review and approval, customer / loan visibility and branch reports |
| Loan Officer (Siem Reap) | `loan.sr@microfinance.test` | Own records in the second demo branch |
| Finance Staff (Siem Reap) | `finance.sr@microfinance.test` | Finance records in the second demo branch |
| Branch Manager (Siem Reap) | `manager.sr@microfinance.test` | Review and reports in the second demo branch |

The login screen also provides one-click demo account selectors.
All demo accounts use `DemoPassword@123` in development. Loan officers see only records they created or are assigned; branch users are restricted to their active branch. Admins can add and manage branches from User management.

Password recovery is available when AWS SES is configured for the backend. The login page sends a one-time reset email; configure the verified SES sender, region, AWS credentials/instance role, and public reset URL as described in [microfinance-backend/README.md](./microfinance-backend/README.md).

## Recommended end-to-end demonstration

1. Sign in as **Loan Officer**. Open Customers and create a fictional customer profile.
2. Open Loan Management and use **Calculator** to estimate a loan. Choose **Use in application**, or select **New application** directly.
3. Submit the application. It will enter the Pending queue.
4. Sign out and sign in as **Branch Manager**. Open Loan Applications, review the request, and approve it.
5. Sign out and sign in as **Finance Staff**. Open Disbursements, select the approved loan, and record a disbursement. The loan becomes Active and a repayment schedule is generated.
6. Open Payments and record a repayment. The payment is applied against the oldest unpaid schedule items, the loan balance is recalculated, and a receipt is generated.
7. Open the receipt and choose **Print receipt** or **Download PDF**. The PDF option opens the browser print dialog; choose **Save as PDF** as the destination.
8. Review Repayment Schedule, Overdue Loans and Reports to see the shared server data updates.

Existing seeded sample records are available after running the development seed command. Admins can update the institution name, reporting currency and notification preference in Workspace Settings. Data reset and backup restore are not exposed by the API.

## Interest calculation used in the demo

The frontend estimate and API use the documented financial calculation policy. See [microfinance-backend/README.md](./microfinance-backend/README.md#financial-calculation-policy) for the exact Flat and Reducing Balance calculations, rounding, date, and payment-allocation rules.

The backend uses integer cents and has explicit Flat and Reducing Balance policies. See its financial-calculation documentation for schedule frequency, date handling, and rounding details. These assumptions require lender approval before production use.

## Project structure

```text
microfinance-management-system/
├── index.html                   # Main application shell and hash router host
├── login.html                   # Demo sign-in page
├── pages/                       # Direct-entry aliases for each application section
│   ├── dashboard.html
│   ├── customers.html
│   ├── customer-details.html
│   ├── loans.html
│   ├── loan-details.html
│   ├── applications.html
│   ├── disbursements.html
│   ├── repayment-schedule.html
│   ├── payments.html
│   ├── receipt.html
│   ├── overdue.html
│   ├── reports.html
│   ├── users.html
│   └── settings.html
├── assets/
│   ├── css/
│   │   ├── style.css            # Shared tokens, controls, layout and login styles
│   │   ├── dashboard.css        # Dashboard, report and receipt components
│   │   └── responsive.css       # Tablet and mobile breakpoints
│   ├── js/
│   │   ├── mock-data.js         # Fictional seed records
│   │   ├── core.js              # Session, role checks and finance helpers
│   │   ├── api.js               # API authentication, requests and bootstrap mapping
│   │   ├── views.js             # Page rendering functions
│   │   ├── app.js               # Navigation, API workflows, charts and exports
│   │   └── auth.js              # Login form and API authentication
│   └── images/
├── microfinance-backend/        # Express API, MongoDB models, tests and API docs
├── compose.aws.yaml             # AWS EC2 frontend/API reverse-proxy deployment
├── Caddyfile                    # HTTPS and same-origin API routing
├── tests/
│   └── smoke-test.js
├── .env.aws.example             # Deployment configuration template (no secrets)
├── deploy/
│   └── aws/README.md            # AWS deployment instructions
└── README.md
```

## Interactive features

- Role-aware navigation and action visibility for Admin, Loan Officer, Finance Staff and Branch Manager.
- Customer create, edit, view, search, filter and archive flows.
- Loan calculator, application capture, review, approval and rejection with required reason.
- Approved-loan disbursement with transaction reference and schedule generation.
- Repayment schedule status updates for Paid, Pending, Partial and Overdue installments.
- Payment recording with validation against the outstanding balance, oldest-installment allocation, history and printable receipt.
- Overdue tracking with follow-up notes.
- Financial report filters and CSV export (Excel-compatible).
- User account and role management, plus read-only server-managed settings and loaded-data export.
- Chart.js dashboard visualizations and responsive sidebar / tables.

## Smoke tests

The project includes a dependency-free Node.js smoke test for page rendering, role visibility, the flat-rate calculator and repayment balance updates. Run it from the project folder:

```bash
node tests/smoke-test.js
```

## Technical notes and limitations

- The project uses **no frontend framework** and no TypeScript, Sass or SCSS.
- Bootstrap 5 and Bootstrap Icons are loaded from jsDelivr; Chart.js is loaded from jsDelivr; the Inter-like presentation uses DM Sans and Manrope from Google Fonts. An internet connection is required for these CDN-hosted assets unless you download and self-host the dependencies.
- MongoDB is the source of truth for backend-connected workflows; the browser is not used to persist financial records.
- Never use development seed credentials in production. Frontend role checks are for interface behavior only; authorization is enforced by the backend.
- Production deployment requires a secure admin-provisioning process, protected secrets, database backups, monitoring, and an independent security/privacy review.
