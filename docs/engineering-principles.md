# Engineering Principles

These principles guide day-to-day engineering decisions across the project. Architecture Decision Records remain authoritative for accepted architectural decisions and their rationale.

## Solve the demonstrated problem

Choose the simplest technically sound solution that meets current requirements. Add infrastructure, abstraction, or indirection only when concrete evidence shows the simpler design is inadequate.

Do not optimize for hypothetical scale or introduce patterns primarily because they are common in larger systems.

## Keep boundaries explicit

Business logic belongs in domain and application code. Frameworks, databases, broker SDKs, transport DTOs, and other third-party concerns stay at architectural edges.

Use dependency inversion where it protects a meaningful boundary or variation point. Do not create interfaces mechanically around code that has no real alternative or ownership boundary.

Apply ports-and-adapters selectively at external boundaries such as broker
access, persistence, and HTTP transport. A port is an application- or
domain-owned contract; an adapter connects that contract to a framework,
provider, or infrastructure implementation. Do not treat hexagonal architecture
as a requirement to wrap every implementation in an interface.

Modules communicate through explicit public contracts and never bypass another module by accessing its persistence implementation or owned tables.

## Prefer explicit composition

Prefer direct construction, clear function calls, and visible workflow orchestration over hidden framework behavior. Introduce a dependency-injection framework, mediator, event bus, or asynchronous messaging only when observed complexity justifies it.

Use commands or direct orchestration when the caller needs an outcome. Use events only for genuinely independent downstream reactions.

## Preserve financial meaning

Use exact decimal representations for financial values that require precision. Define rounding as a business or presentation rule and never allow binary floating-point behavior to choose it accidentally.

Treat zero, unavailable, stale, unsupported, broker-reported, derived, and externally sourced values as distinct concepts where they affect correctness or user interpretation.

Never fabricate broker data to make a canonical model easier to populate.

## Respect authority and history

Brokers remain authoritative for broker-owned facts. The application database is authoritative for application-owned configuration and state.

Avoid competing copies of authoritative state. Calculate current derived values unless persistence provides a demonstrated benefit.

Historical snapshots are immutable records of normalized portfolio state. Corrections and rebuilds must be explicit rather than silent mutation.

## Make synchronization and failure semantics explicit

Design synchronization to be idempotent and resource-aware. Scope persistence transactions to the consistency boundary of the operation rather than applying all-or-nothing behavior mechanically.

Preserve the last valid state of a resource when its refresh fails. Do not infer deletion solely from absence in one response. Track freshness so callers and users can distinguish current, stale, failed, and unsupported data.

Translate provider failures into canonical application errors and base retry behavior on those canonical semantics.

## Validate trust boundaries

Validate browser input, broker responses, configuration, and other untrusted external data at the boundary where it enters the trusted application.

Avoid duplicating validation schemas without need. Prefer a generation or ownership model that keeps runtime schemas, OpenAPI, and TypeScript types aligned.

Never log credentials, tokens, encryption keys, authentication headers, or other secrets. Sanitize errors and diagnostics before they cross trust boundaries.

Broker operations remain read-only unless a future ADR explicitly changes the security model.

## Keep frontend state with its owner

Keep component state local by default. Use Zustand only for genuinely shared client-side state and TanStack Query for remote server state.

Do not copy backend data into a client store without a concrete reason. Consume backend data through the generated OpenAPI client and validate runtime data where the boundary warrants it.

Use semantic design tokens and preserve system, light, and dark themes. Accessibility is a baseline requirement, and important financial meaning must never be conveyed by color alone.

## Test behavior at stable boundaries

Test domain and application behavior without starting framework infrastructure. Add contract and normalization tests at broker boundaries and integration tests where persistence or transport behavior is the subject under test.

Prefer tests of observable behavior and financial invariants over tests coupled to implementation structure.

Use Playwright selectively for browser-level workflows that cross the SPA and
HTTP boundary. Prefer a test-only authentication adapter and intercepted API
responses for deterministic application tests; never simulate Auth0's OAuth
protocol and mistake that for provider verification. Keep real Auth0, MFA,
audience, consent, and provider-cookie checks as explicit manual acceptance
tests, and never automate personal identity-provider credentials.

## Treat architecture as revisable evidence

When implementation evidence conflicts with an accepted ADR, do not silently work around it. Record the original assumption, new evidence, impact, options, and recommendation.

Create or supersede an ADR when a change materially alters an accepted boundary, technology choice, security model, data authority, or consequential trade-off. Do not use ADRs for ordinary local implementation choices.
