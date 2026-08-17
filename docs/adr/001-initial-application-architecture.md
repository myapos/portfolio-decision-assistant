# ADR-001: Initial Application Architecture

## Status

Accepted

## Context

Portfolio Decision Assistant is being developed initially by a single developer and has no production users yet.

The system is expected to include several distinct business areas, including:

- Broker integrations
- Portfolio management
- Portfolio analysis
- Alerts and notifications
- Historical portfolio tracking

The future scale of the system is unknown. It may remain relatively small or grow to support significantly more users, integrations, and workflows.

At this stage there is no concrete requirement for independently deployed services, independent scaling, or separate team ownership.

The architecture should therefore remain as simple as possible while still providing clear boundaries between business responsibilities and allowing the system to evolve as requirements become better understood.

## Decision

The application will start as a **modular monolith**.

Each business module will own its domain logic, application logic, and infrastructure-related concerns.

A module may expose explicit contracts that other parts of the application can depend on, but modules should not access each other's internal implementation details directly.

Each module will generally follow a structure similar to:

```text
modules/
  portfolio/
    domain/
    application/
    infrastructure/
    api/

  brokers/
    domain/
    application/
    infrastructure/
    api/

  alerts/
    domain/
    application/
    infrastructure/
    api/
```

Cross-module business workflows will be coordinated through a separate orchestration layer rather than embedding knowledge of complete workflows inside individual modules.

For example:

```text
SyncPortfolio workflow
        |
        +--> Broker module
        |
        +--> Portfolio module
        |
        +--> Alert module
```

Individual modules should remain focused on their own responsibilities.

## Module Boundaries

The following constraints will apply:

1. A module must not directly access another module's persistence implementation.
2. Cross-module dependencies should use explicit public contracts.
3. Business modules should not depend directly on broker-specific or infrastructure-specific implementations.
4. Abstractions should be introduced only where they represent a meaningful boundary or variation point.
5. Folder structure alone does not define a module boundary; dependency rules and ownership do.

The initial system may use shared infrastructure, including a shared database instance, while maintaining logical ownership of data by individual modules.

For example, the Portfolio module may own portfolio-related tables while the Alerts module owns alert-related tables.

One module should not bypass another module's public interface by querying tables owned by that module directly.

## Workflow Coordination

Core workflows will initially use explicit synchronous orchestration when the caller needs to know whether an operation completed successfully.

For example:

```text
Request portfolio synchronization
        |
        v
SyncPortfolio command
        |
        v
Fetch broker positions
        |
        v
Normalize data
        |
        v
Update portfolio
        |
        v
Return outcome
```

The caller should depend on the business operation rather than the individual steps required to perform it.

A command represents a request to perform an operation and should provide an outcome when the caller requires one.

Events may be introduced when the system needs to announce that something has happened to one or more independent consumers.

For example:

```text
PortfolioUpdated
      |
      +--> Evaluate alerts
      +--> Update analytics
      +--> Generate snapshot
```

Not all module communication will use events by default.

Asynchronous messaging, external message brokers, and event-driven infrastructure will only be introduced when a concrete requirement justifies the additional complexity.

## Alternatives Considered

### Simple Monolith

A simple monolith would provide the lowest initial implementation overhead.

However, the system already contains several distinct business responsibilities. Without explicit module boundaries, dependencies between broker integrations, portfolio logic, alerts, and infrastructure could become difficult to control as the system evolves.

For this reason, a completely unstructured monolith was rejected.

### Microservices

Microservices would provide independent deployment and scaling boundaries.

However, the project currently has:

- One developer
- No production users
- No demonstrated independent scaling requirements
- No separate team ownership
- No need for independent deployment cycles

Introducing microservices at this stage would add operational and distributed-system complexity without solving an existing problem.

Microservices were therefore rejected as the initial architecture.

## Trade-offs

The modular monolith introduces more structural discipline than a simple monolith.

Module boundaries, contracts, and ownership rules require additional design effort.

In return, the architecture provides:

- Clear separation of business responsibilities
- Reduced coupling between modules
- Easier reasoning about ownership
- More controlled dependencies
- Better testability
- Potential future extraction boundaries if independent services become justified

The architecture deliberately avoids paying the operational cost of distributed systems before that cost provides a clear benefit.

## Consequences

The application will initially be deployed as a single system.

Business modules will remain logically separated inside that deployment.

Future extraction of a module into a separate service may be considered if requirements emerge such as:

- Independent scaling
- Independent deployment
- Separate team ownership
- Different reliability requirements
- Different performance characteristics
- Technology constraints specific to one domain

Such extraction is not considered an objective by itself.

The architecture will evolve incrementally in response to demonstrated requirements rather than anticipated complexity.
