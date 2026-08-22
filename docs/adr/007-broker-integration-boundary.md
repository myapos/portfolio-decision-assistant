# ADR-007: Broker Integration Boundary

## Status

Accepted

Clarified by [ADR-008](008-canonical-models-api-contracts-snapshot-coherence.md) for the distinction between canonical broker observations and portfolio-owned state.

## Context

Portfolio Decision Assistant is designed to integrate with multiple brokers while keeping broker-specific concepts isolated from the rest of the application.

Different brokers may expose different:

- Authentication mechanisms
- API structures
- Resource models
- Field names
- Identifiers
- Capabilities
- Error semantics
- Synchronization behavior
- Data completeness guarantees

The application must therefore provide a stable broker-independent integration boundary.

The rest of the system should not depend on broker-specific DTOs, endpoint names, error codes, or capability assumptions.

The broker integration architecture should remain simple enough for the initial implementation while allowing additional brokers to be introduced without forcing large changes to the canonical portfolio domain.

## Decision

Broker integrations will use:

- A small mandatory `BrokerAdapter` core
- Composable capability interfaces
- Optional meaningful capability combinations
- Canonical application models at the public adapter boundary
- Broker-specific DTOs and normalization logic contained inside each integration
- Generic reconciliation where broker-independent semantics exist
- Broker-specific reconciliation handling only where required
- Idempotent synchronization
- Resource-aware partial synchronization
- Explicit capability and freshness metadata
- A canonical broker error taxonomy

The high-level architecture is:

```text
External Broker API
        |
        v
Broker-specific Client
        |
        v
Broker Adapter
        |
        +--> Broker-specific DTO handling
        |
        +--> Normalization / Mapping
        |
        +--> Broker-specific error translation
        |
        v
Canonical Application Model
        |
        v
Generic Reconciliation
        |
        v
Application Persistence
```

Broker-specific concepts must not leak beyond the broker integration boundary unless explicitly modeled as part of the canonical application domain.

## Broker Adapter Core

All broker integrations will implement a small common `BrokerAdapter` interface representing the minimum functionality required for the application.

Conceptually:

```ts
interface BrokerAdapter {
  getAccounts(): Promise<BrokerAccount[]>;
  getPositions(accountId: string): Promise<Position[]>;
}
```

The exact mandatory capability set will be validated against the requirements of the first real broker integration.

The base interface should remain intentionally small.

Capabilities that are not universally supported should not be added to the mandatory interface solely for convenience.

## Composable Capabilities

Broker-specific functionality beyond the mandatory core will be modeled through composable capability interfaces.

For example:

```ts
interface TransactionsCapability {
  getTransactions(accountId: string): Promise<Transaction[]>;
}

interface BalancesCapability {
  getBalances(accountId: string): Promise<Balance[]>;
}

interface PricesCapability {
  getPrices(instrumentIds: string[]): Promise<Price[]>;
}
```

A broker implements only the capabilities it actually supports.

For example:

```ts
class ExampleBrokerAdapter
  implements BrokerAdapter, TransactionsCapability, BalancesCapability {
  // ...
}
```

This avoids requiring brokers to provide meaningless implementations for unsupported operations.

## Capability Combinations

Higher-level interfaces may combine capabilities when a combination represents a meaningful and recurring broker profile.

For example:

```ts
interface FullPortfolioBroker
  extends
    BrokerAdapter,
    TransactionsCapability,
    BalancesCapability,
    PricesCapability {}
```

Such combinations are convenience abstractions rather than requirements.

They should only be introduced when repeated use demonstrates that the combination is useful.

The architecture should avoid defining large numbers of speculative capability interfaces before real broker requirements exist.

## Capability Modeling

Capabilities are first-class application concepts.

The application must be able to determine which normalized features a broker supports without relying on broker-specific implementation details.

Conceptually:

```ts
type BrokerCapabilities = {
  positions: boolean;
  transactions: boolean;
  balances: boolean;
  prices: boolean;
};
```

The exact representation may evolve during implementation.

Capabilities should use canonical application terminology rather than broker-specific endpoint or feature names.

For example:

```text
GOOD

transactions
balances
positions
prices
```

rather than:

```text
IBKR_PORTFOLIO_ENDPOINT_X
BROKER_Y_LEDGER_MODE
```

Capabilities allow the application and UI to adapt explicitly when a broker does not support a feature.

Unsupported functionality should be represented as unsupported rather than simulated through fabricated data.

## Normalization Boundary

The public broker adapter boundary will return canonical application data.

For example:

```ts
interface BrokerAdapter {
  getPositions(accountId: string): Promise<Position[]>;
}
```

