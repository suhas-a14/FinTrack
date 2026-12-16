# SmartLedger

A MERN-stack credit (udhaar) and ledger management app for small shop owners. It replaces paper notebooks for tracking customers, credit given, repayments, sales and overdue dues.

## 1. Problem Statement

Small retailers often track credit sales in notebooks. This leads to forgotten dues, disputed balances, no view of risky customers, and no quick reports. SmartLedger gives a shop owner one place to:

- Record what each customer owes and when it is due
- Record repayments and see the updated outstanding balance
- Rate customers by trust level and enforce credit limits
- See what needs to be collected first
- Generate daily, weekly, monthly and custom date-range reports

## 2. Features

| Area                | Functionality                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication      | Register, login, logout, session restore via `/auth/me`, HttpOnly cookie auth                                                                  |
| Customers           | Create, update, delete (blocked while open credit exists), search, pagination                                                                  |
| Credit              | Credit issuance with a due date and a concurrency-safe credit-limit check, run in MongoDB transactions                                         |
| Payments            | Repayments against a specific credit, overpayment prevention, idempotent submission                                                            |
| Sales               | Cash and credit sales, sales analytics                                                                                                         |
| Trust levels        | Bronze / Silver / Gold tiers, per-customer credit limit, trust history                                                                         |
| Dashboard           | Outstanding totals, sales trends, payment priorities, recent credit                                                                            |
| Reports             | Daily, weekly, monthly, outstanding, overdue and custom date range (Asia/Kolkata day boundaries), with paginated details and full-range totals |
| Validation & errors | Request validators on write routes, global error middleware, consistent `{ success, message, data, meta? }` envelope                           |

## 3. Tech Stack

- **MongoDB** with Mongoose (transactions for financial writes)
- **Express.js 4** with JWT auth (HttpOnly cookie), `express-rate-limit`, request validation, Morgan
- **React** with Vite, Axios, Recharts, lucide-react
- **Node.js** with the built-in test runner
- **Dev tooling:** Code0 VS Code extension (section 9), plus OpenAI Codex for some implementation work

## 4. Architecture

A modular monolith: one deployable backend and one frontend. The backend is organised by business module, and each module exposes a small public service interface.

```
React (Vite) ──Axios (credentials, Idempotency-Key)──▶ Express API
                                                          │
       rate limit → origin check → authenticate → validation → controller → service
                                                          │
                                                     Mongoose models
                                                          │
                                                       MongoDB
```

```
SmartLedger/
├── backend/
│   ├── src/
│   │   ├── app.js                # middleware + /api and /api/v1 mounting
│   │   ├── routes.js             # single route map for all modules
│   │   ├── server.js             # loads validated config before importing the app
│   │   ├── config/               # environment.js (validated config), database.js
│   │   ├── shared/
│   │   │   ├── middleware/       # authenticate, authRateLimit, requireTrustedOrigin,
│   │   │   │                     # paginationValidation, validateRequest, asyncHandler, errorHandler
│   │   │   └── utils/            # responseHandler, routeHandlers (wrapRouteHandlers)
│   │   └── modules/
│   │       ├── auth/
│   │       ├── customers/
│   │       ├── credit-management/
│   │       ├── payments/
│   │       ├── sales/
│   │       ├── trust-levels/
│   │       ├── dashboard/
│   │       └── reports/
│   └── test/                     # security-and-credit, architecture tests, setup.js
├── frontend/src/
│   ├── App.jsx
│   ├── modules/<feature>/services/   # authApi, creditApi, customerApi, dashboardApi,
│   │                                 # paymentApi, saleApi, reportApi
│   ├── modules/reports/pages/        # CustomRangeReports.jsx
│   └── shared/                       # api.js (Axios client), utils/formatters.js
├── .env.example
└── docs/
```

**Module boundaries**

- Each domain module has an `index.js` that exports its public service functions (for example `credit-management/index.js`, `customers/index.js`, `payments/index.js`, `sales/index.js`, `trust-levels/index.js`).
- Other modules import from `../<module>/index.js`, not the module's internal files.
- Payments no longer touch the credit model directly. Repayments update a credit through `applyRepaymentInTransaction` exported by credit management.
- Customer routes no longer call trust-level services directly. The calls go through controller functions.
- Every async route handler is wrapped (`asyncHandler` / `wrapRouteHandlers`). Express 4 does not forward rejected promises, so before this wrapper a failing controller could bypass the error middleware.
- Dashboard and reports are read-side composition points that query several domain models.

**Data model:** `User` owns `Customer`, `CreditTransaction`, `Payment`, `Sale` and `TrustLevelHistory` through `userId`. Payments reference a customer and a credit transaction. Credits can reference a sale.

