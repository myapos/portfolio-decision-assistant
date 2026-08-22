# Portfolio Decision Assistant

A read-only, broker-agnostic portfolio monitoring and decision-support platform focused on portfolio analysis, allocation, rebalancing, and investment insights.

## Goals

- Aggregate portfolio data from multiple brokers.
- Normalize broker-specific data behind a common domain model.
- Track portfolio allocation and historical state.
- Support rebalancing and contribution decisions.
- Provide rule-based alerts and investment insights.
- Serve as a practical system-design and architecture project.

The project is also a Staff-level engineering learning environment. Architectural choices should be evidence-driven, incremental, and documented when their trade-offs are significant.

## Architecture

The system is a modular monolith with separately deployable frontend and backend applications in one repository:

- Node.js, TypeScript, and Fastify backend
- PostgreSQL with Prisma behind repository contracts
- React 19 TypeScript SPA
- REST, OpenAPI, and a generated TypeScript client
- Broker adapters that expose canonical application models

Broker access is read-only. Trading, order execution, withdrawals, money movement, and other write-capable broker operations are outside the accepted architecture.

See [the architecture overview](docs/architecture.md), [engineering principles](docs/engineering-principles.md), and [ADRs](docs/adr/) for the authoritative detail and rationale.

## Current status

Architecture foundation complete through ADR-008. The minimal API and web workspaces are scaffolded. Canonical broker observations, the deterministic mock adapter, idempotent portfolio position synchronization, and the Prisma/PostgreSQL persistence boundary are implemented. The read API and generated OpenAPI contract are next.

## Local development

Prerequisites:

- Node.js 24
- npm 11 or later

Install dependencies and verify the complete workspace:

```bash
npm install
npm run verify
```

Start the local PostgreSQL service and apply migrations:

```bash
docker compose up -d postgres
cp .env.example .env
npm run db:deploy --workspace @portfolio-decision-assistant/api
```

The checked local defaults are development-only credentials. Override
`DATABASE_URL` outside local development.

Run the applications in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

The API listens on `http://127.0.0.1:3000` by default and exposes `GET /health`. Vite prints the web application URL when it starts.

The regular test suite skips PostgreSQL integration tests when `DATABASE_URL`
is absent. With the local database running, include them with:

```bash
DATABASE_URL=postgresql://portfolio:portfolio@127.0.0.1:5432/portfolio npm run test --workspace @portfolio-decision-assistant/api
```
