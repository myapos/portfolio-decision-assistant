# Initial Implementation Plan

## Purpose

The first implementation should validate the accepted architectural boundaries with the smallest useful end-to-end portfolio flow. It should not attempt to establish every future module or infrastructure concern in advance.

```text
Mock broker
    -> canonical positions
    -> portfolio use case
    -> repository contract
    -> Prisma / PostgreSQL
    -> Fastify endpoint / OpenAPI
    -> generated TypeScript client
    -> TanStack Query
    -> React portfolio view
```

No real broker credentials, background synchronization, trading behavior, alerts, or historical analytics are part of this slice.

## Resolved contract decisions

[ADR-008](adr/008-canonical-models-api-contracts-snapshot-coherence.md) resolves the implementation-facing contract questions identified during planning:

1. Exact financial values cross JSON/OpenAPI boundaries as validated decimal strings.
2. Broker-owned canonical observations are distinct from portfolio-owned current state and historical models.
3. TypeBox Fastify route schemas are the authored HTTP schema source; `@fastify/swagger` generates OpenAPI and Orval generates the frontend client, TanStack Query integration, and Zod schemas where needed.
4. Standard snapshots require an explicit coherent valuation input set and retain per-input freshness/as-of metadata. Snapshot implementation remains deferred from this slice, but its eligibility semantics are no longer undefined.

## IBKR discovery outcome

The IBKR discovery spike is recorded in
[`docs/integrations/ibkr-api-discovery.md`](integrations/ibkr-api-discovery.md).
It changes the sequencing, not the scope, of the mock vertical slice:

- Accounts and positions are the initial candidate broker core, not a universal
  contract proven across providers.
- The mock scenarios should reflect documented IBKR precision, missing-data,
  freshness, partial-failure, and absence semantics without exposing IBKR DTOs.
- The initial product target is scheduled portfolio synchronization suitable
  for monitoring and decision support, not a continuously connected broker
  feed.
- Flex Web Service is the first production IBKR ingestion candidate because it
  best fits unattended, read-only, hosted synchronization. Its report coverage,
  as-of semantics, corrections, and freshness require a focused proof of
  concept after the mock slice.
- CPGW Web API is the preferred empirical path for validating current account
  and position response semantics, but not a hosted production deployment.
- A production IBKR adapter remains deferred. Selecting Flex, a user-local
  connector, operated gateways, third-party OAuth, or a different target
  audience requires an explicit architecture decision when the evidence is
  available.

## Slice scope

Implementation status:

- [x] Workspace foundation
- [x] Canonical position contract and mock broker
- [x] Portfolio synchronization use case
- [x] Read API and OpenAPI contract
- [x] Generated client and portfolio view
- [ ] Authentication and authorization foundation

### 1. Workspace foundation

- Establish the monorepo workspace and shared TypeScript/tooling configuration with the minimum scripts needed to build, test, lint, and type-check both applications.
- Create `apps/api` and `apps/web` as separate applications without introducing a generalized internal package architecture prematurely.

### 2. Canonical position contract and mock broker

- Define the minimal broker account and position data required by the slice.
- Represent quantities, prices, and monetary values exactly.
- Model unavailable values distinctly from zero and include only provenance needed by the displayed values.
- Implement a deterministic read-only mock broker adapter returning canonical normalized data.
- Add contract tests covering precision and missing-data behavior.

### 3. Portfolio synchronization use case

- Add the local PostgreSQL development path, Prisma schema, and migration workflow when the first persistence model exists.
- Add a portfolio-owned repository contract and Prisma implementation.
- Implement one explicit application use case that obtains mock positions and reconciles them idempotently into current portfolio state.
- Scope the database transaction to the valid positions resource update and its freshness metadata.
- Add tests proving repeated equivalent synchronization does not duplicate data and failures do not replace prior valid state.

### 4. Read API and contract

- Expose the persisted portfolio positions through a small Fastify route adapter.
- Keep the application use case callable without Fastify.
- Validate request and response boundaries and generate the OpenAPI contract from the selected source of truth.
- Return freshness and unavailable-value semantics needed by the UI.

### 5. Generated client and portfolio view

- Generate the frontend TypeScript client from OpenAPI.
- Fetch positions through TanStack Query without copying server state into Zustand.
- Render a small accessible positions view with loading, empty, error, stale, unavailable, and success states supported by the API.
- Use semantic design tokens and verify system, light, and dark themes.

### 6. Authentication and authorization foundation

- Keep the unauthenticated mock vertical slice bound to loopback interfaces
  only until this step is complete.
- Add the user, session, and account-ownership model required by ADR-003.
- Enforce authentication and portfolio/broker-account authorization at the
  backend boundary.
- Establish the strong-authentication and 2FA path without weakening the
  server-side security model.
- Add API security contracts and tests for unauthenticated, unauthorized, and
  authorized access.
- Complete this step before remote deployment, persistent real broker
  credentials, or access to real financial data.

## Verification

The slice is complete when:

- Domain and application tests run without starting Fastify.
- Mock normalization and exact-decimal behavior have boundary tests.
- Repeating synchronization produces the same canonical state.
- A failed refresh preserves the previous valid positions and exposes stale/failure freshness accurately.
- Prisma remains confined to infrastructure code and Fastify remains confined to transport/composition code.
- The generated client is derived from the checked API contract and the frontend imports no backend internals.
- The positions view is keyboard-accessible, theme-safe, and does not communicate financial state through color alone.
- Repository build, type-check, lint, and test commands pass from a clean checkout with documented prerequisites.

## Explicitly deferred

- Interactive Brokers authentication or API access
- Persistent broker credential storage
- Transactions, balances, and price capabilities beyond what the slice requires
- Historical snapshots and performance analytics
- Background jobs, queues, retries, and scheduling infrastructure
- Alerts, notifications, allocation analysis, and rebalancing recommendations
- Trading or any other write-capable broker operation
- Micro-frontends and advanced deployment infrastructure

Authentication is sequenced as its own step after the local mock frontend
slice; it is not deferred beyond remote deployment or real broker integration.

## Architecture feedback

During implementation, record evidence where the slice makes an ADR assumption difficult to maintain. Do not add abstraction merely to preserve an untested design. Use the architecture-decision review workflow when evidence suggests a material change.
