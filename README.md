# Portfolio Decision Assistant

A read-only, broker-agnostic portfolio monitoring and decision-support platform focused on portfolio analysis, allocation, rebalancing, and investment insights.

## Quick run

For normal development with deterministic mock portfolio data:

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL, the API, and the SPA
npm run dev:mock
```

For an already-configured local IBKR paper account, use two terminals. In the
first terminal, set `IBKR_CPGW_DIR` to the extracted Client Portal Gateway
directory, start the Gateway, and then sign in at `https://localhost:5000`:

```bash
# Terminal 1
export IBKR_CPGW_DIR="/absolute/path/to/clientportal.gw"
cd "$IBKR_CPGW_DIR"
./bin/run.sh root/conf.yaml
```

In the second terminal, run the application from the repository root and enable
the delayed Flex fallback:

```bash
# Terminal 2, from the repository root
IBKR_FLEX_SYNC_INTERVAL_MINUTES=15 npm run dev:ibkr
```

The IBKR command runs the first scheduled Flex synchronization immediately.
New environments still need the one-time configuration described in
[Local development](#local-development),
[Local IBKR CPGW and Flex flow](#local-ibkr-cpgw-and-flex-flow), and
[Auth0 local setup](#auth0-local-setup).

## Goals

- Aggregate portfolio data from multiple brokers.
- Normalize broker-specific data behind a common domain model.
- Track portfolio allocation and historical state.
- Support rebalancing and contribution decisions.
- Provide rule-based alerts and investment insights.
- Serve as a practical system-design and architecture project.

The project is also a Staff-level engineering learning environment. Architectural choices should be evidence-driven, incremental, and documented when their trade-offs are significant.

## Implementation roadmap

| Step | Milestone                           | Status   | Summary                                                                              |
| ---: | ----------------------------------- | -------- | ------------------------------------------------------------------------------------ |
|    1 | Workspace foundation                | Complete | Monorepo, TypeScript tooling, tests, linting, and builds                             |
|    2 | Canonical positions and mock broker | Complete | Exact decimals, missing-value semantics, provenance, and deterministic broker data   |
|    3 | Portfolio synchronization           | Complete | Idempotent reconciliation, PostgreSQL persistence, and failure preservation          |
|    4 | Read API and contract               | Complete | Fastify routes and generated OpenAPI contract                                        |
|    5 | Generated client and portfolio view | Complete | Orval client, TanStack Query, and accessible React states                            |
|    6 | Authentication and authorization    | Complete | Auth0, 2FA verification, internal identities, and account ownership                  |
|    7 | IBKR paper-account validation       | Complete | CPGW and Flex behavior validated against a paper account                             |
|    8 | IBKR ingestion decision             | Complete | CPGW selected for fresh reads and Flex for delayed fallback                          |
|    9 | First real broker integration       | Complete | Encrypted credentials, lifecycle audit, and scheduled Flex synchronization           |
|   10 | Near-real-time delivery evaluation  | Complete | Current refetch behavior meets the need; SSE is deferred                             |
|   11 | Second broker and aggregation proof | Complete | IBKR Flex and Alpaca paper positions verified together in the multi-account view     |
|   12 | Automated portfolio synchronization | Complete | Background refresh after login, coalescing, progress, and opt-in periodic sync       |
|   13 | Portfolio valuation and FX policy   | Complete | Cross-currency position valuation with explicit freshness and provenance             |
|   14 | Account balances and cash           | Complete | Broker cash, independent freshness, conversion, and combined valuation verified      |
|   15 | Target allocation and drift         | Complete | Exact targets, classification, drift, warnings, and local acceptance verified        |
|   16 | Contribution recommendations        | Complete | Hypothetical contributions, asset-class guidance, drift, and limitations verified    |
|   17 | Read-only rebalancing guidance      | Complete | Balanced asset-class increases and decreases verified with read-only limitations     |
|   18 | Transactions and performance        | Complete | Cash flows, coherent snapshots, and Modified Dietz returns with visible limitations  |
|   19 | Live performance and insights       | Complete | Live broker history, coherent performance, and explainable insights verified locally |

See the [initial implementation plan](docs/initial-implementation-plan.md) for
the detailed scope, evidence, and acceptance criteria for each step. The
proposed post-MVP navigation and portfolio-page redesign are documented in the
[portfolio information architecture](docs/design/portfolio-information-architecture.md).

## Architecture

The system is a modular monolith with separately deployable frontend and backend applications in one repository:

- Node.js, TypeScript, and Fastify backend
- PostgreSQL with Prisma behind repository contracts
- React 19 TypeScript SPA
- REST, OpenAPI, and a generated TypeScript client
- Vitest for boundary tests and Playwright for browser-level end-to-end tests
- Broker adapters that expose canonical application models

Broker access is read-only. Trading, order execution, withdrawals, money movement, and other write-capable broker operations are outside the accepted architecture.

See [the architecture overview](docs/architecture.md), [engineering principles](docs/engineering-principles.md), and [ADRs](docs/adr/) for the authoritative detail and rationale.

### Authentication and authorization flow

[ADR-009](docs/adr/009-auth0-user-identity.md) selects Auth0 for user identity
while keeping authorization and resource ownership inside the application.

```mermaid
flowchart LR
  user["User"] --> spa["React SPA"]
  spa <-->|"OpenID Connect sign-in"| auth0["Auth0"]
  spa -->|"HTTPS + audience-scoped bearer token"| api["Fastify API"]
  auth0 -.->|"Issuer metadata and cached signing keys"| verifier["Auth0 token-verification adapter"]
  api --> verifier
  verifier --> principal["Application-owned authenticated principal"]
  principal --> authz["Application authorization and ownership checks"]
  authz --> postgres[("PostgreSQL")]
```

Auth0 proves the external identity. The backend validates the token, maps its
provider subject to a stable application user ID, and independently checks
portfolio and broker-account ownership. Application resources never use the
Auth0 subject as their ownership key, keeping a future identity-provider
migration contained to the frontend and backend authentication adapters plus
identity linking.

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

Portfolio data enters the application through read-only, provider-specific
adapters. Positions and supported cash balances synchronize independently, so
a failure in one resource preserves the other resource and its last valid
state. Browser reads use persisted portfolio state rather than calling brokers
directly.

```mermaid
flowchart TB
  subgraph providers["Authoritative third-party providers"]
    ibkr["IBKR APIs"]
    alpaca["Alpaca Paper API"]
  end

  subgraph brokers["Broker integration boundary"]
    ibkrAdapter["IBKR adapters"]
    alpacaAdapter["Alpaca adapter"]
    observations["Canonical broker observations<br/>exact values, timestamps, provenance"]
  end

  subgraph synchronization["Portfolio synchronization"]
    positionSync["Synchronize positions"]
    cashSync["Synchronize cash balances<br/>(when supported)"]
    repository["PortfolioRepository port"]
  end

  subgraph persistence["Portfolio-owned current state"]
    prisma["Prisma repository adapter"]
    postgres[("PostgreSQL<br/>positions, cash, independent freshness")]
  end

  subgraph application["Application read path"]
    valuation["Portfolio aggregation and valuation"]
    api["Fastify REST / OpenAPI"]
    client["Generated client and TanStack Query"]
    ui["React portfolio UI"]
  end

  ibkr --> ibkrAdapter
  alpaca --> alpacaAdapter
  ibkrAdapter --> observations
  alpacaAdapter --> observations
  observations --> positionSync
  observations --> cashSync
  positionSync --> repository
  cashSync --> repository
  repository --> prisma
  prisma --> postgres
  postgres --> valuation
  valuation --> api
  api --> client
  client --> ui
```

Application use cases depend on the repository port. The composition root
connects that port to the Prisma adapter, keeping Fastify and Prisma out of
domain and application code. Provider DTOs and errors remain inside their
broker adapters; the browser receives normalized API representations and never
broker credentials or raw provider responses.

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

Architecture decisions are accepted through ADR-012. The Auth0 code boundary,
external-identity mapping, and application-owned account authorization are
implemented. Step 6 is complete: the Auth0 tenant, 2FA policy, account
authorization, memory-only token handling, logout, and trusted local HTTPS
session restoration have been verified. Step 7 IBKR paper-account contract
validation is complete. Step 8 selects Client Portal Gateway as the primary
fresh-data path for personal use and Flex Web Service as the unattended delayed
fallback. The backend now classifies CPGW as ready, login-required,
reauthentication-required, disconnected, conflicting, or unavailable, and the
UI provides recovery guidance through the generated API client. A whole-share
paper position has also traversed the Flex adapter,
database, API, and UI with exact decimals and broker-reported provenance. Flex
report availability lag remains visible: its report date is shown separately
from synchronization time and is not presented as a live quote. Step 9 is
complete with ownership-scoped AES-256-GCM credential lifecycle, non-secret
audit events, authenticated registration and disconnection, and opt-in
unattended Flex synchronization with bounded retries.

Step 11 is complete. A standalone Saxo OpenAPI simulation account
successfully exposed read-only accounts and balances, but Saxo support confirmed
that stock and ETF market data in SIM requires linking a funded live Saxo
account. The unlinked developer account is limited to Forex, so Saxo is not a
suitable second-provider proof under the no-live-account constraint. An Alpaca
paper-only account has now returned a populated BTC/USD position through the
official paper positions API. The response preserves an explicit crypto asset
class, fractional quantity, and exact financial values encoded as decimal
strings. Account metadata, stable asset identity, authentication failure, and
rate-limit semantics have also been validated. Alpaca paper-only is selected
for the bounded Step 11 implementation proof; live Alpaca integration remains
out of scope. The read-only adapter, encrypted paper-credential lifecycle,
position synchronization, and multi-account portfolio view are implemented.
Local acceptance verified one current Alpaca paper position alongside one
current IBKR Flex position. IBKR CPGW was independently unavailable during its
maintenance window; that does not invalidate the persisted cross-broker proof.
No broker credential, account identifier, or raw response payload is stored in
the repository.

Step 12 is complete. The authenticated SPA renders persisted positions
immediately, requests a non-blocking background refresh, polls only while that
run is active, and refetches positions on completion. Refresh requests coalesce
per user. Automatic requests respect a configurable minimum interval, while an
explicit user refresh starts immediately unless a run is active. Alpaca and an
available IBKR Client Portal Gateway synchronize independently; scheduled Flex
remains the delayed IBKR fallback. An optional single-process scheduler requests
the same workflow at API startup and periodically without introducing a queue.
Local real-broker acceptance verified automatic and explicit refreshes,
successful Alpaca and CPGW updates, retained IBKR positions during Gateway
failure, independent Alpaca progress, warning freshness, and recovery to a
successful current state after reconnecting CPGW.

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
the API and web development servers together. Mock accounts are hidden by
default and are exposed to the aggregate API only by this explicit mock-mode
command. Real-broker development commands never enable them. Press `Ctrl+C` to stop both
application servers; the PostgreSQL container remains available for later
runs.

The equivalent individual setup steps are documented below for troubleshooting
or running each application separately.

Authenticated browser sessions request portfolio synchronization after login
and every five minutes while open. To additionally request Alpaca and available
IBKR Client Portal synchronization at API startup and periodically, set
`PORTFOLIO_SYNC_INTERVAL_MINUTES` to at least `5`. Use
`PORTFOLIO_SYNC_MIN_INTERVAL_SECONDS` (minimum `30`, default `60`) to control
the per-user automatic-refresh coalescing window. The portfolio page's explicit
**Refresh** action bypasses that interval while active-run coalescing still
prevents overlapping work. These settings do not change the separate,
delayed Flex schedule configured by `IBKR_FLEX_SYNC_INTERVAL_MINUTES`.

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

### Local IBKR CPGW and Flex flow

For the primary fresh-data path, start Client Portal Gateway, sign in through
its IBKR-hosted browser page, and run:

```bash
npm run portfolio:sync-ibkr-cpgw -- '<exact-auth0-user-id>'
npm run dev:ibkr
```

Enable unattended delayed-fallback synchronization by setting an interval of
at least 15 minutes before starting the API:

```dotenv
IBKR_FLEX_SYNC_INTERVAL_MINUTES=60
```

The scheduler runs once after API startup and then at the configured interval.
It processes registered owners sequentially, prevents overlap, and makes at
most three attempts for canonical retryable broker failures. Non-retryable
failures preserve the last valid positions and update resource freshness. Flex
remains the explicitly labeled delayed fallback; this does not contact or
silently replace the fresh CPGW path.

Scheduled diagnostics contain aggregate owner, success, and failure counts
only. Registration, replacement, disconnection, and provider authentication
failure create non-secret audit events. The authenticated credential lifecycle
API at `/api/broker-connections/ibkr-flex/credential` never returns a stored
credential.

Local paper-account operators may disconnect with:

```bash
npm run ibkr:flex:disconnect -- '<exact-auth0-user-id>'
```

Disconnection is idempotent and stops future Flex synchronization while
preserving the last valid portfolio state. It removes only the application's
encrypted copy; delete or regenerate the token in IBKR Client Portal to revoke
it at the provider.

The CPGW command discovers the signed-in account, reads the uncached positions
resource, preserves the original JSON decimal tokens before exact-decimal
normalization, and reconciles the result into PostgreSQL. If the Gateway is
unavailable, rejects the positions resource, or returns malformed/unsupported
position data, synchronization records a failed refresh and retains the last
valid positions. Set
`IBKR_CPGW_ACCOUNT_ID` when the Gateway exposes more than one account.

The CPGW portfolio timestamp identifies the provider's portfolio request; it is
not presented as the age of the underlying market quote.

After completing the secret-safe Flex setup described in
[`docs/integrations/ibkr-paper-account-validation.md`](docs/integrations/ibkr-paper-account-validation.md),
generate a local paper-data encryption key, add it to the ignored `.env`, and
register the Flex credential for its owning Auth0 user:

```bash
openssl rand -base64 32
```

```dotenv
BROKER_CREDENTIAL_KEY_VERSION=local-v1
BROKER_CREDENTIAL_KEY_BASE64=<paste-the-generated-value>
```

Apply the credential migration and register without putting the Flex token in a
command argument:

```bash
npm run db:deploy --workspace @portfolio-decision-assistant/api
npm run ibkr:flex:register -- '<exact-auth0-user-id>'
```

The registration command reads the ignored `.local/ibkr/flex.env`, encrypts the
token and query ID with AES-256-GCM, and stores only ciphertext plus non-secret
key metadata in PostgreSQL. The key remains outside the database. This local
`.env` key flow is for paper-account development; a production deployment must
inject the key through its selected secret manager. Routine Flex synchronization
loads and decrypts the credential owned by the selected user from PostgreSQL; it
does not read `.local/ibkr/flex.env`.

Synchronize the latest paper-account report and start the application with:

```bash
npm run portfolio:sync-ibkr-flex -- '<exact-auth0-user-id>'
npm run dev:ibkr
```

Synchronization is manual during Step 8. Run
`npm run portfolio:sync-ibkr-cpgw -- '<exact-auth0-user-id>'` while the local
Gateway session is ready, or
`npm run portfolio:sync-ibkr-flex -- '<exact-auth0-user-id>'` only when you want
to retrieve and persist a new Flex report. Use the same Auth0 subject established
during the local authentication setup. Restarting the application or reloading
the browser does not require another synchronization; `npm run dev:ibkr` serves
the latest state already stored in PostgreSQL.

The Flex synchronization retrieves the report directly from IBKR, normalizes it
behind the broker adapter, reconciles it into local PostgreSQL, grants the
explicitly selected local Auth0 user access, and writes an ignored
`.local/ibkr/web.json` containing the selected provider and account resource.
`dev:ibkr` loads that file and starts the normal API and SPA; it does not add a
separate testing screen.

To verify the local CPGW connection status, start the provider-supplied Gateway
from its extracted directory before running `dev:ibkr`:

```bash
export IBKR_CPGW_DIR="/absolute/path/to/clientportal.gw"
cd "$IBKR_CPGW_DIR"
./bin/run.sh root/conf.yaml
```

`IBKR_CPGW_DIR` is a developer-shell convenience variable rather than an
application `.env` setting: the application connects to the running Gateway but
does not launch it or consume its installation path. The launcher resolves its
`dist/` runtime files relative to the current directory, so run it from the
extracted Gateway directory rather than invoking `bin/run.sh` from the project
directory.

Keep the Gateway terminal running. In another terminal, verify that it is
listening before synchronizing:

```bash
curl -k https://127.0.0.1:5000/v1/api/iserver/auth/status
```

Open `https://localhost:5000`, accept the certificate warning only for that
exact local address, and complete the paper-account login on IBKR's page. The
backend calls CPGW through the separately configured literal-loopback URL in
`IBKR_CPGW_BASE_URL`; the checked default is
`https://127.0.0.1:5000/v1/api/`. If CPGW uses another port, update both URLs
consistently.

After signing in to the application, the portfolio page should report **IBKR
Gateway connected**. Stopping CPGW and checking again should report that the
Gateway is unavailable. Restarting it without an active brokerage session may
report login-required or disconnected guidance, depending on the status CPGW
returns. The API exposes only canonical connection state and its check time; it
does not forward CPGW response details. Only explicitly configured IBKR
portfolio providers can use this account-authorized status route.

The portfolio page's **Refresh** and **Try again** buttons refetch that persisted
state from the Fastify API. They do not contact IBKR or generate a new Flex
report. Automated Flex synchronization is enabled only when
`IBKR_FLEX_SYNC_INTERVAL_MINUTES` is configured; these buttons never initiate
broker ingestion directly.

The adapter accepts empty reports and the empirically validated stock-like
summary position shape. It rejects unsupported categories and malformed rows
without replacing the last valid portfolio state. Flex values are reporting
data, not live prices; do not use a live account to bypass further validation.

IBKR Client Services confirmed that the paper simulator does not support
cash-quantity fractional orders. A whole-share paper order supplied the first
populated-report validation; fractional precision is tested separately with
synthetic exact-decimal fixtures. This limitation does not apply to the
developer's previously successful live cash-quantity purchases.

The portfolio API now requires an Auth0 access token and verifies
application-owned account access. It remains deliberately restricted to
loopback interfaces until a production Auth0 tenant, 2FA policy, HTTPS, and
deployment configuration have been verified. Do not use it with real financial
data or expose it to a network before those controls are in place.

### Local Alpaca paper flow

Create the ignored credential file `.local/alpaca/paper.env` and restrict its
permissions:

```dotenv
ALPACA_PAPER_KEY_ID=<paper-key-id>
ALPACA_PAPER_SECRET_KEY=<paper-secret-key>
```

```bash
chmod 600 .local/alpaca/paper.env
npm run db:deploy --workspace @portfolio-decision-assistant/api
npm run alpaca:paper:register -- '<exact-auth0-user-id>'
npm run portfolio:sync-alpaca-paper -- '<exact-auth0-user-id>'
npm run dev:ibkr
```

Registration encrypts the paper credential with the existing
`BROKER_CREDENTIAL_KEY_BASE64` configuration. Synchronization calls only the
Alpaca paper host with GET requests, stores canonical positions, and grants the
selected user ownership of the synchronized account. The portfolio page lists
Alpaca and IBKR accounts separately, including their own freshness and
provenance. It deliberately shows no combined cross-currency total.

To remove the application's encrypted credential copy:

```bash
npm run alpaca:paper:disconnect -- '<exact-auth0-user-id>'
```

This is idempotent and preserves the last valid portfolio state. Delete the API
key in Alpaca's paper dashboard as well to revoke it at the provider.

### Auth0 local setup

Create an Auth0 Single Page Application and an Auth0 API. Configure the SPA
with `https://portfolio-assistant.test:5173` as an allowed callback URL, logout
URL, and web origin. Use the API identifier as the audience. Then replace the
Auth0 placeholders copied from `.env.example` into `.env`:

```dotenv
AUTH0_DOMAIN=your-tenant.eu.auth0.com
AUTH0_AUDIENCE=https://portfolio-decision-assistant-api
VITE_AUTH0_DOMAIN=your-tenant.eu.auth0.com
VITE_AUTH0_CLIENT_ID=your-spa-client-id
VITE_AUTH0_AUDIENCE=https://portfolio-decision-assistant-api
```

The backend values validate access tokens. The `VITE_` values are public SPA
configuration and must match the same Auth0 tenant and audience; they are not
client secrets. Configure the tenant's required 2FA policy before treating the
setup as production-ready.

Under **Security > Multi-factor Auth**, enable **Allow Users to Skip MFA on
Trusted Browsers** and **Remember browser by default**, then select deliberate
idle and maximum trusted-browser lifetimes. This still requires MFA for a fresh
or expired session, but prevents every silent session restoration after a page
reload from requesting another authenticator code. If a Post-Login Action
enables MFA separately, ensure it does not override trusted-browser remembrance.

Before starting the authenticated local application for the first time, install
`mkcert` and `libnss3-tools`. On Ubuntu/Debian:

```bash
sudo apt-get update
sudo apt-get install -y mkcert libnss3-tools
```

Then run:

```bash
npm run dev:https:setup
```

The setup creates a locally trusted certificate under the ignored
`.local-certs/` directory and adds the reserved `portfolio-assistant.test`
hostname to `/etc/hosts`; it may request `sudo` for trust-store and hosts-file
changes. Generated certificates and private keys must never be committed.
Subsequent `npm run dev:mock` invocations detect this setup automatically and
serve the SPA at `https://portfolio-assistant.test:5173`. If the setup is absent,
the command retains the `http://localhost:5173` fallback.

After the first login, open **User Management > Users** in the Auth0 dashboard
and copy the user's exact **User ID**. Grant that identity access to the
deterministic local account without adding, removing, or changing its connection
prefix:

```bash
npm run auth:grant-mock --workspace @portfolio-decision-assistant/api -- '<exact-auth0-user-id>'
```

The prefix depends on how the user authenticated. A database user may have an
ID such as `auth0|...`, while a Google user may have an ID such as
`google-oauth2|...`. Keep the entire value inside quotes because the `|`
character otherwise has special meaning in a shell. Do not prepend `auth0|` to
an ID that already starts with another connection prefix; the stored identity
must exactly match the access token's `sub` claim.

This local command creates the external-identity mapping when necessary and
assigns `MOCK-ACCOUNT-001` to its application-owned user. It never stores an
Auth0 access token.

Run the repeatable local authentication checks with:

```bash
npm run verify:auth
```

The command verifies the API's `401`, `403`, authorized `200`, and sanitized
identity-provider `503` behavior, along with the SPA authentication boundary,
logout wiring, and in-memory token-cache configuration. It does not automate a
real Auth0 or Google login, enter an MFA code, or inspect hosted tenant settings.
After the automated checks pass, it prints the short manual checklist required
to finish the live Auth0 acceptance test.

#### Local session-restoration limitation

Auth0 access tokens intentionally remain in memory rather than persistent
browser storage. A full page reload therefore asks Auth0 to restore the session
silently. Auth0 cannot skip user consent when the callback uses `localhost`, so
that silent request may return `consent_required` even when third-party cookies
are allowed and **Allow Skipping User Consent** is enabled for the API. The
trusted `portfolio-assistant.test` development origin above avoids that
localhost-specific limitation without persisting tokens.

Do not switch the SPA token cache to `localStorage` solely to hide this local
limitation. Never use a public tunnel while the application is restricted to
loopback operation.

The completed Auth0 and 2FA acceptance checks are recorded under
[Step 6 of the implementation plan](docs/initial-implementation-plan.md#step-6-verification-completed).

Run the applications in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

The API listens on `http://127.0.0.1:3000` by default and exposes:

- `GET /health`
- `GET /api/portfolio/providers/:provider/accounts/:providerAccountId/positions`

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

### Local development FAQ

#### Why does refreshing the application ask for another authenticator code?

Auth0 may be allowed to remember trusted browsers without selecting that option
for new sessions. In **Security > Multi-factor Auth**, enable both **Allow Users
to Skip MFA on Trusted Browsers** and **Remember browser by default**, choose
appropriate idle and maximum lifetimes, save the settings, then sign out and
complete MFA once more. A reload on
`https://portfolio-assistant.test:5173` should then restore the unexpired
session without another challenge.

If the prompt continues, check whether a Post-Login Action overrides trusted
browser remembrance and whether the browser blocks the Auth0 tenant's
third-party session cookie. Do not work around either problem by moving tokens
to `localStorage`; see [Auth0 local setup](#auth0-local-setup) for the intended
memory-only configuration.

### Browser end-to-end tests

Playwright covers browser behavior that component and API tests cannot prove
together: the sign-in UI boundary, protected portfolio rendering, session
restoration after reload, logout, and the absence of tokens in `localStorage`.
Install its pinned Chromium build once per Playwright version:

```bash
npm run test:e2e:install
```

```bash
npm run test:e2e
```

To watch the scenarios execute sequentially in a visible browser, use:

```bash
npm run test:e2e:watch
```

This demonstration mode uses one worker, slows browser actions to 900 ms, and
holds each scenario's final state for 2.5 seconds. These delays apply only to
the watch command; the normal headless suite remains fast.

Playwright starts the mock environment with a test-only frontend authentication
adapter and intercepts the portfolio request with a canonical fixture. Its
public scenario verifies the real signed-out application UI, while authenticated
scenarios begin with explicit stubbed authentication state. No fake credential
form or Auth0 protocol simulation is involved. The test adapter is selected
only when Playwright starts Vite with `PDA_E2E_MOCKS=true`, so normal development
and production builds continue to use the real Auth0 SDK.

The E2E Vite server uses `https://portfolio-assistant.test:5174`, independently
of the normal development server on port `5173`, so the suite can run while the
regular application remains open.

This suite proves application behavior around the authentication boundary, but
it does not claim to test Auth0, OAuth, hosted MFA, audience configuration, or
provider cookies. Those remain manual acceptance checks against the configured
Auth0 tenant. The E2E suite stays separate from `npm run verify` because it
requires the local HTTPS setup and a browser process.
