# ADR-005: Persistence and Data Storage Strategy

## Status

Accepted

Clarified by [ADR-008](008-canonical-models-api-contracts-snapshot-coherence.md) for domain decimal isolation, canonical model ownership, and snapshot coherence.

## Context

Portfolio Decision Assistant requires persistent storage for relational financial data, including:

- Users
- Broker accounts
- Financial instruments
- Positions
- Transactions
- Portfolio state
- Allocation targets
- Alert rules
- Historical portfolio snapshots

The data model contains strong relationships and integrity requirements.

Examples include:

- Transactions belonging to valid broker accounts
- Positions referencing known instruments
- Portfolios belonging to users
- Historical snapshots belonging to existing portfolios

The system also requires historical analysis and may eventually support multiple backend processes such as API servers, workers, and scheduled synchronization jobs.

The persistence strategy should therefore provide strong consistency, relational modeling, transactional guarantees, and shared access from independent backend processes without introducing unnecessary infrastructure complexity.

## Decision

The system will use:

- **PostgreSQL** as the primary persistent datastore
- **Prisma** as the default data-access abstraction
- **Repository boundaries** between application logic and persistence implementation
- **Exact decimal representations** for financial values where precision matters
- A **hybrid current-state and historical-snapshot model**

The intended persistence architecture is:

```text
Application / Domain
        |
        v
Repository Contract
        |
        v
PostgreSQL Repository
        |
        v
Prisma
        |
        v
PostgreSQL
```

Application and domain layers should not depend directly on Prisma-specific implementation details.

## PostgreSQL

PostgreSQL is selected because the core data model is relational and requires strong consistency.

The expected domain includes relationships such as:

```text
User
  |
  v
BrokerAccount
  |
  +--> Transactions
  |
  +--> Positions
  |
  +--> Portfolio
          |
          +--> Snapshots
```

Relational constraints, foreign keys, transactions, joins, aggregation capabilities, and mature indexing support are all relevant to the expected workload.

PostgreSQL also allows semi-structured data to be stored where appropriate without changing the primary persistence model.

Broker-specific or auxiliary metadata may therefore use JSON-compatible storage when justified, while canonical financial entities remain relational.

## Data Ownership and Broker Authority

The application's database is not intended to replace brokers as the authoritative source of broker-owned financial facts.

For data originating from a broker, such as executed transactions, account balances, positions, and other broker-reported account information, the originating broker remains the authoritative source.

The application persists broker data in order to:

- Normalize information across different broker providers
- Support broker-independent application logic
- Support historical analysis
- Improve query performance and application availability
- Aggregate portfolios across multiple brokers
- Enable application-specific analytics and decision-support functionality

The system distinguishes between different categories of data ownership:

```text
Broker-owned facts
    |
    | authoritative source: Broker
    v
Normalization
    |
    v
Application canonical representation


Application-owned data
    |
    | authoritative source: Application Database
    v
Allocation targets
Alert rules
User preferences
Notification state


Application-generated data
    |
    | derived from normalized broker and application data
    v
Historical snapshots
Portfolio analytics
Allocation calculations
Decision-support results
```

Persisting broker-owned data does not make the application database authoritative over the originating broker.

When a later synchronization reveals that previously stored broker data differs from the broker's current authoritative representation, the synchronization and reconciliation process must handle the discrepancy explicitly.

Broker integrations may expose different capabilities and different sets of data. The canonical application model must therefore not assume that every broker provides every field.

Missing broker data must not be silently fabricated or replaced with arbitrary default values.

When normalizing broker data, a value may be:

- **Broker-reported**, when it is supplied directly by the authoritative broker
- **Derived**, when it can be calculated reliably from available authoritative data
- **Externally sourced**, when it is obtained from another explicitly trusted data provider
- **Unavailable**, when the application cannot determine the value reliably

For example:

```text
Broker provides:

quantity = 10
price = 125.50
marketValue = unavailable

Application derives:

marketValue = quantity × price
            = 1255.00
```

A derived value must not be treated as if it had been reported directly by the broker.

Similarly, an unavailable value must remain explicitly unavailable rather than being represented by a misleading default such as zero.

Conceptually:

```text
0       = known value of zero
null    = value is unavailable or unknown
```

Where the provenance of a value is relevant to correctness, auditing, or user interpretation, the system should preserve enough information to distinguish broker-reported, derived, and externally sourced data.

