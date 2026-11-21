# Initial Implementation Plan

## Purpose

The first implementation should validate the accepted architectural boundaries with the smallest useful end-to-end portfolio flow. It should not attempt to establish every future module or infrastructure concern in advance.

```text
Mock broker
    -> canonical positions
    -> portfolio use case
    -> repository contract
    -> Prisma / PostgreSQL
    -> Fastify endpoint / OpenAPI
    -> generated TypeScript client
    -> TanStack Query
    -> React portfolio view
```

No real broker credentials, background synchronization, trading behavior, alerts, or historical analytics are part of this slice.

## Resolved contract decisions

[ADR-008](adr/008-canonical-models-api-contracts-snapshot-coherence.md) resolves the implementation-facing contract questions identified during planning:

1. Exact financial values cross JSON/OpenAPI boundaries as validated decimal strings.
2. Broker-owned canonical observations are distinct from portfolio-owned current state and historical models.
3. TypeBox Fastify route schemas are the authored HTTP schema source; `@fastify/swagger` generates OpenAPI and Orval generates the frontend client, TanStack Query integration, and Zod schemas where needed.
4. Standard snapshots require an explicit coherent valuation input set and retain per-input freshness/as-of metadata. Snapshot implementation remains deferred from this slice, but its eligibility semantics are no longer undefined.

## IBKR discovery outcome

The IBKR discovery spike is recorded in
[`docs/integrations/ibkr-api-discovery.md`](integrations/ibkr-api-discovery.md).
It changes the sequencing, not the scope, of the mock vertical slice:

- Accounts and positions are the initial candidate broker core, not a universal
  contract proven across providers.
- The mock scenarios should reflect documented IBKR precision, missing-data,
  freshness, partial-failure, and absence semantics without exposing IBKR DTOs.
- The initial product target is scheduled portfolio synchronization suitable
  for monitoring and decision support, not a continuously connected broker
  feed.
- Flex Web Service is the first production IBKR ingestion candidate because it
  best fits unattended, read-only, hosted synchronization. Its report coverage,
  as-of semantics, corrections, and freshness require a focused proof of
  concept after the mock slice.
- CPGW Web API is the preferred empirical path for validating current account
  and position response semantics, but not a hosted production deployment.
- A production IBKR adapter remains deferred. Selecting Flex, a user-local
  connector, operated gateways, third-party OAuth, or a different target
  audience requires an explicit architecture decision when the evidence is
  available.

## Slice scope

Implementation status:

- [x] Workspace foundation
- [x] Canonical position contract and mock broker
- [x] Portfolio synchronization use case
- [x] Read API and OpenAPI contract
- [x] Generated client and portfolio view
- [x] Authentication and authorization foundation

### 1. Workspace foundation

- Establish the monorepo workspace and shared TypeScript/tooling configuration with the minimum scripts needed to build, test, lint, and type-check both applications.
- Create `apps/api` and `apps/web` as separate applications without introducing a generalized internal package architecture prematurely.

### 2. Canonical position contract and mock broker

- Define the minimal broker account and position data required by the slice.
- Represent quantities, prices, and monetary values exactly.
- Model unavailable values distinctly from zero and include only provenance needed by the displayed values.
- Implement a deterministic read-only mock broker adapter returning canonical normalized data.
- Add contract tests covering precision and missing-data behavior.

### 3. Portfolio synchronization use case

- Add the local PostgreSQL development path, Prisma schema, and migration workflow when the first persistence model exists.
- Add a portfolio-owned repository contract and Prisma implementation.
- Implement one explicit application use case that obtains mock positions and reconciles them idempotently into current portfolio state.
- Scope the database transaction to the valid positions resource update and its freshness metadata.
- Add tests proving repeated equivalent synchronization does not duplicate data and failures do not replace prior valid state.

### 4. Read API and contract

- Expose the persisted portfolio positions through a small Fastify route adapter.
- Keep the application use case callable without Fastify.
- Validate request and response boundaries and generate the OpenAPI contract from the selected source of truth.
- Return freshness and unavailable-value semantics needed by the UI.

### 5. Generated client and portfolio view

- Generate the frontend TypeScript client from OpenAPI.
- Fetch positions through TanStack Query without copying server state into Zustand.
- Render a small accessible positions view with loading, empty, error, stale, unavailable, and success states supported by the API.
- Use semantic design tokens and verify system, light, and dark themes.

### 6. Authentication and authorization foundation

- Keep the unauthenticated mock vertical slice bound to loopback interfaces
  only until this step is complete.
- Integrate Auth0 according to
  [ADR-009](adr/009-auth0-user-identity.md), keeping its SDKs and claims inside
  frontend and backend authentication adapters.
