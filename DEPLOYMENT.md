# PressGo deployment guide

This is a deployment plan. Hosting and external account changes require approval. Current verification and outstanding release gates are in [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Backend and database

Use Node 24 with the Render service root set to `backend`. Supply a Neon PostgreSQL connection URI with TLS in `DATABASE_URL`. Set `NODE_ENV=production`, a privately generated `JWT_SECRET` of at least 32 characters, and `FRONTEND_URL` to the exact HTTPS frontend origin, without a trailing slash. Render supplies `PORT`. Keep database and signing credentials on the backend.

| Stage | Command | Purpose |
| --- | --- | --- |
| Build | `npm ci --include=dev && npx --no-install prisma generate` | Install the locked Prisma CLI and generate the client for the target runtime. |
| Release | `npx --no-install prisma migrate deploy` | Apply checked-in migrations once in the approved release environment before serving traffic. Set DIRECT_DATABASE_URL to the authorized direct Neon connection for Prisma CLI operations when the runtime URL uses a pooler. |
| Start | `npm start` | Start Express on the host-provided port. |

The tenth migration (`20261202000400_case_insensitive_email`) enables the `citext` extension and makes `User.email` case-insensitive. Neon and the Compose image both allow `citext`. Before applying it to a database with existing accounts, run `SELECT lower(email), array_agg(id) FROM "User" GROUP BY lower(email) HAVING count(*) > 1;`. Any row it returns is a pair of accounts that differ only by letter case, and the migration will stop without changing anything until an operator merges or renames them.

If a hosting plan lacks a release command, use an approved release job for migrations. Review pending SQL, take a backup and establish recovery steps before changing a persistent database. Keep demo seeding confined to disposable non-production databases. Generating the client requires a configured datasource URL and makes no schema changes.

## First administrator

After migrating a new database, run `npm run admin:bootstrap` from backend in a trusted operator shell connected to that database. Supply PRESSGO_ADMIN_NAME, PRESSGO_ADMIN_EMAIL and PRESSGO_ADMIN_PASSWORD through one-time secret injection. Choose a new administrator mailbox and a unique password, then remove the three bootstrap variables from the shell or release job. Keep the command out of normal web startup. An existing administrator makes subsequent runs a no-op. An existing customer with the supplied email is preserved. Sign in as the new administrator, assign operational roles and add a shop.

## Web

Use the Vite preset, Node 24, root `web`, install command `npm ci`, build command `npm run build` and output directory `dist`. Set `VITE_API_URL` to the HTTPS backend origin followed by `/api` before the build. Vercel builds validate the HTTPS URL before bundling. The variable is public and compiled into the bundle. The checked-in Vercel rewrite supports direct entry and refresh on React Router URLs.

## Restore rehearsal

Use a separate empty recovery database. Configure libpq service entries for the authorized source and recovery target, with credentials supplied separately. A custom-format dump can be restored directly between the two connections. In a Bash or Zsh operator shell run:

```sh
set -o pipefail
PGSERVICE=pressgo_source pg_dump -Fc --no-owner --no-acl |
  PGSERVICE=pressgo_recovery pg_restore --dbname=service=pressgo_recovery --exit-on-error --no-owner --no-acl
```

Compare migration names and checksums, table counts, order IDs, payment totals by status and both commission totals before pointing any application at a restored database. Confirm that backups, database roles and connection secrets can be recovered independently. A hosted cutover or restore of a live database needs separate approval.

## Release checks

- Check `GET /` for process liveness, set the Render readiness path to `/health/ready` for a database ping, and check `GET /api/laundries/active` for the applied schema. Inspect `/api/docs/` on the same origin.
- Load and refresh a nested customer, owner, driver and admin route. Check login, CORS, notifications, order placement, dispatch, delivery and payment reconciliation using approved test identities.
- Verify the actual reverse proxy chain and rate limiting across clients. Set `TRUSTED_PROXY_CIDRS` only to verified ingress IPs or CIDR ranges that overwrite forwarding headers. An empty setting uses the immediate peer address. Memory-backed limits are per process.
- Confirm logs omit secrets, database URLs and bearer tokens. Store production values in host secret settings. Validate backups, rollback procedure and migration permissions in staging.
- Run the GitHub Actions workflow on a Linux runner. It installs both lockfiles, validates and generates Prisma, runs Jest, builds Vite, and exercises Compose plus migrations and the cross-role regression on a disposable runner.

Local Docker settings and core verification commands are documented in [QUICK_START.md](QUICK_START.md).