The adapter must not expose:

```ts
Promise<IBKRPositionDTO[]>;
```

or equivalent broker-specific representations to the application layer.

The application should therefore see:

```text
Application
    |
    v
BrokerAdapter
    |
    v
Canonical Position[]
```

rather than:

```text
Application
    |
    v
IBKR DTOs
Trading212 DTOs
Kraken DTOs
```

## Internal Broker Normalization

Although the adapter returns canonical models publicly, the internal implementation may be decomposed when transformation complexity justifies it.

For example:

```text
IBKRAdapter
   |
   +--> IBKRClient
   |
   +--> IBKRPositionMapper
   |
   +--> IBKRTransactionMapper
```

Conceptually:

```text
Broker HTTP Response
        |
        v
Broker-specific DTO
        |
        v
Broker-specific Mapper / Normalizer
        |
        v
Canonical Model
```

This preserves a simple external boundary while allowing integration-specific complexity to remain isolated internally.

Dedicated mapper or normalizer components should not be introduced mechanically.

Simple transformations may remain directly inside the adapter until complexity provides a concrete reason to extract them.

## Structural and Semantic Normalization

Normalization may involve more than renaming fields.

Structural normalization can include:

- Field renaming
- Nested-object transformation
- Flattening or restructuring broker responses

Semantic normalization may include:

- Type conversion
- Decimal conversion
- Currency normalization
- Instrument identification
- Missing-data handling
- Derived values
- Provenance
- Canonical classification

For example:

```text
Broker response:

position = "12.625934"
mktPrice = "127.883741"

Canonical model:

quantity = Decimal("12.625934")
currentPrice = Decimal("127.883741")
```

Generic transformation utilities may be used internally when they reduce repetitive code, but no generic normalization framework is required for the initial implementation.

The adapter remains responsible for ensuring that data crossing its public boundary conforms to the canonical application model.

## Missing Data and Provenance

Missing and partially available broker data must follow the principles established in ADR-005.

A canonical value may be:

- Broker-reported
- Reliably derived
- Externally sourced
- Explicitly unavailable

Missing values must not be fabricated simply to satisfy a canonical schema.

For example:

```text
Broker provides:

quantity = 10
price = 125.50
marketValue = unavailable

Application may derive:

marketValue = 1255.00
```

A derived value must not be represented as if it were directly reported by the broker.

Similarly:

```text
0
```

must mean a known value of zero rather than an unknown or unavailable value.

Where provenance matters to correctness, auditing, or interpretation, the system should preserve enough information to distinguish the origin of the value.

## Reconciliation

Normalized broker data must be reconciled with existing canonical application state.

The default reconciliation flow is:

```text
Broker API
    |
    v
Broker Adapter
    |
    v
Canonical normalized data
    |
    v
Generic Reconciliation
    |
    v
Application Database
```

Generic reconciliation will handle broker-independent behavior such as:

```text
new record
    -> insert

known record with changes
    -> compare and update

known unchanged record
    -> no-op

repeated equivalent synchronization
    -> same resulting state
```

## Broker-Specific Reconciliation

Some brokers may expose semantics that cannot be interpreted correctly through generic reconciliation alone.

Such handling should remain inside the broker integration boundary.

Conceptually:

```text
Broker-specific behavior
        |
        v
Broker integration interpretation
        |
        v
Canonical meaning
        |
        v
Generic reconciliation
```

The generic reconciliation layer should not accumulate broker-specific conditional logic.

## Idempotency

Synchronization should be idempotent where practical.

Running the same effective synchronization repeatedly should not create duplicate canonical data.

Conceptually:

```text
Sync
Sync again with equivalent broker state
Sync again with equivalent broker state

        |
        v

Same resulting canonical state
```

Stable broker identifiers should be preserved and used where available.

Examples may include:

- Broker account identifiers
- Broker transaction identifiers
- Broker instrument identifiers
- Broker order or execution identifiers where relevant

Synthetic identifiers should only be introduced when required and must be generated using deterministic or otherwise collision-safe strategies appropriate to the data semantics.

## Missing Records During Synchronization

Absence from a single broker response must not automatically be interpreted as deletion.

For example, a previously known record missing from one response may represent:

- A closed position
- A temporary incomplete response
- Pagination differences
- Broker API inconsistency
- Resource-specific historical behavior

Deletion, closure, or invalidation semantics must therefore be defined per canonical resource and, where required, per broker.

The system should prefer preserving previously valid data over destructive assumptions based solely on absence from a single synchronization response.

## Synchronization Model

Synchronization will be resource-aware.