- Add the application-owned user, external-identity mapping, authenticated
  principal, and account-ownership model required by ADR-003. Auth0 owns its
  upstream login session; add application session persistence only if a
  demonstrated server-side requirement needs it.
- Enforce authentication and portfolio/broker-account authorization at the
  backend boundary.
- Configure and verify the strong-authentication and 2FA path without weakening
  the server-side security model.
- Add API security contracts and tests for unauthenticated, unauthorized, and
  authorized access.
- Complete this step before remote deployment, persistent real broker
  credentials, or access to real financial data.

#### Step 6 verification completed

The code foundation and external Auth0 verification are complete:

- Create and configure the Auth0 SPA and API with matching issuer and audience
  values and the documented local callback, logout, and web-origin URLs.
- Select an Auth0 plan and tenant policy that satisfy ADR-003, enable 2FA, and
  verify a fresh login requires the configured second factor.
- Run the complete local application, create a test identity, and grant it
  access only to the provider-qualified `mock / MOCK-ACCOUNT-001` account.
- Verify the acceptance matrix: no token returns `401`, a valid non-owner
  returns `403`, an owning user returns `200`, and an unavailable identity
  provider returns `503` without exposing token or verification details.
- Verify login restoration on a verifiable HTTPS origin, logout, and the absence
  of authentication tokens in `localStorage`, application logs, and
  client-visible errors. Auth0 may return `consent_required` during silent
  authentication on `localhost`; do not weaken memory-only token storage to
  make that local-only behavior pass.
- Record the tenant and MFA verification outcome without committing tenant
  secrets or access tokens, then mark Step 6 complete.

Verification recorded on 2026-09-05: a fresh hosted login required the
configured second factor; an authenticated non-owner received `403`; an owner
with an exact provider-prefixed identity grant received `200` and the mock
positions; logout removed the protected UI; and browser `localStorage`
contained only the theme preference. Automated checks cover missing-token
`401`, authorized `200`, non-owner `403`, sanitized identity-provider `503`,
logout wiring, and memory-only token caching. The initial `localhost` silent-auth
attempt returned `consent_required`, as expected for that unverifiable origin.

The local HTTPS development setup maps the reserved
`portfolio-assistant.test` hostname to `127.0.0.1`, creates a locally trusted
certificate with `mkcert`, and serves Vite directly over HTTPS while retaining
its `/api` proxy to the loopback backend. Session restoration was subsequently
verified at `https://portfolio-assistant.test:5173` without persisting Auth0
tokens in browser storage. Certificates and private keys remain ignored and
must not be committed.

#### Authentication session-restoration follow-up completed

On 2026-10-31, local session restoration was rechecked after page reloads began
requiring another authenticator code. The Auth0 tenant allowed users to skip MFA
on trusted browsers, but **Remember browser by default** was disabled. Enabling
that setting, completing MFA once, and reloading the trusted
`https://portfolio-assistant.test:5173` origin restored the existing session
without another authenticator challenge.

The SPA continues to use its in-memory token cache; no access or refresh token
was moved to `localStorage`. Keep the trusted-browser setting and its deliberate
idle and maximum lifetimes in the Auth0 setup checklist. Recheck blocked
third-party cookies, tenant session lifetime, and Post-Login MFA Actions if the
behavior regresses in another supported browser.

Step 7 may now begin.

## Post-slice roadmap

The mock vertical slice proves the application boundaries but does not yet make
the product a broker aggregator. The next milestones deliberately validate one
real broker before introducing a second provider and cross-broker behavior.

### 7. IBKR paper-account contract validation

Status: **complete** for the bounded paper-account discovery spike. The
allowlisted, secret-safe CPGW inspection workflow is documented in
[`docs/integrations/ibkr-paper-account-validation.md`](integrations/ibkr-paper-account-validation.md).
After browser login, an independent backend process has validated account
discovery and a populated `200` response from the uncached
`/portfolio2/{accountId}/positions` endpoint. The earlier `403` was traced to
the inspector's missing `User-Agent`, not a requirement to copy browser cookies
or credentials. A closed-market two-sample probe confirmed that portfolio
request timestamps advanced. A later market-hours probe observed both price and
market-value changes across a 20-second interval while quantity remained
unchanged, proving that changing intraday valuations can reach an independent
backend process. It did not establish tick-by-tick delivery, maximum latency,
or real-time versus delayed entitlement. CPGW's local operation and interactive
reauthentication remain Step 8 inputs.
Synthetic contract checks now cover account-ID conflicts, observed stock-like
position-field validation, legacy pagination boundaries, and failure handling
without using or retaining financial values. The Web API's JSON-number fields
still require a lossless conversion strategy before any production
normalization; real null/absent values and multi-position completeness have not
been empirically validated. These are production-adapter acceptance criteria,
not reasons to keep the bounded discovery spike open.

