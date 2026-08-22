# ADR-008: Canonical Models, API Contracts, and Snapshot Coherence

## Status

Accepted

## Context

ADR-002, ADR-005, ADR-006, and ADR-007 establish OpenAPI contracts, exact financial precision, canonical broker normalization, portfolio persistence, generated frontend clients, and immutable historical snapshots.

Implementation planning exposed four connected questions:

1. How exact decimals cross the JSON/OpenAPI boundary without becoming binary floating-point values.
2. Whether a broker adapter's canonical models are also portfolio domain and persistence models.
3. Which artifact owns API schemas and how validation, OpenAPI, frontend types, and runtime schemas remain aligned.
4. Whether a snapshot may be created from partially synchronized resources with different freshness.

Leaving these decisions implicit would create risks at multiple boundaries:

- Loss of financial precision in JSON clients
- Prisma types leaking into domain or API code
- Broker integration contracts becoming accidental portfolio entities
- Independently authored schemas drifting from one another
- Historical snapshots implying a coherent valuation when their inputs were stale or incomplete

The questions share one concern: preserving financial meaning as data crosses integration, domain, persistence, transport, and historical boundaries.

## Decision

### Exact decimals inside the backend

Domain and application code will use a project-owned exact-decimal abstraction or value object. It must not expose Prisma's `Decimal` type outside persistence infrastructure.

Boundary adapters are responsible for conversion:

```text
Broker decimal representation
    -> validated project decimal
    -> application/domain behavior
    -> Prisma Decimal in persistence adapter
```

The exact decimal library will be selected during implementation. The architectural requirement is exact base-10 behavior and independence from Prisma, not a particular package.

### Decimal representation over JSON and OpenAPI

Financial values requiring exact precision will be represented in API request and response bodies as decimal strings, not JSON numbers.

Examples:

```json
{
  "quantity": "12.625934",
  "price": "127.883741",
  "marketValue": null
}
```

Decimal strings will:

- Use base-10 notation
- Exclude grouping separators and currency symbols
- Avoid exponent notation in canonical API output
- Be validated against field-appropriate sign, precision, and scale constraints
- Use `null` only when the field is explicitly unavailable according to its API contract

API output should use a canonical plain-decimal representation. Scale is a field semantic and must not be inferred from display formatting. A known zero remains a decimal string such as `"0"`; it is not represented as `null`.

Generated frontend types therefore retain exact financial values as strings at the transport boundary. Frontend code may parse them into an approved decimal abstraction when exact arithmetic is required, but must not convert them to JavaScript `number` for financial calculation.

Display formatting is separate from transport precision and follows explicit presentation rules.

### Canonical model ownership

“Canonical” describes broker-independent semantics at a particular boundary; it does not mean one universal model shared across all layers.

The broker module owns canonical integration observations such as normalized broker accounts and positions. These contracts describe what the broker reported or what the integration reliably derived, including provider identifiers, observation time, availability, and relevant provenance.

The portfolio module owns portfolio current-state entities, reconciliation rules, repository contracts, and historical representations.

```text
Provider DTO
    -> broker-owned canonical observation
    -> portfolio application contract / reconciliation
    -> portfolio-owned current state
    -> API representation or historical snapshot
```

Broker observations and portfolio entities may share small project-owned value types where semantics are truly identical, such as currency codes or exact decimals. They must not share a type merely because their fields currently look similar.

The normalized observation is a boundary message with an observation lifecycle. It is not a competing authoritative persisted copy and is not automatically a portfolio aggregate or API DTO.

Cross-module orchestration passes broker observations to the portfolio module through explicit public contracts. The portfolio module decides how those observations affect its owned state.

### API schema source of truth

The backend's Fastify route boundary schemas are the authored source of truth for the HTTP API contract.

The initial implementation will use TypeBox JSON Schemas with Fastify's TypeBox type provider because they provide:

- Runtime request and response validation/serialization at the HTTP boundary
- TypeScript inference for transport adapters
- JSON Schema input compatible with Fastify
- Direct OpenAPI generation without a parallel handwritten schema

The generation flow is:

```text
TypeBox route schemas
    -> Fastify validation and serialization
    -> @fastify/swagger OpenAPI generation
    -> checked OpenAPI artifact
    -> Orval generated TypeScript client
    -> TanStack Query integration and generated Zod schemas where runtime validation is warranted
```

Application and domain types remain independent of TypeBox. API adapters map between application results and transport representations, including exact-decimal string serialization.

The OpenAPI artifact is generated, not independently edited. CI will regenerate it and fail when the checked artifact or generated client is stale.

Frontend runtime schemas should be generated from OpenAPI when needed. The frontend must not maintain a second handwritten representation of the same API payload merely to validate it again.

