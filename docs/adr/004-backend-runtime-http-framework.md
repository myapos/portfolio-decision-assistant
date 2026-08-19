# ADR-004: Backend Runtime and HTTP Framework

## Status

Accepted

## Context

Portfolio Decision Assistant requires a backend responsible for:

- REST API handling
- Application and domain logic
- Broker API integrations
- Database access
- Authentication and authorization
- Portfolio synchronization
- Future background processing and scheduled workloads

The initial system will be developed by a single developer and deployed as a modular monolith, as established in ADR-001.

The expected workload is primarily I/O-bound. Typical operations will involve HTTP communication with broker APIs, database access, API requests, and eventually background synchronization tasks.

There is currently no demonstrated requirement for CPU-intensive processing or a runtime optimized specifically for computational workloads.

The backend technology should allow development to begin with low complexity while keeping application and domain architecture independent from the selected HTTP framework.

## Decision

The backend will use:

- **Node.js** as the runtime
- **TypeScript** as the primary backend language
- **Fastify** as the HTTP framework

The intended architectural relationship is:

```text
HTTP Request
     |
     v
Fastify
     |
     v
API Adapter
     |
     v
Application Use Case
     |
     v
Domain
     |
     v
Ports / Contracts
     |
     v
Infrastructure Adapters
```

Fastify will primarily be treated as an HTTP transport adapter.

Framework-specific concepts should remain close to the API and infrastructure boundaries rather than spreading throughout the domain and application layers.

## Node.js

Node.js is appropriate for the expected initial workload because most backend operations will be I/O-bound rather than CPU-bound.

Much of the application's execution time is expected to be spent waiting for network or database I/O rather than performing CPU-intensive computation.

Examples include:

```text
Broker API requests
Database operations
HTTP API requests
Portfolio synchronization
External service integrations
```

Its asynchronous I/O model is suitable for these workloads without introducing another runtime or language into the project.

Node.js is not being selected under the assumption that it is the optimal runtime for every possible future workload.

If future requirements introduce significantly different characteristics, such as CPU-intensive analytics or specialized processing, those workloads may justify reconsidering the runtime or isolating specific components behind explicit boundaries.

## TypeScript

TypeScript will be used to provide static type checking and improve maintainability of application contracts and domain models.

Using TypeScript on both frontend and backend does not change the frontend/backend separation established in ADR-002.

The applications remain coupled through the REST/OpenAPI contract rather than through backend implementation types.

The backend may therefore be replaced with another technology in the future without requiring the frontend architecture to change, provided the API contract remains compatible.

## Fastify

Fastify is selected as a lightweight HTTP framework.

The project already defines its architectural structure independently through:

- Business modules
- Application layers
- Domain boundaries
- Ports and adapters
- Cross-module orchestration

The HTTP framework therefore does not need to define the overall application architecture.

Fastify will provide HTTP concerns such as:

- Routing
- Request handling
- Response handling
- Validation integration
- HTTP lifecycle functionality
- Plugin support

Application and domain concerns should remain independent from Fastify wherever practical.

For example:

```ts
fastify.get("/portfolios/:id", async (request) => {
  return getPortfolio.execute(request.params.id);
});
```

The route acts as an adapter between HTTP and the application use case.

The `GetPortfolio` use case should not need to know that Fastify exists.

## Dependency Management

Using a lightweight framework means that dependency composition and application wiring will initially remain explicit.

For example:

```text
Infrastructure implementations
        |
        v
Composition / bootstrap
        |
        v
Application services
        |
        v
API adapters
```

The project will not introduce a dependency injection framework solely to reproduce conventions provided by larger application frameworks.

Explicit construction and composition will be preferred while the dependency graph remains manageable.

This decision may be revisited if application size, dependency complexity, or team growth creates a concrete need for more structured dependency-management tooling.

## Alternatives Considered

### Python

Python would provide high development productivity and a strong backend ecosystem.

It was considered because of existing familiarity and its broad ecosystem.

However, Node.js provides similarly low initial development friction for this project while offering stronger continuity with the project's TypeScript-based development environment.

There is currently no Python-specific requirement that would justify choosing it over Node.js.

### Java / Kotlin

Java and Kotlin provide mature ecosystems for large backend and enterprise applications, including strong support for concurrency, dependency injection, distributed systems, and long-running services.

They would be strong candidates for a larger enterprise environment.

However, adopting them now would introduce additional language, ecosystem, and framework learning costs without solving a demonstrated requirement of the current system.

They remain valid future alternatives if the system's requirements change.

### C# / .NET

C# and .NET provide a mature backend ecosystem, strong typing, dependency injection, concurrency support, and extensive tooling.

As with Java/Kotlin, these capabilities are valuable for large systems but do not currently justify introducing another language and runtime into this project.

### Go

Go provides simple concurrency primitives, strong performance characteristics, straightforward deployment, and is commonly used for network services and infrastructure-oriented systems.

It would be a reasonable alternative if high concurrency, operational simplicity, or performance became dominant requirements.

For the current workload, these advantages do not outweigh the additional learning and implementation cost compared with Node.js.

## HTTP Framework Alternatives

### NestJS

NestJS provides a more opinionated application framework with built-in architectural concepts including:

- Modules
- Dependency injection
- Controllers
- Providers
- Guards
- Interceptors
- Decorators

These conventions can provide significant value in larger teams by establishing consistent patterns and reducing architectural variation.

However, the project already defines its own modular architecture and currently has a single developer.

Using NestJS would introduce additional framework concepts and stronger framework influence over application structure without solving an existing organizational problem.

Fastify therefore provides a better fit for the current architecture.

If dependency management, team consistency, or application complexity later becomes difficult to manage explicitly, this trade-off may be reconsidered.

### Express

Express provides a minimal and familiar HTTP programming model and would be sufficient for the initial API.

Fastify offers a similarly lightweight model while providing a modern plugin architecture and strong support for schema-based validation and serialization.

Fastify is therefore preferred for the initial implementation.

## Trade-offs

Choosing Node.js and Fastify prioritizes:

- Low initial complexity
- Development productivity
- Familiar language ecosystem
- Suitability for I/O-heavy workloads
- Explicit architecture
- Limited framework coupling

In exchange, the project does not receive some of the built-in application structure and dependency-management capabilities provided by more opinionated frameworks such as NestJS or enterprise frameworks such as Spring and ASP.NET Core.

The project accepts this trade-off while the application and team remain small.

## Consequences

Backend development will use Node.js and TypeScript.

Fastify-specific code should remain concentrated around HTTP/API concerns.

Domain logic must not depend directly on Fastify.

Application use cases should be callable independently from HTTP transport, allowing them to be tested without starting a Fastify server.

Dependency composition will initially remain explicit rather than relying on a full dependency injection framework.

The runtime and framework decisions may be revisited if demonstrated workload, application complexity, or organizational requirements make the current trade-offs inappropriate.