Detailed broker capability modeling, normalization rules, missing-data handling, and provenance mechanisms will be defined as part of the Broker Integration Boundary architecture.

This separation allows the application to provide a broker-independent portfolio model without losing track of the provenance and authority of the underlying financial data.

## Why Not SQLite

SQLite would provide a significantly simpler initial setup and would be sufficient for a single-process application with very low concurrency.

However, the expected backend topology may eventually include multiple independent processes accessing the same persistent state:

```text
API Server
    |
Worker
    |
Scheduler
    |
    v
Shared Database
```

A server-based relational database fits this model more naturally.

Selecting PostgreSQL now avoids introducing a likely persistence migration later while adding relatively little operational complexity for the initial deployment.

SQLite remains a valid option for isolated tooling or tests where appropriate, but it will not be the primary production datastore.

## ORM and Data Access

Prisma will be used as the default persistence abstraction.

The primary reasons are:

- Strong TypeScript developer experience
- Type-safe database access
- Declarative schema management
- Migration tooling
- Mature PostgreSQL support
- Reduced repetitive persistence code
- Broad ecosystem and documentation

Prisma is intended to improve developer productivity and type safety, not to hide database fundamentals.

The application will not depend directly on Prisma throughout the codebase.

Instead, persistence access should generally follow explicit repository boundaries.

For example:

```text
GetPortfolio use case
        |
        v
PortfolioRepository
        |
        v
PrismaPortfolioRepository
        |
        v
PostgreSQL
```

This keeps ORM concerns within the infrastructure layer and reduces coupling between business logic and persistence tooling.

## Raw SQL and Database Capabilities

Prisma will be the default data-access mechanism, but it will not be treated as an architectural restriction.

If a complex analytical query, performance requirement, or PostgreSQL-specific capability is clearer or more efficient through direct SQL, the persistence implementation may use raw or typed SQL where justified.

The guiding principle is:

> Use the ORM as the default persistence abstraction, but do not allow it to prevent appropriate use of underlying database capabilities.

## Financial Precision

Financial values must not rely on binary floating-point arithmetic where exact decimal precision is required.

Relevant values may include:

- Monetary amounts
- Prices
- Fractional quantities
- Fees
- Exchange rates
- Calculated financial values

PostgreSQL exact numeric types and Prisma decimal representations will be preferred for such values.

The architecture will avoid assumptions such as storing all monetary data exclusively as integer minor units because the domain includes values that may require precision beyond standard currency subdivisions.

For example:

```text
quantity = 12.625934
price    = 127.883741
fxRate   = 1.173428
```

Precision and scale will be selected based on the semantics of each field and the data supplied by external brokers.

Rounding must be an explicit business decision rather than an accidental result of floating-point arithmetic.

Values should generally retain the precision required by the domain and only be rounded according to defined business or presentation rules.

For example:

```text
Stored value:    127.883741
Displayed value: €127.88
```

## Current State and Derived Values

The system will distinguish between canonical persisted state and derived values.

Canonical current-state data may include:

- Positions
- Transactions
- Cash balances
- Instrument references
- Allocation targets

Values that can be safely derived from canonical state should generally be calculated rather than redundantly persisted unless persistence provides a concrete business or performance benefit.

For example, a current portfolio total may be derived from current positions, prices, and cash rather than treated as an independent source of truth.

This reduces the risk of inconsistent duplicated state.

## Historical Snapshots

Historical analysis represents a concrete reason to persist derived portfolio state.

The system will therefore maintain **rich historical portfolio snapshots**.

A snapshot represents the normalized state of a portfolio at a particular point in time.

Conceptually:

```text
PortfolioSnapshot
- id
- portfolioId
- capturedAt
- totalValue
- cashValue
- aggregate allocation data

SnapshotPosition
- instrumentId
- quantity
- price
- marketValue
- asset classification
```

The exact schema may evolve during implementation.

Snapshots should contain enough normalized information to answer historical questions such as:

- What was the portfolio worth at a particular point in time?
- Which holdings were present?
- What was the allocation?
- How did concentration change?
- How did contributions or rebalancing affect portfolio composition?

This avoids requiring reconstruction from current positions and current market prices.

## Normalized Snapshot Data

Historical snapshots will represent the application's normalized portfolio model rather than raw broker payloads.

