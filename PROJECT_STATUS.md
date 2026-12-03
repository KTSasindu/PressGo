# PressGo project status

## Milestone 4 batch 3: admin pages stop loading whole tables (2026-12-03, uncommitted)

- The Deliveries page loaded every order and every user to find dispatchable orders and drivers. It now asks for `GET /api/orders/admin/all?dispatchable=true` (in progress, no assignment) and `GET /api/admin/users?role=DRIVER`. The Create Shop form uses `?role=LAUNDRY_OWNER`.
- The admin dashboard loaded every payment to count pending and failed ones. Those counts are now in `/api/admin/dashboard-stats` (`pendingPayments`, `failedPayments`), and recent payments use `GET /api/payments/admin/all?limit=6`.
- All three query parameters are optional, are validated (invalid values return 400), and stay admin-only. Callers that send none get the same full lists as before.
- Full pagination was deliberately not added. Every admin list page searches and filters in the browser, so paging would mean moving search and filtering to the server on six pages. Revisit this when a list reaches a few thousand rows.

Verification: Jest with the `Prisma.Decimal` stand-in, 10 suites and 66 tests passed (11 new in `tests/admin-lists.test.js`, and the dashboard test now checks the new counts). The web build and polling test passed. The Prisma `deliveryAssignment: { is: null }` filter has not been run against a real database; the isolated workflow and Playwright acceptance were not run.

## Milestone 4 batch 2: service retirement, hidden inactive shops, mobile password change (2026-12-03, uncommitted)

- **Service retirement.** Services have an `isActive` flag (migration 11, default `true`, so every existing service stays bookable). Owners retire or restore a service from the owner dashboard. Retired services disappear from discovery, the shop page and `/api/services/shop/:id`, and a booking for one is refused with 400. They still appear in the owner's catalog with a "Retired" badge, and old orders and receipts are unchanged. Deleting a service that has orders still returns 409, and the message now tells the owner to retire it instead.
- **Inactive shops hidden.** `GET /api/laundries/:id` and `/api/services/shop/:id` no longer return deactivated shops to the public. Admin and owner views are unchanged.
- **Mobile password change.** The shared Account tab in both Flutter apps has change-password and sign-out-of-all-devices controls. A password change stores the new token on the device.
- **API change.** `POST /api/auth/sign-out-everywhere` now returns 200 with a JSON message instead of 204, because the Flutter client decodes every response as JSON.

Verification: Jest with the same `Prisma.Decimal` stand-in, 9 suites and 55 tests passed (8 new in `tests/catalog.test.js`; 7 of them fail on the previous code, and the eighth is an existing ownership guard). All 11 migrations applied to a fresh PostgreSQL 16 database, and a new service defaulted to active. The web build and polling test passed. `tests/isolated-workflow.mjs` gained a retire/restore/delete check, but it was **not run**, because it needs the generated Prisma client. Flutter wasn't available (the SDK host was blocked), so the Dart changes and the new `api_test.dart` case were **not compiled or run**.

## Milestone 4 batch 1: money, email and session hardening (2026-12-02, uncommitted)

A fresh review against the code found six problems the earlier audits missed. All six are fixed in the working tree.

