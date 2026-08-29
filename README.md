# Portfolio Decision Assistant

A read-only, broker-agnostic portfolio monitoring and decision-support platform focused on portfolio analysis, allocation, rebalancing, and investment insights.

## Goals

- Aggregate portfolio data from multiple brokers.
- Normalize broker-specific data behind a common domain model.
- Track portfolio allocation and historical state.
- Support rebalancing and contribution decisions.
- Provide rule-based alerts and investment insights.
- Serve as a practical system-design and architecture project.

The project is also a Staff-level engineering learning environment. Architectural choices should be evidence-driven, incremental, and documented when their trade-offs are significant.

## Architecture

The system is a modular monolith with separately deployable frontend and backend applications in one repository:

- Node.js, TypeScript, and Fastify backend
- PostgreSQL with Prisma behind repository contracts
- React 19 TypeScript SPA
- REST, OpenAPI, and a generated TypeScript client
- Broker adapters that expose canonical application models

Broker access is read-only. Trading, order execution, withdrawals, money movement, and other write-capable broker operations are outside the accepted architecture.

See [the architecture overview](docs/architecture.md), [engineering principles](docs/engineering-principles.md), and [ADRs](docs/adr/) for the authoritative detail and rationale.

### Portfolio read flow

The complete read flow is implemented.

```mermaid
flowchart LR
  subgraph frontend["React SPA"]
    view["Portfolio positions view"] --> query["TanStack Query"]
    query --> client["Generated OpenAPI client"]
  end

  subgraph backend["Fastify modular monolith"]
    route["Fastify route adapter"] --> usecase["GetPortfolioPositions"]
    usecase --> port["PortfolioRepository port"]
  end

  subgraph data["Data layer"]
    adapter["PrismaPortfolioRepository adapter"] --> prisma["Prisma ORM"]
    prisma --> postgres[("PostgreSQL")]
  end

  client -->|"HTTP GET / positions"| route
  port --> adapter

```

The response returns through the same layers in reverse. Exact financial values
remain decimal strings at the HTTP boundary; the frontend never imports backend
domain or Prisma types.

### Portfolio synchronization flow

Portfolio data enters persistence through synchronization, independently of the
read request:

```mermaid
flowchart LR
  broker["Read-only broker adapter"] --> observations["Canonical broker observations"]
  observations --> sync["SynchronizePortfolioPositions"]
  sync --> port["PortfolioRepository port"]
  port --> adapter["PrismaPortfolioRepository adapter"]
  adapter --> prisma["Prisma ORM"]
  prisma --> postgres[("PostgreSQL")]
```

Application use cases depend on the repository port. The composition root
connects that port to the Prisma adapter, keeping Fastify and Prisma out of
domain and application code.

### API contract and generated client flow

TypeBox schemas attached to Fastify routes are the authored HTTP contract.
`@fastify/swagger` inspects those registered routes and generates the committed
OpenAPI document. It does not execute requests or implement the endpoint.

```mermaid
flowchart LR
  subgraph authored["Backend — authored source"]
    schemas["TypeBox request and response schemas"] --> routes["Fastify routes"]
  end

  routes --> swagger["@fastify/swagger"]
  swagger --> contract["openapi.json"]

  subgraph generated["Frontend generated code"]
    orval["Orval"] --> types["Transport types"]
    orval --> requests["API request functions"]
    orval --> hooks["TanStack Query integration"]
  end

  contract --> orval
  types --> view["React portfolio view"]
  requests --> hooks
  hooks --> view

```

The OpenAPI artifact describes each operation's URL, HTTP method, path or query
parameters, response status codes, and JSON schemas. Stable `operationId`
values, such as `getPortfolioPositions`, give generated client functions
predictable names.

