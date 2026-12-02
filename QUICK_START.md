# PressGo quick start

Use Node 24 and PostgreSQL. Run backend commands from `backend/` so Prisma uses its checked-in config. Start with a new local database that you control. Keep existing development and production data separate from demos and tests.

## Local services

1. Install dependencies with `npm ci` in both `backend/` and `web/`.
2. For a fresh checkout, copy each package’s `.env.example` to `.env`. Preserve any existing local settings. Set the backend database URL to the intended database and supply a private signing secret. Set the web API URL to the API origin followed by `/api`.
3. From `backend/`, run `npx prisma generate` and, on the new local database, `npx prisma migrate deploy`.
4. From separate terminals at the repository root run `npm run backend:dev` and `npm run web:dev`. The default frontend is [localhost:5173](http://localhost:5173). The API health response and Swagger UI are at [localhost:5050](http://localhost:5050/) and [the API docs](http://localhost:5050/api/docs/).

## Disposable demos

For a newly migrated disposable demo database only, supply `DEMO_PASSWORD` privately in your shell or ignored backend environment file. Use at least 12 characters. From `backend/` run `ALLOW_DEMO_SEED=true npx prisma db seed`. Production mode rejects the seed. Repeated runs preserve existing records and passwords.

| Role | Demo login |
| --- | --- |
| Customer | kithsiri@pressgo.com |
| Laundry owner | owner@freshwash.com |
| Driver | driver@pressgo.com |
| Admin | admin@pressgo.com |

Older installations may contain demo credentials from the original seed. Keep those databases local and handle credential rotation separately.

## Local Docker

Set `POSTGRES_PASSWORD` and `JWT_SECRET` privately in the environment or an ignored root `.env`. Use a URL-safe database password because Compose interpolates it into a connection URI. When attaching an existing local volume, use its existing database credentials. Keep the same Compose project name to retain its named volume.

```bash
docker compose config --quiet
docker compose up -d --build
docker compose exec backend ./node_modules/.bin/prisma migrate deploy
```

Run the migration command only against the intended local database. PostgreSQL listens on loopback port 5433 and the API on 5050. Backend source changes hot reload. Rebuild after changing dependencies, Prisma schema or migrations. Run the Vite dev server separately.

## Verification

```bash
npm run backend:test
npm --prefix web test
npm run web:build
```

The Jest bootstrap supplies a random signing key and an unreachable database address. For the separate database-backed workflow check, create a **new empty database** whose name ends in `_test` and set `PRESSGO_TEST_DATABASE_URL` to its URL. From `backend/` run:

```bash
: "${PRESSGO_TEST_DATABASE_URL:?Set the disposable test database URL first}"
DIRECT_DATABASE_URL="$PRESSGO_TEST_DATABASE_URL" DATABASE_URL="$PRESSGO_TEST_DATABASE_URL" npx prisma migrate deploy
NODE_ENV=test node tests/isolated-workflow.mjs
```

The workflow checks for empty application tables, runs the demo seed twice, verifies identities and exercises the four roles through HTTP. It leaves the test records for inspection. Use a new disposable database for another run.

See [the project status](PROJECT_STATUS.md) for manual checks and [the deployment guide](DEPLOYMENT.md) for release configuration.