A broker synchronization may consist of independently fetched resources such as:

```text
accounts
positions
balances
transactions
prices
```

A synchronization does not need to be all-or-nothing when resources are logically independent.

A synchronization run may therefore complete as:

```text
SUCCESS
PARTIAL_SUCCESS
FAILED
```

## Partial Synchronization

If some resources synchronize successfully while others fail, successfully validated resources may be persisted.

For example:

```text
positions       SUCCESS
balances        SUCCESS
transactions    FAILED
prices          SUCCESS
```

The overall synchronization status becomes:

```text
PARTIAL_SUCCESS
```

Successfully synchronized resources should not be discarded solely because another independent resource failed.

Similarly, failed resources must not cause previously valid data to be replaced with empty or missing values.

For example, a transactions timeout does not imply that the broker account contains zero transactions.

## Synchronization Freshness

Freshness should be tracked independently for synchronized resources.

Conceptually:

```text
positions
  lastSuccessfulSyncAt: 2026-08-19T10:00

balances
  lastSuccessfulSyncAt: 2026-08-19T10:00

transactions
  lastSuccessfulSyncAt: 2026-08-19T06:00
```

This allows the application to distinguish between:

```text
current data
stale data
unsupported data
failed synchronization
```

The UI should not imply that an entire broker account is fully current when only some resources were successfully synchronized.

## Sync Run Tracking

Synchronization attempts should be observable through a synchronization record.

Conceptually:

```text
SyncRun
- id
- brokerAccountId
- startedAt
- completedAt
- status
- resourceResults
```

The exact persistence model will be decided during implementation.

The purpose is to support:

- Debugging
- User-facing freshness information
- Retry decisions
- Operational visibility
- Auditability where appropriate

Sync tracking should not store secrets or sensitive raw credentials.

## Retry Semantics

Retry behavior should depend on the category of failure.

The architecture distinguishes between failures that are potentially transient and failures that require explicit intervention.

Conceptually:

```text
Transient network failure
    -> retry may be appropriate

Rate limit
    -> retry later / backoff

Authentication failure
    -> stop and require re-authentication

Unsupported capability
    -> do not retry

Invalid broker data
    -> fail resource synchronization
       preserve previous valid state
```

The specific retry infrastructure and scheduling mechanism will not be decided in this ADR.

Queueing systems, background job processors, and backoff implementations should only be introduced when synchronization execution requirements justify them.

## Broker Error Taxonomy

Broker-specific errors must be translated at the integration boundary into a small canonical error taxonomy.

The application layer should not depend directly on provider-specific error codes.

Conceptually:

```ts
type BrokerIntegrationError =
  | AuthenticationError
  | AuthorizationError
  | RateLimitError
  | TransientBrokerError
  | UnsupportedCapabilityError
  | InvalidBrokerDataError
  | BrokerUnavailableError;
```

The exact TypeScript representation may evolve during implementation.

## Error Semantics

Canonical broker errors should communicate enough information for the application to determine appropriate recovery behavior.

For example:

```ts
interface BrokerIntegrationError {
  code: BrokerErrorCode;
  retryable: boolean;
}
```

Additional internal diagnostic information may be preserved through a cause or structured metadata where appropriate.

Broker-specific error payloads may be retained internally for debugging but must not leak sensitive details or provider-specific coupling into the application domain.

## Error Translation

Each broker integration is responsible for translating provider-specific errors.

For example:

```text
IBKR-specific rate-limit response
        |
        v
IBKRAdapter
        |
        v
RateLimitError
```

or:

```text
Broker-specific expired token
        |
        v
BrokerAdapter
        |
        v
AuthenticationError
```

The application layer then responds to canonical semantics rather than provider-specific implementations.

## Security

Broker integrations must follow the security requirements established in ADR-003.

Initial broker capabilities must remain read-only.

Broker adapters must not expose broker credentials outside the trusted integration boundary.

Sensitive information must not appear in:

- Logs
- Error messages returned to clients
- Synchronization metadata
- Diagnostic payloads persisted without explicit security review

If write-capable broker operations are introduced in the future, the integration and capability architecture must be revisited through a separate security and architecture decision.

## Alternatives Considered

### Single Large Broker Interface

A single interface containing every possible broker method would provide one obvious integration contract.

For example:

```text
getAccounts
getPositions
getTransactions
getBalances
getPrices
getTaxDocuments
...
```

However, brokers expose different feature sets.

A large mandatory interface would force unsupported methods to be represented through fake implementations, exceptions, or meaningless placeholders.

This would weaken the contract and violate interface-segregation principles.

A minimal core plus composable capabilities is therefore preferred.