- Completed: exercise account and position reads against an IBKR paper account
  through Client Portal Gateway (CPGW).
- Completed for the observed stock-like contract: validate identifiers,
  response shapes, uncached request timestamps, changing valuation fields,
  pagination control flow, and non-empty failure semantics. Exact conversion,
  provider missing-value cases, entitlement state, and session operations move
  to the selected production adapter's acceptance work.
- Completed: keep provider DTOs and authentication behavior inside the IBKR
  integration boundary; update canonical contracts only when evidence requires
  it.
- Completed: record differences from the discovery assumptions before
  implementing a production adapter.

### 8. IBKR production ingestion decision

Status: **decision and command-driven ingestion slice complete; operational
policy follow-up remains**.
[ADR-011](adr/011-ibkr-production-access-model.md) selects CPGW as the primary
fresh-data source for this personal-use topology and Flex Web Service as the
unattended delayed fallback. Third-party OAuth is outside the active roadmap
unless the project later becomes an eligible business-backed product. The
paper account can generate the configured Open Positions Flex Query, and the
isolated backend client has successfully
authenticated with a Flex token and retrieved both empty and populated XML
reports. Token and query configuration remains local, ignored, and absent from
logs. Both report shapes have traversed the broker adapter and local
synchronization path. Broader report semantics and operational suitability
still require validation.

A whole-share paper order has executed and appeared in a completed Flex
statement whose `toDate` includes the execution date. The populated stock-like
summary row is normalized with exact decimal fields and broker-reported
provenance; one position has synchronized to the local database. The earlier
`1004` incomplete response and delayed statement availability establish
observable reporting lag, but not yet its upper bound. The Flex report date is
a calendar date, not a precise observation timestamp. It is now stored and
displayed separately from synchronization time; an acceptable reporting-lag
policy remains to be decided before production use.

The backend now probes CPGW through its authenticated-session status endpoint
and exposes canonical `ready`, `authentication-required`, `reauthentication-required`,
`session-disconnected`, `session-conflict`, and `unavailable` states. The account-authorized React UI consumes that contract through the generated client and
provides state-specific recovery guidance. It never collects IBKR credentials or exposes raw
Gateway responses. Gateway startup and IBKR browser login remain manual.

The read-only CPGW adapter now bootstraps account discovery, reads the uncached
positions resource, preserves JSON numeric lexemes before exact-decimal
conversion, and normalizes only the empirically validated stock-like shape.
Resource failures and malformed or unsupported observations fail the positions
refresh, allowing generic synchronization to record failure while preserving
prior valid state. A local command selects an explicitly configured account
when necessary, synchronizes it, grants the selected local Auth0 owner, and
prepares the existing UI configuration.

The Step 8 integration is intentionally command-driven: a developer runs
`npm run portfolio:sync-ibkr-flex -- '<exact-auth0-user-id>'` to import a new
report and explicitly grant its local ownership, while `dev:ibkr` and the SPA's
Refresh action only read the latest persisted state. Automatic scheduling
remains part of Step 9.

- Run the focused Flex Web Service proof of concept identified by the IBKR
  discovery spike.
- Confirm report coverage, current-position suitability, as-of semantics,
  corrections, availability delay, credential handling, and operational limits.
- Continue measuring report availability delay and define an acceptable
  fallback freshness policy before production use.
- Completed: compare Flex with a user-local CPGW connector and approved direct
  OAuth. CPGW is selected for fresh personal use; OAuth is outside the active
  roadmap because third-party approval expects a business-backed vendor.
- Completed: implement the read-only CPGW positions adapter, lossless
  JSON-number conversion, synchronization orchestration, and prior-state
  preservation.
- Decide whether a local launcher is justified after the manual startup and
  login recovery experience has been exercised through the status UI.
- ADR-010 records the provider-required Flex token-in-query exception for
  backend-to-backend HTTPS only; its production controls are not yet implemented.
  ADR-011 records the production access model.

### 9. First real broker integration: IBKR

- The whole-share paper position has validated the initial stock-like summary
  row mapping. Continue to fail closed for other categories or malformed rows;
  do not use live holdings as the default fixture or commit a raw report.
- IBKR Client Services confirmed that cash-quantity fractional orders are not
  supported by the paper simulator. Use whole-share paper orders for empirical
  populated-report validation and synthetic exact-decimal fixtures for
  fractional precision; do not infer equivalent live/paper execution support.
- Completed: implement the selected read-only IBKR adapter behind the existing
  broker capabilities and canonical observation contracts.
