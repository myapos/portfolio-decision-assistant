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

Architecture foundation complete through ADR-008. Application implementation has not started.
