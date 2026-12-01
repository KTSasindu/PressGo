# PressGo roadmap

Milestone 1 implementation and local acceptance checks are complete. Docker runtime and hosted CI execution remain open verification items. Milestone 2 is next. Work in milestone order. Record executed checks and release gates in PROJECT_STATUS.md.

| Priority | Milestone | Acceptance criteria |
| --- | --- | --- |
| 1 | Repository stabilization | Customer lists use one scoped order response, role navigation and session changes agree, owners can edit their own shop, seed reruns preserve records, tests run independently of local credentials, and clean build, migration and container checks have recorded outcomes. |
| 2 | Cross-role workflows | On an isolated database, a customer registers, finds an active shop, schedules a pickup and places an order. An owner accepts it, an admin dispatches an eligible driver, the assigned driver collects it, the owner confirms handover and processing, and the driver delivers it. History, customer notifications, payment, commission and a single completed-order review agree. Verify cancellation/rejection and retries. Add account editing, missing admin controls and role-specific history where needed. |
| 3 | Web UX | Exercise all four roles at phone and desktop widths. Verify distinct destinations, keyboard navigation, labelled inputs, focus, feedback, skeletons and empty/error states. Every business, review and location shown originates in platform data. |
| 4 | Production hardening | Audit authorization on every read and write, token lifecycle, production environment, CORS, trusted proxy configuration, rate limiting, logging and demo restrictions. Exercise concurrent dispatch, status and payment writes, refunds and commission reconciliation. |
| 5 | Automated acceptance | Run HTTP and database-backed cross-role tests with separate identities and an isolated PostgreSQL instance. Cover denied ownership, stale tokens, invalid transitions, concurrent writes, payment amounts, notifications and commissions. Add browser coverage for booking and role navigation. |
| 6 | Deployment readiness | Rehearse clean migration and server startup, web deep links, HTTPS, health and CI on the deployment topology. Document Vercel, Render and Neon configuration and recovery. Public deployment requires approval. |
| 7 | Flutter preparation | After web and API core acceptance passes, freeze verified contracts and examples, then plan mobile/customer_app and mobile/driver_app against the same API. Document payment capabilities and supported navigation before implementing mobile screens. |