- Completed: add encrypted credential handling, connection ownership, and
  authorization under the security model established in Step 6. ADR-012 selects
  versioned AES-256-GCM application-layer encryption. Registration replaces a
  user's Flex credential without secret-bearing arguments or output, and manual
  synchronization now loads that user's encrypted credential from the vault.
  Authenticated status, replacement, idempotent disconnection, provider
  revocation guidance, and non-secret audit events complete the lifecycle.
- Completed: add opt-in idempotent scheduled Flex synchronization with bounded
  canonical-error retries, overlap prevention, sequential owner processing, and
  explicit resource freshness. No queue is introduced.
- Completed: validate normalization, reconciliation, failure preservation, and API/UI
  behavior with paper-account data before permitting real account data.
- Completed: operational documentation and count-only observability without logging broker
  credentials, tokens, account identifiers, or sensitive payloads.

### 10. Near-real-time delivery evaluation

Status: **complete as an evaluation; streaming deferred**. The current product
does not have a demonstrated requirement for continuous second-level browser
updates. During local CPGW validation, returning to the application after the
IBKR-hosted login caused the connection state to refresh promptly. This matches
the existing TanStack Query behavior: connection data becomes stale after 30
seconds and is refetched when the application window regains focus. Initial
page loading, focus refetching, and the explicit Refresh/Check connection
actions cover the interactive workflow, while scheduled Flex synchronization
covers the unattended delayed fallback.

The current latency requirement is therefore: refresh persisted portfolio and
connection state when the user opens or returns to the application, with an
explicit manual refresh available. The product does not currently require an
idle, continuously visible page to update within seconds. SSE and upstream IBKR
streaming remain deferred until user evidence demonstrates that requirement.
No ADR is needed because no lasting streaming architecture was adopted.

- Completed: establish a product requirement for update latency before adding
  streaming.
- Deferred as unjustified: spike Server-Sent Events (SSE) with deterministic
  mock updates after authentication and account authorization are available.
- If later justified, prefer small authorized invalidation notifications that
  cause TanStack Query to refetch through the generated REST client, avoiding a
  second full portfolio data contract.
- If later justified, evaluate reconnects, heartbeats, event coalescing,
  stale-state behavior, and connection limits.
- Continue to treat upstream broker streaming and backend-to-browser SSE as
  separate concerns. Evaluate the TWS SDK only if scheduled/Flex ingestion
  cannot meet the demonstrated latency requirement and its gateway operations
  are acceptable.
- Record an ADR before adopting a lasting streaming or gateway deployment
  architecture. This milestone may be deferred while aggregation proceeds if
  scheduled synchronization meets product needs.

### 11. Second broker integration and aggregation proof

Status: **complete**. Alpaca paper-only is selected for the bounded Step 11
aggregation proof. This decision does not select or authorize a live Alpaca
integration.

Discovery recorded on 2026-10-30:

- Trading 212 has an official positions API, paper environment, permission-scoped
  read-only keys, and IP restrictions. Its paper API nevertheless requires a
  fully registered brokerage profile with identity and tax verification. It
  remains technically feasible but was not chosen for this discovery because
  opening another regulated brokerage profile solely for development was not
  justified.
- DEGIRO explicitly provides no supported retail API and disallows unofficial
  wrappers or custom scripts that connect to an account. File import was
  considered and rejected as a product experience, so DEGIRO is not a Step 11
  automatic-integration candidate unless the provider introduces a supported
  API.
- A free Saxo OpenAPI simulation account was created without live brokerage
  onboarding or funding. A 24-hour SIM token successfully called
  `GET /port/v1/accounts/me` and `GET /port/v1/balances/me`; the simulated
  account currency is EUR and `OpenPositionsCount` was zero.
- SaxoTraderGO SIM exposes Stocks and ETFs in its product-selection UI and can
  discover the EUR-listed VUAA instrument. A one-share virtual limit order was
  rejected because the trial account had no commission configuration for that
  instrument.
- Saxo OpenAPI support confirmed that stock and ETF market data in SIM requires
  connecting a funded live Saxo account; otherwise the standalone developer
  simulation account is limited to Forex instruments. Opening and funding a
  live account solely for this proof is not justified, so Saxo is blocked under
  the current no-live-account constraint.
- Alpaca documents that anyone globally can create a paper-only account using
  an email address, without opening a live brokerage account. Its separate
  paper API supports simulated US stocks and ETFs and is the next discovery
  candidate.
- An Alpaca paper-only account was created with MFA and no live brokerage
  onboarding. A small simulated BTC/USD position filled while equity markets
  were closed, and `GET https://paper-api.alpaca.markets/v2/positions`
  successfully returned it. The sanitized response established `BTCUSD` as the
  provider symbol, `crypto` as the explicit asset class, `long` as the side,
  fractional quantity support, and decimal-string encoding for quantity,
  average entry price, current price, market value, and unrealized profit/loss.
  No financial values or provider identifiers are retained in this document.