### Optional Methods on a Single Interface

Optional methods could keep all broker functionality inside one interface.

For example:

```ts
interface BrokerAdapter {
  getPositions(): Promise<Position[]>;
  getTransactions?(): Promise<Transaction[]>;
  getBalances?(): Promise<Balance[]>;
}
```

This provides a simple single interface but makes capability semantics implicit and may lead to repeated runtime checks throughout the application.

Explicit capability interfaces provide clearer contracts while preserving a common `BrokerAdapter` identity.

### Capability Interfaces Only

The system could model all functionality through independent interfaces without a shared base broker contract.

This provides maximum interface segregation.

However, the application benefits from a common broker identity and a small mandatory capability set.

The hybrid model therefore keeps a minimal `BrokerAdapter` core while allowing capabilities to compose around it.

### Expose Broker DTOs to the Application

Broker adapters could return provider-specific DTOs and allow a separate application-level normalization layer to transform them.

This would provide strict separation between transport integration and normalization.

However, it would cause broker-specific types to cross the integration boundary and require application orchestration to understand that normalization must occur.

The adapter therefore returns canonical models publicly while remaining free to use internal mapper components.

### Normalize Everything Through a Generic Mapping Framework

A generic declarative mapping engine could be created to transform all broker responses into canonical models.

This might reduce repetitive field mapping.

However, broker normalization includes semantic behavior that cannot always be expressed safely through generic key mapping, including type conversion, missing-data handling, derived values, identifiers, provenance, and broker-specific interpretation.

No generic normalization framework will therefore be required initially.

Utilities may be introduced later if repeated transformation patterns justify them.

### Broker-Specific Reconciliation Only

Each broker integration could own its full synchronization and reconciliation behavior.

This would provide maximum flexibility.

However, significant canonical behavior such as idempotent inserts, updates, and unchanged-record detection is broker-independent.

Duplicating those rules across integrations would increase maintenance cost and consistency risk.

Generic reconciliation is therefore preferred, with broker-specific interpretation applied before canonical reconciliation when required.

### All-or-Nothing Synchronization

A synchronization could be treated as one transaction that succeeds only when every broker resource completes successfully.

This provides simple overall semantics.

However, independent resources may fail for unrelated reasons, and discarding valid positions or balances because transaction history temporarily failed reduces availability unnecessarily.

Resource-aware partial synchronization is therefore preferred.

## Trade-offs

The selected architecture prioritizes:

- Broker independence
- Clear integration boundaries
- Minimal mandatory contracts
- Capability flexibility
- Canonical application models
- Explicit missing-data semantics
- Controlled broker-specific complexity
- Idempotent synchronization
- Partial failure resilience
- Accurate freshness reporting
- Canonical error handling
- Incremental extensibility

In exchange, the application accepts additional complexity involving:

- Capability modeling
- Broker-specific mapping
- Reconciliation
- Sync-state tracking
- Freshness metadata
- Error translation
- Partial-success behavior
- Provenance where required

This complexity is considered justified because it exists directly at the boundary between multiple external systems with different semantics.

The architecture will avoid adding further abstraction layers until real broker integrations demonstrate a need for them.

## Consequences

Every broker integration will implement the minimal `BrokerAdapter` contract.

Additional functionality will be provided through composable capability interfaces.

Capability combinations may be introduced when repeated use demonstrates a meaningful recurring broker profile.

The public broker boundary will return canonical application models.

Broker-specific DTOs, mappings, and external API semantics will remain internal to the integration.

Normalization may remain simple inside an adapter or be decomposed into dedicated mapping components when complexity requires it.

Missing broker data must not be fabricated.

Derived and externally sourced values must remain semantically distinguishable from broker-reported values where provenance matters.

Canonical reconciliation will handle shared synchronization behavior.

Broker-specific interpretation will remain inside the relevant integration.

Synchronization should be idempotent and use stable provider identifiers where available.

Absence from a single broker response must not automatically result in destructive deletion.

Synchronization may complete partially.

Successfully synchronized resources may be persisted even when another independent resource fails.

Previously valid data must be preserved when a resource synchronization fails.

Capabilities and resource freshness are first-class application concepts.

Broker-specific errors will be translated into canonical application error semantics.

Retry behavior will depend on the canonical category of failure.

No queueing, message-broker, generic mediator, generic normalization framework, or other additional orchestration infrastructure will be introduced until a concrete implementation requirement justifies it.

The first real broker integration will be used to validate and refine the abstractions defined by this ADR.

The second broker integration will act as an important test of whether the broker boundary is genuinely reusable rather than merely an abstraction around the first provider.