| Component          | Responsibility                                                        |
| ------------------ | --------------------------------------------------------------------- |
| TypeBox            | Authors runtime request and response schemas at the HTTP boundary     |
| Fastify            | Registers and executes routes, validates input, and serializes output |
| `@fastify/swagger` | Converts registered Fastify route schemas into OpenAPI                |
| `openapi.json`     | Committed, language-independent frontend/backend contract             |
| Orval              | Generates frontend request functions and transport types from OpenAPI |
| TanStack Query     | Owns remote request, loading, error, and cache state                  |
| React              | Renders the generated-client results                                  |

Backend domain and persistence types do not cross this boundary. For example,
the backend uses `ExactDecimal` in domain code and Prisma `Decimal` inside the
persistence adapter, while OpenAPI exposes exact financial values as validated
plain-decimal strings. Orval will therefore generate frontend transport fields
as strings rather than unsafe JavaScript numbers.

```mermaid
flowchart LR
  domain["Portfolio domain types<br/>ExactDecimal"] --> mapper["Fastify response mapping"]
  prisma["Prisma persistence types<br/>Prisma Decimal"] --> repository["Prisma repository adapter"]
  repository --> domain
  mapper --> wire["JSON / OpenAPI<br/>decimal strings"]
  wire --> frontend["Generated frontend transport types<br/>string"]
```

The OpenAPI drift check regenerates the document in memory and compares it with
the committed artifact. Repository verification fails when route schemas and
`openapi.json` differ, preventing stale frontend generation.

## Current status

Architecture foundation complete through ADR-008. The mock-broker vertical slice is implemented end to end: canonical observations, idempotent synchronization, Prisma/PostgreSQL persistence, the positions API and OpenAPI contract, an Orval-generated client and Zod schemas, TanStack Query server state, and an accessible themed positions view. Authentication and account-ownership authorization are next.

## Local development

Prerequisites:

- Node.js 24
- npm 11 or later

Install dependencies and verify the complete workspace:

```bash
npm install
npm run verify
```

Start the complete mock portfolio environment with one command:

```bash
npm run dev:mock
```

This starts PostgreSQL, creates `.env` from `.env.example` only when needed,
applies migrations, synchronizes the deterministic mock portfolio, and runs
the API and web development servers together. Press `Ctrl+C` to stop both
application servers; the PostgreSQL container remains available for later
runs.

The equivalent individual setup steps are documented below for troubleshooting
or running each application separately.

Start the local PostgreSQL service and apply migrations:

```bash
docker compose up -d postgres
cp .env.example .env
npm run db:deploy --workspace @portfolio-decision-assistant/api
npm run portfolio:sync-mock --workspace @portfolio-decision-assistant/api
```

The explicit mock synchronization command writes the deterministic mock
positions used by the frontend into PostgreSQL. It is safe to repeat because
position reconciliation is idempotent. The checked local defaults are
development-only credentials. Override `DATABASE_URL` outside local
development.

The current portfolio API is deliberately local-only while authentication and
account ownership authorization are not implemented. The API refuses to bind
to non-loopback hosts. Do not use it with real financial data or expose it to a
network. Authentication and authorization are a dedicated milestone after the
mock frontend slice and are required before remote deployment or real broker
integration.

Run the applications in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

The API listens on `http://127.0.0.1:3000` by default and exposes:

- `GET /health`
- `GET /api/portfolio/accounts/:providerAccountId/positions`

Vite prints the web application URL when it starts.
During development, Vite proxies `/api` requests to the loopback API at
`http://127.0.0.1:3000`.

Regenerate or check the committed OpenAPI artifact with:

```bash
npm run openapi:generate --workspace @portfolio-decision-assistant/api
npm run openapi:check --workspace @portfolio-decision-assistant/api
```

Regenerate or check the committed frontend client and runtime schemas with:

```bash
npm run client:generate --workspace @portfolio-decision-assistant/web
npm run client:check --workspace @portfolio-decision-assistant/web
```

The regular test suite skips PostgreSQL integration tests when `DATABASE_URL`
is absent. With the local database running, include them with:

```bash
DATABASE_URL=postgresql://portfolio:portfolio@127.0.0.1:5432/portfolio npm run test --workspace @portfolio-decision-assistant/api
```
