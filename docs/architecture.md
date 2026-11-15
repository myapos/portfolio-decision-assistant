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

## Identity and authorization boundary

Auth0 is the initial managed identity provider, as established by
[ADR-009](adr/009-auth0-user-identity.md). It authenticates users, but the
Fastify backend remains the trusted authorization boundary.

```mermaid
flowchart TB
  subgraph browser["Browser"]
    user["User"] --> spa["React SPA"]
    authAdapter["Auth0 frontend adapter"]
    spa --> authAdapter
  end

  authAdapter <-->|"OpenID Connect"| auth0["Auth0"]
  authAdapter -->|"HTTPS + access token"| route["Fastify protected route"]

  subgraph backend["Backend trusted boundary"]
    route --> verifier["Token verifier port"]
    verifier --> auth0Adapter["Auth0 verification adapter"]
    auth0Adapter --> principal["Authenticated principal\napplication user ID"]
    principal --> usecase["Application use case"]
    usecase --> ownership["PortfolioAccountAccess port"]
    ownership --> repository["Prisma account-access adapter"]
  end

  auth0 -.->|"Issuer metadata and signing keys"| auth0Adapter
  repository --> db[("PostgreSQL")]
```

The provider subject from a validated Auth0 token is stored only as an external
identity mapping to an application-owned user ID. Portfolios, broker accounts,
and broker credentials reference that internal ID. Auth0-specific SDKs, token
claims, and errors stay in the frontend authentication adapter and backend HTTP
verification adapter; domain and application code receive only the
application-owned authenticated principal.

Authentication and authorization are deliberately separate: a valid token
identifies a user, while application use cases decide whether that user owns or
may access a resource. Auth0 does not own portfolio authorization rules, and
Auth0 metadata, Organizations, Actions, or roles are not the source of truth
for core ownership. This containment makes a future provider replacement a
bounded adapter and identity-linking migration rather than a portfolio-data
migration.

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

Architecture decisions are accepted through ADR-018. The workspace foundation,
canonical broker observations and deterministic mock adapter, and idempotent
portfolio position synchronization with Prisma/PostgreSQL persistence are
implemented. The positions read API, generated OpenAPI contract, generated
frontend client and Zod schemas, TanStack Query integration, and accessible
portfolio view, Auth0 authentication boundary, external-identity mapping, and
application-owned account authorization are also implemented.

Authentication and authorization Step 6 is complete. The Auth0 tenant and 2FA
policy, backend account authorization, memory-only SPA token cache, logout, and
session restoration on the trusted local HTTPS development origin have been
verified.

The mock portfolio API remains restricted to loopback interfaces until a
production Auth0 tenant, 2FA policy, HTTPS, and deployment configuration have
been verified. ADR-003 remains authoritative; completing the code boundary does
not by itself authorize remote deployment or use of real financial data.

ADR-011 selects the personal-use IBKR access topology:

```text
React SPA -> Fastify backend -> local CPGW -> IBKR Web API
                         \\-> Flex Web Service (delayed fallback)
```

The backend exposes account-authorized canonical CPGW connection health without
forwarding provider responses. The route is part of every API composition, while
the frontend enables it through explicit broker-connection configuration. The
backend also requires the requested portfolio provider to be explicitly
associated with IBKR; frontend configuration is not treated as authorization.
CPGW remains loopback-only and requires the user to sign in on IBKR's page. The
application never collects IBKR credentials. Third-party
OAuth is outside the active roadmap unless the product later qualifies for
IBKR's business and compliance onboarding.

ADR-012 selects application-layer AES-256-GCM for persisted broker secrets,
with versioned key material injected outside PostgreSQL. The initial
provider-owned implementation registers, atomically replaces, and disconnects
a user's IBKR Flex credential while keeping plaintext and encryption keys out
of persistence, arguments, API responses, audits, and diagnostics. An opt-in
single-process scheduler synchronizes registered owners sequentially with
bounded canonical-error retries and overlap prevention. Cross-module scheduled
orchestration uses public broker and portfolio contracts.

The second real broker integration will be an important test of whether the canonical models, capability interfaces, normalization, and reconciliation behavior are genuinely broker-independent.

ADR-013 and ADR-014 add current cross-currency valuation with independently
fresh position and cash resources. Alpaca paper account cash and IBKR Client
Portal per-currency ledger cash are normalized behind an optional read-only
capability. Position and cash freshness remain separate, while the UI discloses
their subtotals, combined estimated value, applied reference rates, and any
unavailable or retained inputs.

ADR-015 adds application-owned asset-class targets and instrument
classification overrides. Allocation reuses the accepted combined valuation,
keeps configuration separate from broker-owned state, and exposes exact signed
drift plus classification, freshness, time-skew, and concentration limitations.

ADR-016 adds ephemeral, read-only contribution recommendations. A hypothetical
amount in the reporting currency is distributed proportionally across positive
post-contribution asset-class shortfalls using exact decimals and explicit
rounding. The result discloses its valuation time, inherited warnings, and the
absence of instrument, account, fee, tax, and execution behavior.

ADR-017 adds ephemeral, read-only rebalancing guidance. It compares current
asset-class values with target values at the current portfolio total, exposes
increase, decrease, or hold differences, and remains unavailable when
unclassified holdings prevent a complete calculation. It does not select
instruments or accounts and never prepares or places orders.

ADR-018 adds optional read-only transaction observations, immutable coherent
valuation snapshots, and exact-decimal Modified Dietz returns. Deposits and
withdrawals are time-weighted external cash flows; trades, dividends, and fees
remain internal portfolio effects. Returns disclose their inputs and
limitations and are unavailable without two comparable coherent snapshots.
