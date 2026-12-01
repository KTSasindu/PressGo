# Working on PressGo

Use Node 24, Express, Prisma/PostgreSQL and the existing React/Vite/Tailwind client. Keep one backend for web and both Flutter apps. Read PROJECT_STATUS.md and ROADMAP.md before extending a workflow. Historical audits describe earlier snapshots.

- Inspect Git status, route mounts, middleware, controller responses, schema and callers before changing contracts. Keep Swagger and client requests aligned. Preserve existing route URLs where possible.
- Authenticate and authorize every private operation in Express, including ownership on individual records. Validate inputs with Zod. Compute financial values from database records. Keep related state changes atomic and use database constraints or conditional writes for concurrency.
- Keep role routing, observable session changes and HTTP authentication consistent. Enforce business rules on the server even when the UI hides actions. Use real platform data for business claims.
- Use lockfiles, keep migrations forward-only, and generate Prisma Client after schema changes. Use isolated mocks or a disposable database for tests. Never seed, reset or delete real data. Keep secrets, hashes, tokens, local environment files and request credentials out of source control and logs.
- Work in milestone-sized batches. Record commands actually executed, failures, manual checks, and outstanding acceptance gates in PROJECT_STATUS.md. Update ROADMAP.md at milestone boundaries. Keep Flutter requests aligned with verified web and API workflows. Resolve mobile dependencies from the shared mobile lockfile and keep session handling in pressgo_mobile.
- Leave staging, commits, pushes, paid resources and public deployment to the user unless explicitly authorized. Preserve unrelated changes.