- The crypto observation is sufficient to validate transport, authentication,
  provider classification, exact-value parsing, and the basic positions
  capability. It must remain crypto in the canonical model and must not be
  presented as an ETF. Cross-currency aggregation remains deferred to Step 13.
- `GET /v2/account` reported an active USD paper account with crypto active and
  no account, trading, transfer, or user-suspension blocks. Account and provider
  identifiers were excluded from the observation.
- `GET /v2/assets/BTCUSD` reported the display symbol `BTC/USD`, active crypto
  classification, the `CRYPTO` venue, fractional support, and exact decimal
  strings for minimum order size, trade increment, and price increment.
- Invalid paper credentials returned HTTP `401`. Successful position requests
  returned explicit limit, remaining, and Unix-reset rate-limit headers; the
  observed request limit was 200.
- The populated position shape exposes stable asset identity, asset class,
  exchange, side, exact quantity, entry price, current and prior price, cost
  basis, market value, and unrealized P&L fields. It does not expose a position
  currency or provider observation timestamp. The adapter must not invent
  either: account-calculated monetary values use the independently retrieved
  account currency, while application synchronization time remains distinct
  from broker-reported freshness.
- Alpaca paper credentials are isolated from live credentials and the adapter
  will pin its base URL to `https://paper-api.alpaca.markets`. The public adapter
  will expose only read capabilities and its HTTP client must not implement
  order methods. Live Alpaca credentials, live-account onboarding, and order
  execution are outside this proof.
- Tokens, account keys, account IDs, and raw provider responses remain local
  and must not be copied into documentation, source control, logs, screenshots,
  or chat. The application integration remains read-only even though Saxo's SIM
  platform itself supports virtual order placement.

Implement the Alpaca paper-only proof:

1. Define the smallest Alpaca paper client and provider DTO boundary for the
   validated account, asset, and positions reads; do not add order operations.
2. Pin the client to the paper host and contain paper credentials using the
   existing secret-handling and ownership boundaries without logging them.
3. Normalize the validated crypto observation explicitly, extending canonical
   asset classification only where the evidence requires it.
4. Add boundary tests for decimal strings, absent position currency and
   timestamp, `401`, rate limits, malformed data, and prior-state preservation.
5. Synchronize the Alpaca paper account alongside IBKR and show both positions
   with provider provenance and independent freshness, without calculating a
   cross-currency total.

The implementation includes all five items above: a GET-only paper-host adapter,
encrypted provider-specific credential lifecycle, explicit crypto
normalization, boundary coverage, and an ownership-scoped multi-account API and
UI. Local acceptance verified a current Alpaca paper position and a current
IBKR Flex position through synchronization, persistence, the aggregate API, and
the portfolio UI. A concurrent IBKR CPGW maintenance window affected only the
optional fresh-session path and did not affect the Flex-backed aggregation
proof.

- Select a second broker based on target-user demand and API feasibility rather
  than adapting the canonical model specifically around IBKR.
- Run a focused discovery and paper/sandbox validation before implementation.
- Implement the second read-only adapter through the same capability boundary,
  extending canonical contracts only for demonstrated cross-provider semantics.
- Add a portfolio view that combines accounts from IBKR and the second broker
  while preserving provider provenance, per-resource freshness, unavailable
  values, and account-level failure isolation.
- Define currency conversion and valuation-time policy before calculating
  cross-currency totals; never sum unlike currencies or silently substitute
  missing foreign exchange (FX) data.
- Re-run reconciliation and contract tests against both providers to identify
  assumptions that were accidentally IBKR-specific.

The product should describe itself as a **broker aggregator** only after Step 11
is complete. Supporting one broker behind a broker-agnostic interface proves an
architecture boundary; supporting at least two providers in one coherent user
portfolio proves aggregation behavior.

#### Future broker-integration extensibility

The IBKR and Alpaca implementations demonstrate repeated integration concerns
that may justify a small broker-integration kit as additional providers are
added. Prefer a typed, code-owned manifest and registry describing stable
metadata such as provider identity, environments, capabilities, credential
kind, synchronization policy, and adapter factory. Complement it with shared
credential-encryption infrastructure, bounded HTTP utilities, and reusable
adapter conformance tests where the semantics are genuinely identical.

Provider response validation, authentication mechanics, pagination, error
translation, exact-decimal parsing, missing-value meaning, asset
classification, identity, and freshness must remain explicit tested adapter
code. Do not introduce a generic JSON/XML field-mapping or normalization engine
that hides those financial semantics behind configuration.

Reconsider a generic provider-and-environment credential envelope after another
credential-based broker demonstrates the same storage lifecycle. Consider an
external runtime plugin format only if integrations must be installed without
rebuilding the application; that would materially change the security and
architecture boundaries and requires a new ADR.