Orval is selected for the initial generated client because it supports OpenAPI-generated TypeScript clients, TanStack Query integration, and generated Zod schemas. Its use remains a frontend build-time implementation detail; the stable boundary is OpenAPI.

### Snapshot coherence

A standard historical portfolio snapshot must represent a coherent valuation, not merely whatever resources happened to be available when a sync run ended.

Each snapshot-producing workflow will define a required valuation input set. For example, a valued-position snapshot may require:

- Positions
- The prices used to value those positions
- Relevant cash balances
- Required FX rates

Transaction history is not automatically a required valuation input merely because it belongs to the same synchronization run.

A snapshot may be created only when every required input:

- Is supported for the portfolio being valued
- Has a previously validated value
- Satisfies the workflow's explicit freshness policy
- Has not failed in a way that makes the proposed valuation misleading

Inputs do not need identical timestamps. The snapshot must retain:

- Its capture time
- Its valuation/as-of time or policy
- The effective as-of or last-successful time of each required resource
- Relevant provenance and unavailable-value semantics

The acceptable age and time skew are business policies selected for the snapshot workflow, not hidden constants in persistence code.

If the required input set is not coherent, the system will not create a standard snapshot. The synchronization run should record that snapshot creation was skipped and why. It must not create a normal-looking partial snapshot or silently substitute zeroes.

A future explicitly modeled partial or estimated snapshot would require distinct semantics visible to consumers; it must not reuse the standard snapshot contract.

## Alternatives Considered

### JSON numbers for financial API values

JSON numbers are convenient for clients but commonly become IEEE-754 binary floating-point values. This risks precision loss and conflicts with ADR-005. Rejected for exact financial values.

Integer minor units were also rejected as a universal wire representation because prices, quantities, and FX rates can require precision unrelated to a currency's standard minor unit.

### Prisma Decimal throughout the backend

This would reduce conversion code but make application and domain behavior depend on a persistence implementation, contradicting ADR-005. Rejected.

### One canonical model for integration, domain, persistence, and API

A universal model appears simpler initially but combines different ownership, lifecycle, and trust semantics. Provider observations, reconciled portfolio state, stored records, and public API resources change for different reasons. Rejected.

### OpenAPI-first handwritten contract

Writing OpenAPI first could provide a strong language-independent contract, then generate server and client types. It would, however, require integrating generated server schemas or maintaining additional mapping around Fastify validation. For the current single TypeScript backend, route-schema-first generation is simpler while preserving OpenAPI as the external artifact.

Reconsider OpenAPI-first if independent API governance, multiple server implementations, or contract-first organizational ownership emerges.

### Zod-first backend route schemas

Fastify supports a Zod type provider, and this would align the schema library name across backend and frontend. TypeBox is preferred because JSON Schema is its native representation and is the direct input to Fastify validation and OpenAPI generation. Generated frontend Zod schemas retain runtime validation without requiring Zod to become the backend contract source.

Reconsider if TypeBox-to-OpenAPI limitations appear in real contracts or if shared transformation semantics make Zod materially simpler.

### Snapshot after every partial synchronization

This maximizes historical data points but can create valuations from mismatched or stale inputs and present them as comparable history. Rejected for standard snapshots.

### Require every broker resource before a snapshot

This is simple but unnecessarily couples valuation to unrelated resources such as transaction history. Rejected in favor of a workflow-specific valuation input set.

## Trade-offs

The decision adds explicit mapping between broker observations, portfolio state, persistence records, and API DTOs. It also requires decimal serialization and snapshot eligibility checks.

In return, it provides:

- Exact financial values across storage, backend, OpenAPI, and frontend boundaries
- Clear module ownership and lifecycle semantics
- No Prisma dependency in domain/application code
- One authored API schema with generated downstream artifacts
- Historical snapshots whose valuation quality is explicit and defensible
- A clear place to detect stale generated contracts in CI

TypeBox and Orval add build-time dependencies. They do not become domain architecture, and they can be replaced while preserving the OpenAPI boundary.

## Consequences

- Exact financial API fields are decimal strings with field-specific validation.
- Domain/application decimal behavior uses a project-owned abstraction, with Prisma conversion confined to infrastructure.
- Broker canonical observations and portfolio canonical state are separate public contracts with explicit ownership.
- TypeBox Fastify route schemas own HTTP validation and generate OpenAPI through `@fastify/swagger`.
- Orval generates the initial frontend client, TanStack Query integration, and runtime Zod schemas where needed.
- Generated OpenAPI and client artifacts are checked for drift in CI.
- Standard snapshots require a coherent, explicitly defined valuation input set and retain input freshness/as-of metadata.
- Snapshot creation is skipped explicitly when required inputs are not coherent.
- ADR-002, ADR-005, ADR-006, and ADR-007 remain accepted and are clarified rather than superseded.