- **Order quantities and money.** Quantities were unbounded, so a 0.0001 kg booking cost almost nothing. Quantities must now be 0.5 to 100 in 0.5 steps (whole numbers for item services, as before), and an order holds at most 20 lines. Service prices are limited to two decimal places and 1,000,000. Order totals and the 10% platform commission are rounded to cents (half-up), so a 333.33 order records 33.33 commission instead of 33.333. Both web (whole steps) and Flutter (0.5 kg steps) already send valid quantities.
- **Case-insensitive email.** `Kasun@Gmail.com` and `kasun@gmail.com` were separate accounts, and logins failed when the capitalization differed. New accounts are stored in lowercase, and migration 10 changes `User.email` to `CITEXT` so lookups and the unique constraint ignore case. Existing mixed-case emails keep working. See DEPLOYMENT.md for the duplicate check to run before migrating.
- **Password change.** `PATCH /api/auth/me/password` verifies the current password, stores the new hash, revokes every other session and returns a fresh token. It shares the 5-per-minute auth rate limit. The web Profile page has the form. Forgotten-password recovery is still missing because it needs an email provider.
- **Sign out of all devices.** `POST /api/auth/sign-out-everywhere` revokes every token for the account (the existing `sessionVersion` mechanism). The web Profile page has the button. Ordinary sign-out still clears only the current device, so signing out on the web doesn't sign the phone out.
- **Input limits.** Free-text fields now have maximum lengths (names 100–120, addresses 300, notes 500, review comments 1000, payment method 40, phones 25). Shop hours must be empty or 24-hour HH:MM.
- **Notification feed.** `GET /api/notifications/my` returns the newest 100 entries instead of the full history on every one-minute poll.
- **Web security headers.** Vercel now sends `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, a `Permissions-Policy` that blocks camera, microphone and location, and a minimal CSP (frame-ancestors, object-src, base-uri). A script and connect CSP needs the final Render API origin and a browser check, so it remains open.

### Verification actually executed

- The shell on the developer Mac stopped responding during this session. Checks ran in a separate Linux workspace on copies of the files.
- Prisma could not download its engine checksums there (the host was blocked by network policy), so `prisma validate`, `prisma generate` and `prisma migrate diff` were **not run**. Run them before committing.
- Jest ran with `@prisma/client` replaced by a local stand-in that exports only `Prisma.Decimal`; every suite already mocks the database. Result: 8 suites, 47 tests passed (32 existing plus 15 new in `tests/hardening.test.js`). The same 15 new tests fail against the previous code, and the 32 existing tests pass there, so the stand-in doesn't change outcomes.
- All ten migrations were applied with `psql` to fresh PostgreSQL 16 databases. On one, a mixed-case account survived migration 10, matched a different-case lookup, and a case-variant insert was rejected. On the other, a pre-existing case-duplicate made migration 10 fail with no change, as designed.
- Validation rules were checked directly: quantity 0.0001/0.25/100.5/1e9 rejected, 0.5/1/2.5/100 accepted; price 12.345 rejected, 0.1+0.2 accepted; empty shop hours accepted, 8:00/24:00 rejected.
- `npm test` (web polling test) passed and `npm run build` succeeded with Vite.
- Not run: the isolated PostgreSQL workflow, the Playwright browser acceptance, Flutter analysis and tests, Docker.

### Still open from this review

- No forgotten-password flow (needs an email provider decision).
- Admin list pages still load full lists for their in-browser search (see batch 3).
- The server doesn't check pickup times against shop hours. Doing that needs a shop or platform time zone.
- Money columns are still unconstrained `numeric`. The new code writes cents only; converting columns to `numeric(12,2)` needs a check of existing rows first.
- The unused root `node_modules/` (240 packages with no root dependencies) can be deleted.

## Receipt history and production policy

Customer, owner, admin and driver order responses now keep the booked service name, unit, description, estimate and unit price after catalog edits. Existing clients continue reading item.service. The ninth migration captured the current catalog terms for all 10 historical lines in the disposable restore rehearsal. Older catalog values predating this migration cannot be reconstructed. Fresh migration, Prisma diff and the cross-role receipt/retry checks passed.

All 32 Jest tests passed across seven suites, including a production-mode Express check for exact-origin CORS, trusted-client login rate limits, disabled diagnostics and invalid environment settings. QUICK_START.md explicitly sets both Prisma connection variables when migrating an isolated test database.

## Operator setup, recovery and web forms

A fresh installation can create its first admin using `npm run admin:bootstrap` from the backend operator shell. The command creates a new account once, serializes competing invocations and preserves existing customers. Public registration and bootstrap reject passwords exceeding bcrypt's 72-byte input limit. Existing logins retain their previous behavior. Follow DEPLOYMENT.md for secret injection and recovery.

On a new local PostgreSQL database, the isolated bootstrap test passed existing-email, password-hash and concurrent setup checks. Jest passed 24 tests. A PostgreSQL 18 custom-format dump of the isolated booking dataset restored into a new database. All 11 business table counts and maximum IDs, migration checksums, payment totals by status and commission totals matched. This rehearsal used local PostgreSQL. Provider backup retention, credentials and application cutover require staging verification.

Owner profile, service setup and edit forms, admin dispatch, shop editing and per-user role selectors now have associated labels. Chrome verified visible form controls in those workflows, four-role navigation and lost-response checkout against the production web build. To check manually, use the field labels to focus controls in Admin → Deliveries and the owner's service editor, then submit a booking on the disposable environment.

## Booking retries and public shop details

Web and Flutter customer checkout now reuse a customer-scoped request ID when retrying an unchanged form. The API returns the original order on a replay, rejects a reused key with different details, and records the booking notification once. Clients that omit the key keep their previous contract. The form remembers the key while it remains open. Shop discovery returns the business phone and the owner's display name. Personal owner contact fields remain available to administrators. The API enforces whole units for item-priced services and accepts fractional weights.

Prisma validation and generation passed. Eight migrations and the full cross-role test passed on a new PostgreSQL 18 database. Tests covered concurrent submissions, mismatched details, independent customers using the same key and notification counts. Chrome deliberately dropped the first successful booking response and verified the retry returned the same order. All 23 Jest tests, the web production build, Flutter analysis and the customer widget test passed.

## Account and assignment integrity

Role changes now revoke all earlier logins, including when an administrator later restores the previous role. A repeated request for the same role preserves the current login. Existing accounts and legacy tokens start at version zero. PostgreSQL row locks serialize changes with bookings, shop onboarding and driver dispatch. Two administrators cannot concurrently remove each other's access. An account with open customer work, active deliveries or owned shops retains its operational role. Existing shops currently have no ownership-transfer UI.

Prisma validate, generate and migrate deploy passed on PostgreSQL 18. Upgrading a populated six-migration test database retained all four accounts at version zero and migrate diff returned no schema differences. All 23 Jest tests and the expanded isolated workflow passed, including dispatch racing a role change and mutually competing administrator updates. Run `node tests/isolated-workflow.mjs` from backend with NODE_ENV=test and PRESSGO_TEST_DATABASE_URL targeting a newly migrated empty database ending in _test. To check manually, dispatch a driver and attempt a role change in Admin → Users. After delivery, change and restore the role and confirm the old login requires sign-in again.

## Web accessibility and deployment checks

The keyboard-accessible navigation drawer restores focus when dismissed. Route changes move focus to main content. The notification panel fits phone screens, supports Escape and returns focus to the bell. Login and registration fields have associated labels, autofill hints and announced feedback. The error boundary can reload the home page. Reduced-motion preferences apply across the web app.

Node 24 passed Prisma validation and 23 Jest tests, including both database readiness outcomes. The web unit test and Vite production build passed. A Vercel-style build accepted the HTTPS API and rejected the HTTP setting. The new Playwright acceptance command passed in Chrome for all four roles at 390 and 1280 pixels, including keyboard focus, notification bounds, authenticated routing and customer booking through to the order detail. Tests used a newly migrated disposable PostgreSQL database.

To repeat, build web against a local test API, export the matching disposable seed password as PRESSGO_BROWSER_TEST_PASSWORD and run `npm --prefix web run test:browser` with Chrome installed. The [hosted browser, Docker and migration checks](https://github.com/KTSasindu/PressGo/actions/runs/46813241448) passed using fresh credentials. Deployment now supports explicit proxy CIDRs, a separate Prisma CLI connection and a database readiness probe. Live provider configuration and recovery rehearsal remain open.

## Flutter customer and driver apps

The Flutter workspace implements customer booking, tracking, reviews and account management plus driver assignments, pickup, external directions and delivery history against the same API as the web app. See [mobile setup](mobile/README.md). Native device acceptance, signed distribution and the iOS build remain open.

Flutter 3.44.0 resolved the workspace lockfile and passed static analysis. Six local tests passed across the shared client and both apps. The driver pickup test caught a refresh callback that returned a Future from setState. It passed after correcting the callback. Hosted Android CI [built and archived both debug APKs](https://github.com/KTSasindu/PressGo/actions/runs/46742436291). Local Android and iOS toolchains are incomplete. Added iPhone simulator tests for customer session restoration, paid order details, driver sign-in and delivery history. The updated mobile workspace passed Flutter static analysis. Hosted iOS results are tracked separately.

## Milestone 2 · Cross-role workflows

Implemented on development/v1-release from clean commit 56b22cf. The booking-to-review lifecycle and its cancellation, rejection and refund branches passed local acceptance.

- All roles can edit their own name and phone at /profile. Account email and role remain controlled separately. Admins onboard shops and select their owners. Owners can switch shops without mixing profile, service, order or revenue data. Older API clients can omit shopId to select the first owned shop.
- Customers may cancel their own pending or accepted bookings before collection. Owners can reject pending orders. A conditional order write resolves competing cancellation and pickup. Incoming bookings and handoffs now notify the relevant customer, owner or assigned driver in the same transaction. Driver history includes delivered and cancelled assignments.
- Order details support recording a manual receipt and a full refund. Admin Payments can open any order by ID. Cancellation preserves the payment record. An operator records a refund after returning funds. Paid commission records remain auditable and refunded orders leave recognized revenue. The server rejects collection on closed orders and refuses reopening a refunded payment.
- Customers can read published reviews on the shop page. Admins can hide and restore them. The additive review-visibility migration preserves existing reviews. Swagger matches 47 mounted operations across 42 paths.
- Verification ran on disposable PostgreSQL 18 databases. All six migrations applied. Upgrading a database with a pre-existing review preserved its ID, content and public visibility. Prisma validate, generate and migrate diff passed. The expanded isolated-workflow regression covered multiple shops, refunds and their effect on commission, moderation, ownership and competing pickup/cancellation. Jest passed 21 tests and the web polling test passed. Vite built 125 modules. No web or backend lint/typecheck scripts exist.
- Headless Chrome exercised shop creation and switching, moderation, driver history, profile persistence, booking, cancellation, cash receipt, refund, navigation and cross-tab logout. Build output still warns about Browserslist data and the pg driver warns about overlapping queries. Docker remains unavailable locally. The [hosted verification run](https://github.com/KTSasindu/PressGo/actions/runs/46740332177) passed the container, migration and isolated workflow checks.

Manual check: on a disposable database follow QUICK_START.md. Create a second shop in Admin → Shops, switch to it as owner and add a service. Book as customer, accept and dispatch, then cancel before pickup. Check the driver history and customer timeline. On another order record cash, return the funds in the demo scenario and record the refund. Hide and restore a completed-order review and verify its shop-page visibility.

## Audit baseline

Inspected development/v1-release at 3f8366c on 2026-12-02. The working tree was initially clean. README, deployment and May audit notes were compared with the mounted Express routers, middleware, controllers, Zod schemas, migrations and seed, web callers, role pages, package scripts, Docker, CI and Jest tests.

- Existing customer features include registration/login, discovery with search and filters, service browsing, booking, separate dashboard and history, order timeline, notifications and review submission. The order builder already sends an ISO timestamp. Profile management is missing.
- Owners have a shop editor, service management, revenue summaries and an order board. Drivers have assignments, pickup and delivery actions. Admin has analytics, dispatch, shops, users and payment listing. The four-role lifecycle requires database-backed acceptance and clearer handover responsibilities.
- Baseline Node 24 web build and Prisma schema validation passed. Six Jest suites with 21 tests passed using local sockets and an unused database address. No lint scripts are configured. The local Docker CLI is absent.
- Confirmed defects include customer payment request fan-out, non-reactive browser sessions, duplicate drawer destinations, owner shop updates denied, incomplete record-level payment protection, privileged public registration, hardcoded coverage claims, destructive demo seed behavior and CI reliance on local configuration.

## Milestone 1 outcome

Local acceptance passed on Node 24.16.0 and PostgreSQL 18 using a new temporary cluster. Local Docker was unavailable. Hosted Docker verification subsequently passed with Milestone 2. The Compose service targets PostgreSQL 17.

| Area | Repair and effect |
| --- | --- |
| Booking and history | Kept the existing local-to-ISO conversion and separate customer pages. The scoped order list now includes a nullable payment. Both pages use one list request per refresh. Laundry details consume the services already in the shop response. Order totals use decimal arithmetic. |
| Authentication | Public registration creates customers. Existing operational accounts still log in. Admin assigns driver and owner roles. JWT verification checks expiry, signing algorithm and current database role. Deleted or role-changed accounts lose access with the previous token. Forms reflect backend password requirements. |
| Navigation and polling | Shared role destinations, same-tab and cross-tab session updates, and conditional cleanup on an authenticated 401 prevent stale private screens. The drawer no longer links two labels to the same owner or driver page. Page and bell polls run once per minute on visible tabs, skip overlapping scheduled reads and honor rate-limit backoff. Marking the entire feed read is one user-scoped update. |
| Workflow authority | Owner/admin accepts or rejects the order. Admin dispatches. Only the assigned driver can record collection. The owner records receipt and starts washing after collection, then marks the order ready. The driver records delivery, then the owner completes it. Order-state predicates and database transactions protect history and related updates. The existing admin processing role remains supported. Dispatch can also assign a return driver for older in-process orders. |
| Ownership and money | Owners can edit their own shop profile. Activation stays with admin. Payment reads and writes are scoped to the customer or owning shop as appropriate. The server verifies amount, atomically records payment, order payment status, notification and paid commission, and guards duplicate or conflicting writes. Revenue aggregates use paid orders. Public reviews return only the selected customer summary from the order. |
| Data setup | Demo data requires explicit non-production opt-in and a private supplied password. Lookups use fixture identity and a seed marker. The transaction serializes seed runs. Repeated seeding preserves IDs, existing passwords and related records. New fixtures have a consistent seven-stage timeline. Legacy rows retain their original history. |
| Runtime and tooling | Removed duplicated root test dependencies. Jest bootstraps its own environment. The image uses the backend lockfile, generates Prisma Client and starts the server as a non-root user. Compose supplies local secrets externally and waits for PostgreSQL health. The workflow installs both lockfiles and exercises the web, API, container and migration checks. Vercel has a nested-route rewrite. |
| Public UI and documentation | Removed unsupported city claims and the unused landing-page address field. Restricted booking controls to customers. Updated setup and deployment instructions, fixed stale API examples and retained the original audits with historical labels. |

### Representative API contracts

Paths below include the Express mount prefix. The production routers expose 43 operations across 39 documented OpenAPI paths.

| Operation | Contract |
| --- | --- |
| POST /api/auth/register and /api/auth/login | Registration returns a sanitized user. Login returns a token and sanitized user. |
| GET /api/laundries/active and /api/laundries/:id | Responses contain shops and shop respectively. Detail includes services. |
| POST /api/orders | Customer sends shop ID, pickup address, UTC ISO datetime and item service IDs/quantities. The server prices the order. |
| GET /api/orders/my-orders and /api/orders/:id | The first returns the customer’s orders and nullable payment. Detail returns order with items, history, payment, review and delivery assignment, subject to ownership. |
| PATCH /api/orders/:id/status | Owner/admin processes an allowed transition. Incompatible current state returns 409. |
| POST /api/deliveries/assign | Admin sends orderId and driverId, plus optional pickupNote and deliveryNote. Returns assignment. Driver actions use the assignment ID at /api/deliveries/:id/picked-up and /api/deliveries/:id/delivered. |
| POST /api/payments and PATCH /api/payments/:id/status | Admin or owning shop records a payment or updates its status. Duplicate creation returns 409. A foreign payment is unavailable to the caller. This is payment recordkeeping. |
| GET /api/notifications/my and PATCH /api/notifications/my/read | The feed returns notifications in descending creation order. Bulk read returns the affected count for the signed-in user. |

### Executed verification

| Check | Execution and result |
| --- | --- |
| Baseline | Inspected Git status, recent commits, tracked source and historical docs. Ran the original Jest suite, Prisma validation and Vite build. All 21 original tests passed. |
| Clean installs | Ran npm ci --offline --no-audit --no-fund in empty temporary backend and web package directories using the installed npm cache. Both succeeded. Copied source into those installs without local .env files for subsequent checks. |
| Backend | Ran npx prisma validate, npx prisma generate and npm test -- --silent with the locked dependencies. Prisma Client 7.8.0 generated. All 21 Jest tests in six suites passed. Test sockets and the Prisma engine cache required local sandbox approval. |
| Database | Started a private PostgreSQL cluster with initdb and pg_ctl. Ran prisma migrate deploy on fresh isolated databases. All five migrations applied. Ran NODE_ENV=test node tests/isolated-workflow.mjs with an explicit test URL. Two seeds preserved counts and IDs across 11 tables. The cross-role flow, foreign-resource denials, duplicate pickup, concurrent washing updates and payment creation, fee amount, seven history entries, scoped notifications and stale token checks passed. |
| Web | Ran npm --prefix web test and npm run web:build. The polling regression passed and Vite built 120 modules. Repeated the build with a clean lockfile install. No lint scripts are configured. |
| Browser | Ran local headless Chrome with a fresh profile, an isolated Vite production bundle and a real npm start backend. Verified public landing, all four sign-in redirects, customer Dashboard/Orders separation, order history with zero per-order payment calls, service selection, scheduled booking confirmation and cross-tab logout. |
| Production config | Started the production Node entry point with temporary secrets and allowed HTTPS frontend origin. Checked root liveness, Swagger, a real database read, accepted and denied CORS origins and removal of diagnostic routes in production. |
| Contracts and infrastructure | Compared mounted router methods/paths to generated Swagger. All 43 matched. Parsed both YAML files, checked Linux dependencies in the web lockfile, checked environment-file ignore rules and ran git diff --check. Docker and hosted Actions execution are pending. |

### Remaining issues at the Milestone 1 handoff

- Milestone 2 should finish profile editing, user-facing payment actions and shop onboarding, clarify cancellation and refund policy, and verify ownership for users with more than one shop. Owner queries currently assume one primary shop. Admin payment management is primarily a list in the web UI. Review moderation and dedicated driver history still need acceptance.
- Cash/payment records and commissions exist. Online payment settlement, maps and native clients remain future work. Existing databases may contain old demo accounts or historical financial inconsistencies. No backfill or credential rotation was performed.
- Validate hosted proxy topology, multi-client rate limits, backup and restore, and restricted deployment configuration before release. In-memory rate limits are per process. Production schema migration, hosting and real-account actions require separate approval.
- The build reports stale Browserslist data. The locked pg stack emitted an overlapping-query deprecation warning during database-backed verification. Check dependency compatibility before a pg major upgrade. No dependency major versions changed.
- Docker CLI/daemon execution and hosted CI status could not be verified locally. The sandbox initially denied Supertest socket binding and PostgreSQL shared memory. Both checks were subsequently executed with approval. The temporary database cluster was stopped after verification.

### Manual acceptance

1. Follow QUICK_START.md against a **disposable** database. Open the welcome page, register a customer and sign in. Search for a seeded laundry, add a service and schedule a future local pickup. Compare the confirmation and order details with the chosen local time.
2. Open Dashboard and Orders in separate tabs. In the network panel, each list refresh should make one GET /api/orders/my-orders. Open the bell, mark all read, then log out in the other tab. Both private pages should leave the session.
3. With separate browser profiles, accept the order as owner, assign a driver as admin, collect as driver, start washing and mark ready as owner, deliver as driver, then complete as owner. Confirm the customer can review the completed order and see its timeline.
4. In the disposable environment, use Swagger as the owner or admin to record the exact order total. Verify customer payment visibility and admin commission totals. Run the isolated-workflow regression for negative and concurrent cases.
5. On a Docker-equipped machine, run the documented Compose checks. Verify the active-shop database read and the CI job before release.

### Files changed

Created files

- `AGENTS.md`
- `PROJECT_STATUS.md`
- `ROADMAP.md`
- `backend/tests/isolated-workflow.mjs`
- `backend/tests/setup.cjs`
- `web/src/utils/polling.js`
- `web/src/utils/shopHours.js`
- `web/tests/polling.test.js`
- `web/vercel.json`

Modified files grouped by directory

- `.github/workflows` — `backend-ci.yml`
- `.` — `.gitignore`, `AUDIT_REPORT.md`, `AUDIT_SUMMARY.md`, `DEPLOYMENT.md`, `QUICK_START.md`, `README.md`, `docker-compose.yml`, `package-lock.json`, `package.json`
- `backend` — `.dockerignore`, `.env.example`, `Dockerfile`, `package.json`
- `backend/prisma` — `seed.js`
- `backend/src/config` — `env.js`, `swagger.js`
- `backend/src/controllers` — `adminController.js`, `authController.js`, `deliveryController.js`, `laundryController.js`, `notificationController.js`, `orderController.js`, `paymentController.js`, `reviewController.js`, `serviceController.js`
- `backend/src/middlewares` — `authMiddleware.js`, `errorMiddleware.js`
- `backend/src/routes` — `authRoutes.js`, `deliveryRoutes.js`, `laundryRoutes.js`, `notificationRoutes.js`, `orderRoutes.js`, `paymentRoutes.js`
- `backend/src` — `server.js`
- `backend/src/validations` — `authValidation.js`, `deliveryValidation.js`
- `backend/tests` — `admin.test.js`, `auth.test.js`, `notification.test.js`, `order.test.js`, `payment.test.js`
- `backend/tests/helpers` — `auth.js`, `mockPrisma.js`
- `web` — `package.json`
- `web/src` — `App.jsx`
- `web/src/api` — `apiClient.js`
- `web/src/components` — `Navbar.jsx`, `NotificationBell.jsx`
- `web/src/pages` — `HomePage.jsx`
- `web/src/pages/admin` — `AdminDashboard.jsx`, `DeliveryManagementPage.jsx`, `PaymentManagementPage.jsx`, `ShopManagementPage.jsx`, `UserManagementPage.jsx`
- `web/src/pages/auth` — `LoginPage.jsx`, `RegisterPage.jsx`
- `web/src/pages/customer` — `CustomerDashboard.jsx`, `CustomerOrdersPage.jsx`, `LaundryDetailsPage.jsx`
- `web/src/pages/driver` — `DriverDashboard.jsx`
- `web/src/pages/orders` — `OrderDetailsPage.jsx`
- `web/src/pages/owner` — `OwnerDashboard.jsx`
- `web/src/routes` — `AppRouter.jsx`
- `web/src/utils` — `apiError.js`, `authStorage.js`

### Git handoff

The working tree started clean. Run these commands from the repository root to review, stage and commit the listed milestone changes.

```bash
git diff --check
git add -u -- .
git add -- AGENTS.md PROJECT_STATUS.md ROADMAP.md backend/tests/isolated-workflow.mjs backend/tests/setup.cjs web/src/utils/polling.js web/src/utils/shopHours.js web/tests/polling.test.js web/vercel.json
git diff --cached --stat
git commit -m "Stabilize PressGo role workflows, seed data and build verification"
```