### 12. Automated portfolio synchronization

Status: **complete**. Manual synchronization commands were deliberately retained
through broker discovery and the first cross-provider proof so authentication,
normalization, persistence, and failure semantics could be validated without
also introducing scheduling and concurrency behavior. They remain useful
operator tools, but routine users do not need them.

- Add an authenticated portfolio-synchronization command endpoint. Return
  `202 Accepted` and perform broker reads asynchronously so sign-in and
  portfolio rendering never wait for an external provider.
- After authentication, show the last valid persisted portfolio immediately,
  request synchronization once, and refetch aggregate positions as individual
  accounts finish.
- Coalesce concurrent requests per user and broker account, enforce a minimum
  interval for automatic refreshes, allow explicit user refreshes to start
  immediately, and prevent overlapping periodic runs. Do not introduce a queue
  or distributed coordination before deployment topology demonstrates that
  need.
- Synchronize Alpaca using its encrypted paper credentials. Synchronize IBKR
  CPGW only when the local Gateway has an authenticated session, and retain
  scheduled Flex as the explicitly delayed fallback.
- Support startup and configurable periodic synchronization for unattended
  freshness. Keep provider-specific cadence and retry behavior inside the
  relevant integration workflow rather than creating a generic broker engine.
- Report per-account progress, success, failure, and freshness without hiding
  prior valid positions. One unavailable broker must not prevent another from
  synchronizing.
- Keep all broker access read-only, apply bounded retries only to canonical
  retryable failures, respect provider rate limits, and never log credentials
  or raw authentication responses.
- Add application tests for login-triggered scheduling, coalescing, minimum
  intervals, partial broker failure, and stale-state preservation; add API and
  frontend tests for the accepted/progress/completion flow.

Acceptance requires a login to render persisted data immediately, trigger at
most one eligible background refresh per account, and update Alpaca and
available IBKR data without manual commands or loss of prior state on failure.

The implementation adds authenticated `POST` and `GET` synchronization
operations, an in-process per-user coordinator with active-run coalescing and a
minimum interval for automatic requests. Explicit user refreshes bypass that
interval while active runs still coalesce. Independent Alpaca and CPGW refresh
branches use bounded retries for canonical retryable broker failures and expose
sanitized per-account outcomes.
The SPA renders persisted data first, requests synchronization after login and
periodically while open, polls only during an active run, and invalidates its
positions query on completion. Its Refresh action now requests broker work
instead of only rereading PostgreSQL.

An opt-in single-process scheduler uses the same coordinator at API startup and
at a configurable interval. Flex retains its independent delayed scheduler and
is not fetched on every login. Automated application, API, contract, generated
client, and UI tests cover coalescing, minimum intervals, partial provider
availability, status reporting, and retained-state messaging. Local real-broker
acceptance on November 7, 2026 verified persisted data rendering before refresh,
automatic refresh after login, immediate explicit refresh, successful Alpaca
and CPGW updates, independent Alpaca success while CPGW was unavailable,
retained IBKR positions with warning freshness, and recovery to successful
freshness after reconnecting CPGW.

### 13. Portfolio valuation and currency policy

Status: **complete**. ADR-013 selects a persisted
per-user reporting currency (EUR by default), European Central Bank (ECB) daily
reference rates, exact cross-rate conversion, and explicit coherence/failure
semantics. The aggregate portfolio API and UI expose a clearly named position
subtotal, applied-rate and observation metadata, stale/mixed-time warnings, and
unavailable reasons. Local acceptance verified cross-broker EUR and USD position
valuation, applied ECB rate disclosure, reporting-currency selection, and clear
exclusion of cash and balances. Step 14 subsequently extends that bounded
position subtotal with independently fresh cash.

- Select an application reporting currency and define how it is configured per
  user or portfolio before calculating aggregated totals.
- Define price, foreign-exchange (FX) rate, valuation-time, freshness, and
  provenance policies.
  Never sum unlike currencies or silently substitute a missing rate with one.
- Preserve exact-decimal behavior through conversion and make display rounding
  separate from calculation precision.
- Expose position-only valuation explicitly until cash and balance coverage is
  available; do not label an incomplete subtotal as total account value.
- Add tests for unavailable rates, stale inputs, mixed observation times, and
  deterministic conversion.

### 14. Account balances and cash

Status: **complete**. ADR-014 adds an optional broker cash capability,
independently persisted cash freshness, Alpaca account cash and IBKR
per-currency ledger normalization, and an estimated portfolio value composed
from separately disclosed position and cash subtotals. Local acceptance
confirmed both broker balances against their paper-trading dashboards, currency
conversion and combined valuation, retained cash after an IBKR disconnection,
and successful recovery after reconnecting and refreshing. Buying power,
margin, pending activity, and liabilities remain explicitly excluded.