**Indexes:**

- Unique `(userId, phone)` on customers
- Compound tenant/customer/date indexes for history queries
- A partial index on open credits for outstanding and due-date queries
- Date indexes on sales and payments

**Tenant isolation:** every query is scoped by the authenticated user's ID.

## 5. Setup and Installation

**Prerequisites:** Node.js 18+, npm, MongoDB. Financial writes use transactions, so MongoDB must run as a **replica set** (a local single-node replica set works, as does MongoDB Atlas).

For detailed Windows installation, local replica-set configuration, Atlas setup, and troubleshooting, see the [MongoDB installation guide](docs/mongodb/README.md).

```bash
git clone <your-repo-url>
cd SmartLedger
npm install          # root postinstall also installs frontend dependencies
cp .env.example .env
```

Generate a strong JWT secret and put it in `.env`:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

### Configuration (fails closed)

The backend validates configuration **before** it connects or listens. If anything below is wrong it refuses to start, with a non-sensitive error message. There is no fallback secret.

| Variable        | Rule                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`      | Required. Must be `development`, `test` or `production`                                                                                                                    |
| `JWT_SECRET`    | Required in every environment, at least 32 bytes. Empty, whitespace-only, too short and known placeholder values (for example `development-secret-change-me`) are rejected |
| `MONGODB_URI`   | Required. Must use a MongoDB scheme and include a host and database name                                                                                                   |
| `CLIENT_URL`    | Required over HTTPS in production. Also used as the trusted origin                                                                                                         |
| JWT expiry      | Validated, maximum 30 days                                                                                                                                                 |
| Cookie settings | `Secure` by default in production, `SameSite` configurable                                                                                                                 |

`.env.example` holds placeholders only. Never commit your real `.env`. Changing `JWT_SECRET` invalidates existing sessions, so users must sign in again.

## 6. Running the Application

```bash
npm start            # backend
npm test             # backend tests
npm run build        # frontend production build
```

- API: `http://localhost:5000/api` (also `/api/v1`)
- Health check: `GET /api/health`
- Frontend: Vite dev server, typically `http://localhost:5173`

## 7. Security Hardening and Bug Fixes

**Authentication and configuration**

