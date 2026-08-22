# Portfolio Decision Assistant Instructions

Read `README.md`, `docs/architecture.md`, and `docs/engineering-principles.md` before meaningful implementation work. Read the relevant accepted ADRs in `docs/adr/`; ADRs are authoritative for architectural decisions and rationale.

## Architecture constraints

- Keep the backend a modular monolith and the frontend a separate SPA communicating through REST/OpenAPI.
- Domain code must not import Fastify. Domain and application code must not import Prisma.
- Keep Prisma behind module-owned repository implementations. Never access another module's persistence implementation or owned tables directly.
- Keep framework-specific concerns at transport and infrastructure boundaries. Prefer explicit dependency composition.
- Use the configured absolute import aliases in application code. The API uses `#app`, `#modules/*`, and `#shared/*`; the web app uses `@/*`. Do not reintroduce relative TypeScript imports within `apps/`.
- Do not introduce microservices, queues, Redis, Kafka, Kubernetes, a mediator, a generic event bus, CQRS, a generic normalization framework, or production micro-frontends without demonstrated need and an appropriate architecture review.
- If implementation conflicts with an accepted ADR, surface the conflict instead of silently working around it.

## Financial and broker constraints

- Broker integrations are read-only. Do not add trading, order execution, withdrawals, money movement, or other write-capable broker operations without a new security and architecture decision.
- Broker-specific DTOs, endpoint semantics, and errors must remain inside the broker integration boundary. Public adapters expose canonical application contracts.
- Implement only capabilities the provider actually supports. Never fabricate unavailable broker data or interpret unavailable as zero.
- Preserve provenance where correctness or user interpretation depends on whether a value is broker-reported, derived, externally sourced, or unavailable.
- Do not use JavaScript `number` for financial values requiring exact decimal precision. Make rounding explicit.
- Represent exact financial values in JSON/OpenAPI as validated plain-decimal strings. Keep Prisma Decimal confined to persistence adapters and use a project-owned exact-decimal abstraction in domain/application code.
- Treat broker-normalized canonical observations as integration contracts, not as portfolio entities or API DTOs. Map across module boundaries explicitly.
- Synchronization must be idempotent and resource-aware. Preserve prior valid state on resource failure and do not delete solely because a record was absent from one response.
- Never log credentials, authentication tokens, encryption keys, authentication headers, or other secrets. Validate external input at the relevant trust boundary.

## Frontend constraints

- Use React state for local state, TanStack Query for remote/server state, and Zustand only for genuinely shared client state.
- Use the generated OpenAPI client; do not import backend domain or implementation types into the frontend.
- Author HTTP schemas once as TypeBox Fastify route schemas, generate OpenAPI with `@fastify/swagger`, and generate the frontend client and needed runtime schemas with Orval. Do not hand-edit generated contracts.
- Use semantic design tokens and preserve system, light, and dark themes.
- Preserve keyboard access, focus behavior, semantic HTML, accessible naming, and adequate contrast. Do not communicate important financial state through color alone.

## Working approach

- Prefer the smallest coherent vertical slice over horizontal infrastructure setup.
- Add abstractions only for demonstrated boundaries or repeated variation.
- Test domain/application behavior independently of HTTP and add boundary tests for normalization, persistence, and API contracts as appropriate.
- Do not begin a real broker integration before validating the main boundaries with the planned mock-broker slice.
- Follow `CONTRIBUTING.md` for commit structure and Conventional Commit messages. Keep each commit focused on one coherent change and choose the commit type from its effect.
