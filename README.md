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

Architecture foundation complete through ADR-008. The minimal API and web workspaces are scaffolded, and the canonical broker observations plus deterministic mock adapter are implemented. Portfolio reconciliation and persistence are next.

## Local development

Prerequisites:

- Node.js 24
- npm 11 or later

Install dependencies and verify the complete workspace:

```bash
npm install
npm run verify
```

Run the applications in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

The API listens on `http://127.0.0.1:3000` by default and exposes `GET /health`. Vite prints the web application URL when it starts.

PostgreSQL and Prisma will be added with the persistence-backed portion of the first vertical slice, when a concrete schema and repository behavior exist to validate.