- Add canonical balance and cash capabilities only for semantics validated
  against both supported providers.
- Synchronize balances independently from positions so one resource failure
  retains the other's last valid state and freshness.
- Preserve currency, source, as-of time, and unavailable-value meaning; never
  infer absent cash as zero.
- Extend portfolio valuation to include supported, sufficiently fresh cash and
  clearly disclose accounts with incomplete totals.

### 15. Target allocation and drift

Status: **complete**. ADR-015 defines an
application-owned asset-class plan, exact current allocation and signed drift,
per-instrument classification overrides, and explicit unavailable and warning
states. Local acceptance confirmed target persistence, classification, drift,
and concentration behavior. Geography, sector, and strategy remain unsupported
rather than being inferred from unreliable broker fields.

- Add application-owned target allocations independently of broker-owned
  holdings.
- Define the classification source for asset class, geography, sector, and
  strategy, including explicit user overrides where needed.
- Calculate current allocation and drift with exact decimals and explicit
  rounding rules.
- Surface concentration, missing-classification, stale-valuation, and
  unavailable-data limitations rather than hiding them in a percentage.

Planned allocation UX improvements:

- Add accessible visualizations for current versus target allocation and
  signed drift. Charts must complement, not replace, the exact values, warning
  text, and accessible table; they must remain understandable without color.
- Keep a compact allocation summary and analysis on the main portfolio page,
  but move target editing and instrument-classification overrides to a
  dedicated settings page.
- Preserve unsaved-form behavior, keyboard access, semantic design tokens, and
  light, dark, and system themes when the editor moves.
- Select a charting approach only during implementation, based on bundle size,
  accessibility, responsive behavior, and the limited chart types actually
  required.

### 16. Contribution recommendations

Status: **complete**. ADR-016 defines a deterministic proportional-shortfall
policy for hypothetical new money in the reporting currency. Recommendations
remain ephemeral, asset-class-level, and read-only, with explicit valuation
time, warnings, and limitations. Local acceptance on November 14, 2026 verified
amount validation, exact allocation of a hypothetical contribution, estimated
post-contribution drift, inherited portfolio warnings, and the absence of any
broker order or money movement.

- Accept an application-owned hypothetical contribution amount without
  initiating broker transfers or orders.
- Recommend how new money could reduce allocation drift under explicit
  constraints such as eligible accounts, currencies, minimum amounts, and
  unavailable instruments.
- Keep the algorithm deterministic and return an explanation of the inputs,
  constraints, and trade-offs behind each suggestion.
- Distinguish educational decision support from execution instructions and
  retain the read-only broker boundary.

### 17. Read-only rebalancing guidance

Status: **complete**. ADR-017 defines deterministic asset-class increases,
decreases, and holds at the current total portfolio value. Guidance is
unavailable for incomplete valuation or unclassified holdings and explicitly
excludes instruments, accounts, fees, taxes, lots, liquidity, and execution.
Local acceptance on November 14, 2026 verified that the proposed increases
exactly balanced the decreases and reallocations, current and target values were
clearly disclosed, concentration remained visible, and no executable broker
operation was offered.

- Produce hypothetical buy/sell guidance against target allocations without
  placing or preparing executable broker orders.
- Model fees, taxes, lot constraints, and liquidity only when reliable inputs
  exist; otherwise mark their impact unavailable instead of assuming zero.
- Make thresholds and constraints explicit and test that equivalent portfolio
  state produces equivalent guidance.
- Explain why each proposed change reduces drift and which limitations could
  materially change the result.

### 18. Transactions, snapshots, and performance

Status: **complete**. ADR-018 defines optional read-only transaction
capabilities, correction-aware idempotent reconciliation, append-only coherent
valuation snapshots, and Modified Dietz returns. The implemented mock slice
validates deposits, dividends, fees, snapshot eligibility, exact-decimal return
calculation, persistence, generated API contracts, and accessible method and
limitation disclosure. Real providers remain unsupported until their
transaction resources are validated rather than treating missing capability as
an empty history. Local browser acceptance on November 15, 2026 verified a
9.52% Modified Dietz return from EUR 1,000 to EUR 1,200 with one EUR 100
midpoint deposit, visible inputs and limitations, keyboard snapshot capture,
explicit skip reasons, and light and dark theme rendering. The existing
multi-provider local identity correctly remained unavailable because its real
providers do not yet expose complete transaction history.

- Create immutable historical snapshots only when ADR-008's coherent valuation
  input requirements are satisfied.
- Select and document return methodologies before presenting performance,
  including treatment of external cash flows, fees, dividends, and FX.
- Keep broker corrections explicit and retain the provenance and effective time
  of every historical input.