- Removed the known-default JWT secret and added the startup validation above. Signing and verification both use the same validated `environment.jwtSecret`.
- The Mongo URI is no longer printed in connection logs.
- Login is limited to 30 requests per IP and 10 failed attempts per normalized email per 15 minutes. Registration is limited to 10 per IP per hour. Limits return HTTP 429 with a standard error and rate-limit headers, and forwarded IP headers are not trusted.
- Registration and login fields have length and type bounds. Passwords must be 12–72 characters (bcrypt's input limit) and are never trimmed. Login failures return a generic message.
- Public self-registration is kept because it is the app's existing account-creation flow.

**Token storage**

- The JWT moved from `localStorage` to an HttpOnly cookie (`smartledger-auth`). It is `Secure` in production and `SameSite` is configurable. Axios sends credentials, and the frontend restores the session by calling `/auth/me`.
- Auth responses no longer include a token.
- Cookie-authenticated state-changing requests must come from the configured trusted `Origin`, otherwise they get 403.
- A CSP was added to `frontend/index.html`. The frontend audit found no `dangerouslySetInnerHTML`, `innerHTML`, `document.write` or `eval` usage.
- Bearer tokens are still accepted for API integrations.

**Credit issuance (concurrency and due dates)**

- _Root cause:_ the old code read the customer and aggregated outstanding credit inside a transaction, but a read creates no write conflict. Two simultaneous requests could both see the same balance and both pass the limit check.
- _Fix:_ inside the existing MongoDB transaction, issuance first writes to that customer's document (increments a dedicated `creditIssuanceVersion` field), then aggregates the outstanding balance and checks the limit. Concurrent issuances for the same customer now conflict on that write, and MongoDB's `withTransaction` retry reruns the callback with a fresh snapshot. Different customers write different documents, so they don't block each other.
- _Due dates:_ an omitted date keeps the trust-level default. An explicit date must be a valid calendar date in `YYYY-MM-DD` format, interpreted at UTC midnight. Today and future dates are accepted. Empty, malformed, impossible and past dates are rejected with a client error.
- The concurrency test for this exists but has **not been executed** yet (see Testing).

**Repayments**

- Accept `creditTransactionId` or the legacy `transactionId` alias. If both are sent they must match, and IDs are validated before any database call. Payment methods are checked against the existing supported values.
- `POST /payments` requires an `Idempotency-Key` header. Reusing a key with the same request returns the original payment, and reusing it with different details returns a conflict. The frontend sends the header automatically.

**Scalability**

- Customer activity, ledger and legacy transaction feeds are paginated, with 20 records per page by default and a maximum of 100. Invalid `page`/`limit` values are rejected, ordering is deterministic, and responses carry pagination metadata.
- Report totals, customer aggregates and outstanding summaries are computed over the **entire** selected range. Only the detail rows are paginated. Custom ranges are capped at 10 years.
- Earlier audit bugs fixed: the legacy repayment unit conversion, the double-scaled dashboard recent credit, and sales analytics limited to 100 rows.

## 8. AI Development Experience

I used **Code0** (the required VS Code extension) for understanding and auditing the codebase. For some of the larger implementation passes I also used **OpenAI Codex**. In both cases I reviewed the output rather than accepting it blindly: I wrote structured prompts, checked each cited file, and treated anything unverified as unverified.

### Code0 development activities

**1. Architecture and codebase analysis**

- _Asked:_ A full review of architecture, code quality, security, scalability and maintainability.
- _How it helped:_ It mapped the modular-monolith structure, data model and tenant scoping, and flagged the JWT secret fallback, the credit-limit race, unbounded history and report endpoints, the oversized `App.jsx` and the localStorage token.
- _I verified:_ `TODO` (for example, opened each cited file and confirmed the fallback and the missing write conflict).
- _Outcome:_ The critical and high items drove the fixes in section 7.

**2. API discovery and exception-handling audit**

- _Asked:_ Enumerate every route and audit 15 failure scenarios.
- _How it helped:_ It produced the full route inventory and found validation gaps, a logged Mongo URI, `err.message` leaking from status-bearing errors, async handlers without a wrapper on Express 4, and no React error boundary.
- _I verified:_ `TODO`.
- _Outcome:_ The validation, config, logging and async-wrapper fixes were applied.

**3. Production-readiness bug audit**

- _Asked:_ Find real logic bugs, labelling unproven ones as suspected.
- _How it helped:_ It traced values across layers and found the repayment unit mismatch, the double-scaled dashboard credit, the capped sales analytics, orphaned ledger history on customer deletion, and the blank-phone versus unique-index collision.
- _I verified:_ `TODO` (for example, reproduced each bug with a test customer and compared numbers before and after).
- _Outcome:_ Critical and high bugs fixed.

**4. Test strategy and honest reporting**

- _Asked:_ Plan and run unit, integration, E2E, negative and performance tests with real results only.
- _How it helped:_ It found there was no test harness, proposed Node's built-in test runner, and refused to run write tests against a database it could not verify as isolated. It reported zero tests executed instead of inventing numbers.
- _I verified:_ `TODO`.
- _Outcome:_ A test suite now exists (see Testing).

### Codex implementation activities

**5. Security fixes and modular-monolith refactor (Codex)**

- _Asked:_ Fix the JWT fallback and credit race, add fail-closed configuration, rate limiting, cookie auth, repayment validation and pagination, then refactor toward clear module boundaries.
- _How it helped:_ It implemented the changes in sections 4 and 7, wrote the tests, and reported its own gaps: the MongoDB concurrency test was skipped and `npm audit` still showed advisories.
- _I verified:_ `TODO` (for example, started the backend with a missing or weak secret and confirmed it refuses to start; checked the cookie flags in browser dev tools; confirmed the 429 and 403 responses; reviewed the full git diff).
- _Outcome:_ Merged. Remaining verification is in Known Limitations.

---

## 9. Testing

Results from the last recorded `npm test` run:

| Result  | Count |
| ------- | ----- |
| Passed  | 18    |
| Failed  | 0     |
| Skipped | 1     |

**Covered (executed, no database connection):** configuration validation, token signing and verification with matching and different secrets, auth middleware, cookie and trusted-origin behaviour, login and registration rate limits, auth field validation, legacy repayment ID aliases, payment input checks, pagination validation and metadata, due-date validation, startup rejection of invalid configuration, async route error forwarding, and preservation of both the `/api` and `/api/v1` prefixes.

**Not executed:** The MongoDB integration test is skipped because `mongodb-memory-server` is not installed. It sends eight simultaneous ₹3,000 requests against ₹6,000 outstanding and asserts that only one succeeds. The following are therefore **not** verified end to end against a database:

- credit-limit concurrency
- repayment rollback and idempotency
- tenant isolation
- customer-history pagination
- report aggregation totals

## 10. Author

Sharan Babu MN. Built as the practical assessment for the Software Developer Intern role at Frigga Cloud Labs.
