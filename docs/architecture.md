# Architecture

## Overview

Portfolio Decision Assistant is a broker-agnostic platform for monitoring investment portfolios and supporting portfolio decisions.

The system should integrate with external brokers while keeping broker-specific concepts and APIs isolated from the core portfolio domain.

The initial product is read-only. Write-capable broker operations require a new security and architecture decision.

## System shape

The backend is a modular monolith. The frontend and backend are separate applications and deployment boundaries in the same repository.

```text
React SPA
    |
    | REST / OpenAPI
    v
Fastify API
    |
    v
Application use cases and cross-module orchestration
    |
    +--> Broker integrations
    +--> Portfolio modules
    +--> Other business modules
    |
    v
Repository contracts
    |
    v
Prisma / PostgreSQL
```

The selected stack is:

- Node.js, TypeScript, and Fastify
- PostgreSQL and Prisma
- React 19, TanStack Query, Zustand, and Tailwind CSS v4
- REST, OpenAPI, and a generated TypeScript client

The ADRs remain authoritative for the decisions and their trade-offs.

## Architectural style

The backend is a modular monolith that selectively applies ports-and-adapters
(hexagonal architecture) at meaningful external boundaries. Application and
domain code define the contracts they need, while transport, persistence, and
broker-specific implementations adapt external systems to those contracts.

Examples include:

- Repository ports implemented by Prisma/PostgreSQL adapters
- Broker ports implemented by mock or provider-specific adapters
- Fastify routes acting as HTTP transport adapters for application use cases

This is not a requirement to create an interface around every class. Ports are
introduced only where they protect a real boundary, ownership rule, or
replaceable external concern.

## Core capabilities

The platform is expected to evolve around the following capabilities:

- Broker account integration
- Portfolio and position aggregation
- Broker-independent data normalization
- Portfolio allocation analysis
- Historical portfolio tracking
- Rebalancing and contribution support
- Rule-based alerts and insights

## Architectural principles

### Broker independence

Core portfolio logic should not depend directly on a specific broker API.

Broker integrations should act as boundaries between external broker systems and the internal domain model.

Provider DTOs and provider-specific errors remain inside their integration. Public adapters return canonical application models through a small mandatory core and supported capability interfaces.

### Data correctness

Brokers remain authoritative for broker-owned financial facts. The application owns its configuration and preserves normalized current state and immutable historical snapshots.

Financial values requiring exact decimal precision must not use binary floating-point arithmetic. Missing data must remain distinguishable from a known zero, and provenance must be retained where correctness or interpretation requires it.

Exact financial values cross the JSON API boundary as validated decimal strings. Canonical broker observations and portfolio-owned state are separate contracts with different ownership and lifecycles.

### Synchronization

Synchronization is idempotent and resource-aware. Independent resources may succeed or fail separately, previously valid state is retained on failure, and freshness is tracked per resource. Absence from one broker response is not sufficient evidence for destructive deletion.

Historical snapshots are created only from an explicitly defined coherent valuation input set and retain the effective freshness/as-of metadata of those inputs.

### Explicit architectural decisions

Significant architectural decisions and their trade-offs should be documented as Architecture Decision Records (ADRs).

### Incremental architecture

The architecture should evolve in response to real requirements.

Infrastructure and architectural complexity should not be introduced before the problem requiring it exists.

### Clear domain boundaries

Portfolio analysis and decision logic should remain separate from external integrations and infrastructure concerns.

## Current state

Architecture decisions are accepted through ADR-008. The workspace foundation,
canonical broker observations and deterministic mock adapter, and idempotent
portfolio position synchronization with Prisma/PostgreSQL persistence are
implemented. The positions read API, generated OpenAPI contract, generated
frontend client and Zod schemas, TanStack Query integration, and accessible
portfolio view are also implemented. Authentication and account-ownership
authorization are next.

Until the dedicated authentication and authorization step is complete, the
mock portfolio API is restricted to loopback interfaces and must not be used
with real financial data or exposed remotely. ADR-003 remains authoritative;
authentication and account-ownership authorization are required before remote
deployment or real broker integration.

The second real broker integration will be an important test of whether the canonical models, capability interfaces, normalization, and reconciliation behavior are genuinely broker-independent.