### 19. Alerts and explainable insights

Status: **complete**. ADR-019 assigns IBKR Flex as the history authority for an
IBKR logical account, imports only provider-supported monetary Alpaca activity,
and defines deterministic in-application rules for allocation drift,
concentration, stale valuation, and synchronization failure. Live local
validation on November 15, 2026 verified one IBKR position with four normalized
transactions and one Alpaca position and cash balance. Alpaca's `JNLC` activity
was presented as `Journal cash between accounts` in the paper dashboard and is
normalized as a signed cash transfer without relying on the unrelated raw
description field. Two distinct coherent live snapshots produced an available
0.00% Modified Dietz return over a no-flow interval at an unchanged EUR
1,093,332.55 valuation. Local browser acceptance verified drift,
concentration, stale-data and synchronization-failure evidence, stable cards
across refreshes, keyboard operation, readable light and dark themes, and
textual warning meaning. The light theme was readable but was not the tester's
visual preference. Historical-FX unavailability remains covered by
deterministic automated behavior because the live interval contained no
cross-currency external flow.

- Complete the real-provider performance path by validating and implementing
  read-only transaction, dividend, fee, deposit, and withdrawal capabilities
  for IBKR and Alpaca. Integrate each supported resource with the Step 18
  correction-aware reconciliation and completeness rules; never interpret an
  unsupported or incomplete provider history as an empty history.
- Verify that coherent snapshots include the combined live IBKR and Alpaca
  valuation and that Modified Dietz becomes available only when transaction
  history is complete for every owned account. Preserve account-level failure,
  provenance, effective-time, exact-decimal, and historical-FX semantics.
- Begin with deterministic application-owned rules for allocation drift,
  concentration, stale data, synchronization failure, and other demonstrated
  user needs.
- Make alert evaluation idempotent and prevent duplicate notifications without
  introducing a queue or generic event bus prematurely.
- Explain the evidence and threshold behind every insight, including missing or
  stale inputs that limit confidence.
- Add delivery channels only after the in-application alert model and user
  preferences are proven useful.

Steps 12–19 turn the validated aggregation foundation into the intended
decision-support product. They remain read-only: trading, money movement, and
automatic order execution require a separate security and architecture
decision.

### Post-MVP frontend improvements

The proposed navigation, destination ownership, persistent status hierarchy,
responsive behavior, and acceptance criteria are recorded in the
[portfolio information architecture](design/portfolio-information-architecture.md).
Its initial implementation is complete and remains open to page-by-page user
feedback and visual refinement.

- Review existing `condition ? <Component /> : null` rendering across the SPA
  and adopt the shared `RenderWhen` component where it improves readability.
  Keep ordinary JSX when it is clearer, especially for true/false alternatives,
  and preserve TypeScript narrowing, accessibility, and existing behavior.
- Redesign the portfolio page so detailed positions, cash, freshness, and other
  tables are easier to browse per broker or account. Evaluate accessible tabs
  or dedicated broker routes instead of placing every table in one long page.
- Add aggregate portfolio views for cross-broker totals, allocation, valuation,
  and decision-support features, while retaining clear links to the underlying
  broker data and provenance.
- Preserve keyboard navigation, meaningful URLs or deep links, small-screen
  usability, and visible stale or failed-data warnings when selecting the final
  navigation pattern.

## Verification

The slice is complete when:

- Domain and application tests run without starting Fastify.
- Mock normalization and exact-decimal behavior have boundary tests.
- Repeating synchronization produces the same canonical state.
- A failed refresh preserves the previous valid positions and exposes stale/failure freshness accurately.
- Prisma remains confined to infrastructure code and Fastify remains confined to transport/composition code.
- The generated client is derived from the checked API contract and the frontend imports no backend internals.
- The positions view is keyboard-accessible, theme-safe, and does not communicate financial state through color alone.
- Repository build, type-check, lint, and test commands pass from a clean checkout with documented prerequisites.

## Explicitly deferred from the initial slice

- Interactive Brokers authentication or API access
- Persistent broker credential storage
- Transactions, balances, and price capabilities beyond what the slice requires
- Historical snapshots and performance analytics
- Background jobs, queues, retries, and scheduling infrastructure
- Alerts, notifications, allocation analysis, and rebalancing recommendations
- Trading or any other write-capable broker operation
- Micro-frontends and advanced deployment infrastructure

Authentication and the real-broker milestones above are sequenced after the
local mock frontend slice; they remain prohibited prerequisites for remote
deployment or real financial data rather than indefinitely deferred work.

## Architecture feedback

During implementation, record evidence where the slice makes an ADR assumption difficult to maintain. Do not add abstraction merely to preserve an untested design. Use the architecture-decision review workflow when evidence suggests a material change.
