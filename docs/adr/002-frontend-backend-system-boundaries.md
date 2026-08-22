# ADR-002: Frontend and Backend System Boundaries

## Status

Accepted

Clarified by [ADR-008](008-canonical-models-api-contracts-snapshot-coherence.md) for API schema ownership, decimal wire representation, and client generation.

## Context

Portfolio Decision Assistant requires a user-facing web application and a backend responsible for business logic, persistence, broker integrations, and orchestration.

The project is currently maintained by a single developer, but the architecture should allow the frontend and backend to evolve independently if future requirements justify it.

Potential future clients may also include applications other than the web frontend, such as mobile applications or external API consumers.

The system therefore requires a clear boundary between client-facing applications and the backend without introducing unnecessary repository or operational complexity at the current stage.

## Decision

The system will use **separate frontend and backend applications within a single monorepo**.

The initial repository structure will follow the general form:

```text
portfolio-decision-assistant/
├── apps/
│   ├── web/
│   └── api/
├── packages/
└── docs/
```

The frontend and backend will be treated as separate application and deployment boundaries.

The frontend will communicate with the backend exclusively through an explicit API contract and will not access backend domain logic, persistence, broker integrations, or other backend implementation details directly.

The backend will act as the trusted system boundary for:

- Business and domain logic
- Portfolio operations
- Broker integrations and credentials
- Persistence
- Cross-module workflows
- Authorization of protected operations

This separation allows the frontend and backend technology choices and deployment strategies to evolve independently.

## Repository Strategy

Frontend and backend applications will initially remain in the same repository.

A monorepo is preferred because:

- The project currently has a single developer.
- Frontend and backend changes will frequently be coordinated.
- Development, testing, and versioning can remain simple.
- There is currently no organizational boundary that justifies separate repositories.

Separate repositories may be considered in the future if concrete requirements emerge, such as:

- Separate frontend and backend teams
- Independent release ownership
- Significantly different development lifecycles
- Access-control or organizational requirements

Repository separation will not be introduced solely for architectural purity.

## API Boundary

Frontend and backend communication will use a **REST API over HTTP/JSON**.

The API will be described through an explicit **OpenAPI contract**.

The intended flow is:

```text
Backend API
     |
     v
OpenAPI contract
     |
     v
Generated TypeScript client
     |
     v
Frontend application
```

The OpenAPI specification acts as the language- and framework-independent contract between frontend and backend.

A generated TypeScript client will provide compile-time type safety and reduce duplication of request and response definitions in the frontend.

The specific client-generation tooling will be selected separately. Tools such as Orval may be evaluated during implementation, but are not mandated by this ADR.

## Runtime Validation

Compile-time TypeScript types are not sufficient to guarantee the validity of data crossing system boundaries.

Incoming and external data will therefore be subject to runtime validation where appropriate.

This includes boundaries such as:

```text
Browser
   |
   v
Backend API

External Broker
   |
   v
Backend

Configuration / external input
   |
   v
Application
```

Schema-validation tools such as Zod may be considered during implementation, but this ADR defines the requirement for runtime validation rather than prescribing a specific library.

## Shared Code

The monorepo may contain shared packages where sharing provides a clear benefit.

For example:

```text
packages/
  api-contracts/
```

However, shared code must not undermine the frontend/backend boundary.

In particular, the frontend must not import backend domain models or internal implementation details directly.

For example, this is not allowed:

```ts
import { PortfolioAggregate } from "@api/portfolio/domain";
```

The frontend should depend on the public API representation instead.

The guiding principle is:

> **Share contracts, not internals.**

Shared packages should remain intentionally small and should not become an indirect mechanism for tightly coupling the two applications.

## Alternatives Considered

### Single Full-Stack Application

A full-stack framework could combine frontend rendering, backend functionality, and API handling within a single application and deployment boundary.

This would reduce initial operational complexity.

However, it would also more strongly couple frontend and backend architecture and technology choices.

The project intentionally wants the backend to represent an independent system boundary capable of serving clients other than the initial web application.

A single full-stack application was therefore rejected as the initial architecture.

### Separate Applications in Separate Repositories

Completely separate repositories would provide stronger repository-level isolation.

However, with one developer and frequent coordinated changes, this would introduce additional workflow, versioning, and dependency-management overhead without addressing a current organizational problem.

This option may be reconsidered if team or ownership boundaries emerge.

### tRPC

tRPC provides strong end-to-end TypeScript type safety and an efficient developer experience when both client and server use TypeScript.

However, this benefit also creates stronger coupling between the frontend and backend TypeScript ecosystems.

The architecture should allow either side of the API boundary to change technology independently while preserving the external contract.

For this reason, REST with an OpenAPI contract is preferred.

### GraphQL

GraphQL provides a strongly typed schema and allows clients to request flexible subsets and combinations of data.

This can be valuable when supporting many clients with significantly different data requirements.

The current system does not have such a requirement.

Introducing GraphQL would add schema, resolver, caching, authorization, and query-management complexity without solving a demonstrated problem.

GraphQL was therefore rejected for the initial architecture.

## Trade-offs

Separate frontend and backend applications introduce more complexity than a single full-stack application.

The project will need to manage:

- Two application builds
- Two runtime/deployment boundaries
- API version compatibility
- Contract generation
- Network failure handling
- Authentication across the API boundary
- Local development across multiple applications

In return, the architecture gains:

- Explicit frontend/backend separation
- Independent technology evolution
- A reusable backend API
- Support for future non-web clients
- Clear trust and security boundaries
- Language-independent API contracts
- Strong TypeScript client ergonomics through code generation

The monorepo reduces some of the development overhead while the project remains small.

## Consequences

The frontend and backend will be developed as independent applications.

The frontend will treat the backend API as an external system boundary even though both applications initially live in the same repository.

REST and OpenAPI will define the public communication contract.

Generated TypeScript clients will be preferred over manually duplicating API types in the frontend.

Runtime validation will be applied to untrusted data crossing application and external-system boundaries.

Specific tooling for OpenAPI generation, TypeScript client generation, runtime validation, frontend frameworks, and backend frameworks will be decided separately.

The architecture will continue to favor explicit boundaries and incremental complexity rather than coupling components for short-term convenience.
