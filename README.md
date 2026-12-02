# PressGo — Smart Laundry Aggregation Platform

PressGo is a full-stack laundry aggregation platform that connects customers, laundry owners, drivers, and administrators through one API shared by the web platform and two Flutter apps. It combines order management, service discovery, delivery dispatch, role-based dashboards, and operational tooling into one practical workflow.

## Overview

PressGo is designed as an engineering portfolio project with a production-style structure:

- Express.js REST API backend
- PostgreSQL database with Prisma ORM
- React + Vite frontend
- JWT authentication and role-based access control
- Swagger API documentation
- Jest and Supertest backend testing
- Docker-based local development
- GitHub Actions CI

## Features

### Customer

- Browse active laundries
- View laundry services
- Build and place orders
- Track orders through workflow stages
- Edit contact details, cancel a pickup before collection, and review completed orders

### Laundry Owner

- Switch among owned shops and manage shop profiles
- Manage services
- Process orders using a workflow / Kanban board
- View revenue visibility

### Driver

- View active assignments and delivery history
- Mark orders as picked up
- Mark orders as delivered

### Admin

- Dashboard analytics
- User management
- Shop management
- Record payments and refunds, reconcile commissions and moderate reviews
- Delivery dispatch management

### Platform

- Notifications
- Order timeline and status history
- Payment tracking
- Reviews
- Swagger API documentation
- Automated backend tests
- Docker support

## Tech Stack

### Frontend

- React
- Vite
- Tailwind CSS
- Axios
- React Router

### Backend

- Node.js
- Express.js
- Prisma ORM
- PostgreSQL
- JWT Authentication
- Zod Validation

### Tools

- Docker
- GitHub Actions
- Jest
- Supertest
- Swagger

## Architecture

```txt
Frontend
   ↓
REST API
   ↓
Express Controllers
   ↓
Prisma ORM
   ↓
PostgreSQL
```

## Project Structure

```txt
PressGo/
├── backend/
│   ├── prisma/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middlewares/
│   │   ├── routes/
│   │   ├── validations/
│   │   └── server.js
│   ├── tests/
│   ├── Dockerfile
│   └── package.json
├── web/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   └── utils/
│   └── package.json
├── mobile/
│   ├── customer_app/
│   ├── driver_app/
│   └── pressgo_mobile/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── package.json
└── README.md
```

## Local development

Use Node 24. Install backend and web dependencies from their respective lockfiles. Configure a dedicated PostgreSQL database, set a private signing secret, and generate Prisma Client before starting the API. See [the quick start](QUICK_START.md) for exact commands, the disposable demo setup and Docker instructions.

From the repository root:

```bash
npm run backend:dev
npm run web:dev
npm run backend:test
npm run web:build
```

Initialize the first administrator using the operator command in the deployment guide. Public registration creates customer accounts. Admins assign operational roles. Demo accounts are available only when an operator explicitly seeds a disposable database with a locally supplied password.

## API Documentation

Swagger UI is available at:

- `http://localhost:5050/api/docs`

## Testing

Run backend tests with:

```bash
cd backend
npm test
```

## Deployment and project status

- [Mobile setup and verification](mobile/README.md) for the customer and driver apps.
- [Deployment guide](DEPLOYMENT.md) for Vercel, Render and Neon.
- [Project status](PROJECT_STATUS.md) for verified capabilities, limitations and manual testing.
- [Roadmap](ROADMAP.md) for acceptance criteria, including the gate for Flutter development.
- [Engineering instructions](AGENTS.md) for repository conventions.

## Future Improvements

- Online payment gateway integration
- Maps / GPS delivery tracking
- WebSocket real-time updates
- Cloud deployment
- Advanced analytics

## Notes

PressGo is currently focused on solid local development workflows, clear API structure, role-based operations, and portfolio-grade full-stack engineering practices. The next phase is production deployment and deeper operational refinement.