The intended flow is:

```text
Broker API
    |
    v
Broker-specific response
    |
    v
Normalization
    |
    v
Canonical portfolio state
    |
    v
Historical snapshot
```

This keeps historical analysis independent of individual broker APIs.

Raw broker responses may be retained separately for diagnostic or auditing purposes if a concrete requirement emerges, but they will not define the canonical historical model.

## Snapshot Immutability

Historical snapshots should be treated as immutable records of portfolio state at a point in time.

Changes to the current portfolio must not modify previously captured historical snapshots.

If imported data is later discovered to be incorrect, correction or snapshot-rebuild behavior should be handled explicitly rather than silently mutating historical records.

This preserves the semantic distinction between:

```text
Current state
```

and:

```text
Historical record
```

## Transactions and Consistency

Operations that must remain consistent across multiple persistence changes should use database transactions where appropriate.

For example:

```text
BEGIN

Update normalized positions
Update cash balance
Create portfolio snapshot

COMMIT
```

If the operation cannot complete safely:

```text
ROLLBACK
```

The exact transaction boundaries will be defined at the use-case level according to business consistency requirements.

Transactions should not be introduced mechanically around unrelated operations.

## Alternatives Considered

### MySQL

MySQL would satisfy the primary relational and transactional requirements of the initial system.

It has a mature ecosystem and is widely used for web applications.

However, PostgreSQL provides a strong fit for the expected combination of relational financial data, complex querying, historical analysis, and semi-structured metadata.

There is currently no project-specific advantage that justifies selecting MySQL instead.

### MariaDB

MariaDB is also a capable relational database and would satisfy many of the same requirements as MySQL.

No current requirement provides a meaningful advantage over PostgreSQL for this project.

### SQLite

SQLite offers excellent simplicity, transactional behavior, and zero-configuration local persistence.

It was rejected as the primary production datastore because the expected system may require multiple independent backend processes to access shared state.

### MongoDB

MongoDB provides flexible document modeling and would be useful for highly variable document-oriented data.

However, the core domain contains strong relationships and consistency requirements that map naturally to a relational model.

Using a document database would require additional decisions around embedding, references, and denormalization without providing a demonstrated benefit for the canonical financial data.

### Drizzle

Drizzle provides a strongly typed, SQL-oriented persistence layer and would preserve greater visibility into the generated database queries.

It remains a strong alternative.

Prisma was preferred because the current priority is productive, type-safe data access with a higher-level abstraction rather than using the persistence layer primarily as a vehicle for learning SQL.

### MikroORM / Traditional Data Mapper ORM

A richer ORM with concepts such as managed entities, identity maps, and unit-of-work behavior could provide a more traditional object-relational programming model.

The current application does not require those semantics.

A simpler repository boundary combined with Prisma provides sufficient abstraction without introducing a managed entity lifecycle into the domain.

## Trade-offs

The selected approach prioritizes:

- Strong consistency
- Relational integrity
- Type-safe persistence
- Developer productivity
- Shared server-side state
- Exact financial precision
- Reproducible historical analysis
- Broker-independent normalized data
- Explicit data ownership and provenance

In exchange, the project accepts:

- Running and maintaining a PostgreSQL service
- Prisma-specific infrastructure code
- Schema migration management
- Additional storage for historical snapshots
- Explicit consistency handling when current state and snapshots are updated together
- Additional normalization and reconciliation logic between broker data and application state

The persistence layer will remain behind explicit application boundaries to reduce the cost of future changes.

## Consequences

PostgreSQL will be the primary production datastore.

Prisma will be the default ORM/data-access layer and migration mechanism.

Application and domain logic should depend on repository contracts rather than directly on Prisma.

Exact decimal types will be used for financial values where precision is required.

Canonical current state will generally remain the primary source of truth for current calculations.

Historical portfolio state will be stored through rich, normalized, immutable snapshots.

Brokers remain authoritative for broker-owned financial facts, while the application database is authoritative for application-owned configuration and state.

Normalized broker data may contain broker-reported, reliably derived, externally sourced, or explicitly unavailable values.

The system must not fabricate missing broker data solely to satisfy the canonical model.

Database-specific optimizations and direct SQL remain available when a concrete requirement justifies them.

The persistence strategy may evolve if future scale, analytics requirements, or deployment constraints materially change the trade-offs described in this ADR.
