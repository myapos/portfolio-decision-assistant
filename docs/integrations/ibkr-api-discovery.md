# IBKR API Discovery

## 1. Executive summary

Interactive Brokers (IBKR) can provide the accounts and positions needed by the
initial read-only portfolio-monitoring use case, but no currently documented API
option cleanly satisfies all of the project's deployment assumptions for an
individual account.

The recommended first empirical proof of concept is the **IBKR Web API portfolio
surface through CPGW, using the newer uncached
`/portfolio2/{accountId}/positions` endpoint**. This is the best semantic fit
for validating current account and position observations, but it is not the
recommended production deployment. For individual accounts, official
documentation requires a same-machine browser login and daily manual
reauthentication; IBKR does not support automating that login. CPGW is therefore
not suitable for reliable unattended synchronization in a conventional hosted
backend.

The **Flex Web Service is the recommended first production candidate** for
unattended, read-only, scheduled imports because it uses a revocable token,
supports IP restriction, and does not require an interactive login for every
request. It is a reporting service rather than a near-real-time portfolio API,
so its report coverage, effective dates, closed-position semantics, and
freshness must be validated before it can be selected as the production IBKR
integration.

The **TWS API through IB Gateway** is technically capable and has stronger
streaming/completion semantics, but it still requires a locally running IB
Gateway or TWS process and periodic human reauthentication. It is a poor fit
for the current server-side web deployment unless the architecture explicitly
adopts a user-local connector or a tightly operated per-user gateway.

The research identifies a material tension with ADR-003: that ADR assumes that
encrypted server-side broker credentials can support automatic synchronization
and explicitly excludes a local agent, while individual-account IBKR Web API
authentication cannot be automated or hosted as an ordinary credential/token
exchange. This spike does not change ADR-003. A follow-up ADR is warranted once
the target account audience and acceptable freshness are decided.

Evidence labels used throughout this document are:

- **Fact**: stated in current official IBKR documentation.
- **Inference**: a project-specific conclusion drawn from documented facts.
- **Unknown**: not established by current documentation and requiring IBKR
  confirmation or an isolated paper-account proof of concept.

## 2. Research scope and access date

Research was performed on **2026-08-22**. It covered current official IBKR Web
API, Client Portal Gateway, OAuth, Flex Web Service, and TWS API documentation.
No credentials, account identifiers, live or paper account data, or broker
connections were used.

This is a discovery artifact. It does not implement an IBKR client, adapter,
authentication flow, background job, persistence model, or application code.
The findings should guide the mock-broker contract and a later isolated IBKR
proof of concept; they do not authorize a real integration.

IBKR is actively evolving its documentation and API. The official Web API
[changelog](https://www.interactivebrokers.com/docs/web-api/changelog) records
changes through 2026, including a new uncached positions endpoint and OAuth 2.0
websocket behavior. These findings must be rechecked when implementation begins.

## 3. API options comparison

| Option                            | Audience and account support                                                                                                     | Runtime and authentication                                                                               | Read-only posture                                                                                     | Unattended synchronization                                                                        | Fit                                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Web API through CPGW              | **Fact:** standard Web API method for individual/retail IBKR Pro accounts; live account must be open and funded                  | Local Java CPGW; browser login on the same machine; API calls from that same machine                     | Portfolio endpoints are in the outer read-only session; no order calls are needed                     | **Fact:** automated CPGW login is unsupported and browser reauthentication is daily               | Best account/position semantics, but only user-assisted/local for individuals               |
| Web API through OAuth 1.0a        | **Fact:** programmatic direct access; only supported method for third-party software developers; institutional structures listed | Registered keys, request/access token and live-session-token signing; onboarding and compliance approval | Scope and product approval must be confirmed; Trading API includes write endpoints even if unused     | Programmatic after authorization; session lifecycle and single-username session rules still apply | Potential future commercial multi-user route, not an individual-account self-service path   |
| Web API through OAuth 2.0         | **Fact:** programmatic direct access for licensed organizations, advisors, brokers, proprietary trading groups and funds         | `private_key_jwt`, scoped access token, then SSO bearer/session token; no CPGW                           | Scope-based; account-management access is limited to selected structures                              | Programmatic, but registered/approved organization only                                           | Not available to individual account structures                                              |
| TWS API through IB Gateway or TWS | IBKR Pro users; intended for experienced developers; individual and institutional account structures                             | Local TWS or IB Gateway process, socket API, interactive login/2FA, weekly manual reauthentication       | **Fact:** Read-Only API setting blocks API orders and is enabled by default in current setup guidance | Auto-restart can preserve daily operation, but weekly manual reauthentication remains             | Capable but operationally heavy and inconsistent with a hosted-only architecture            |
| Flex Web Service                  | IBKR users who configure Flex Queries and a Web Service token                                                                    | HTTPS, saved query ID, revocable token valid from 6 hours to 1 year; optional IP restriction             | Reporting-only request/fetch workflow                                                                 | **Fact:** designed for automated retrieval without logging into the portal                        | Best unattended candidate, but report freshness and current-state semantics need validation |

### Web API and “Client Portal API” naming

**Fact:** IBKR now presents a unified “Web API” that combines Trading, Account
Management, and Flex documentation. Existing endpoints and authentication
schemes continue to exist. The old “Client Portal Web API” terminology still
appears in endpoint paths and older documentation, but it is not a separate new
replacement product. See the current [Web API
introduction](https://www.interactivebrokers.com/docs/web-api/introduction) and
[authentication overview](https://www.interactivebrokers.com/docs/web-api/authentication/introduction).

**Inference:** implementation should name the provider surface “IBKR Web API”
and keep the authentication transport (CPGW, OAuth 1.0a, or OAuth 2.0) separate
from canonical capabilities. The adapter must not expose “Client Portal” types.

### Other IBKR API families

FIX, Excel, Digital Account Management alone, and the newer Protobuf/FIX
references are not appropriate candidates for this read-only portfolio slice.
FIX is trading-oriented, Excel is desktop-oriented, and Account Management is
primarily for registered advisors/brokers managing onboarding, funding, and
client experience. None improves individual current-position synchronization.

## 4. Recommended proof of concept and production decision path

### Recommendation

Use a two-stage decision:

1. Build the mock contract against facts common to the Web API and TWS API:
   provider account ID, `conid`, exact quantity, optional valuation values,
   currency, security type, resource timestamp/freshness, and explicit
   provenance.
2. Run a paper-account proof of concept against the **Web API through CPGW** to
   validate the uncached positions response and account discovery. Do not call
   order endpoints. Treat the proof of concept as user-local and interactive.
3. Treat scheduled daily or report-availability-based synchronization as the
   initial product target rather than promising a continuously connected feed.
4. After the mock slice, validate the **Flex Web Service** as the first
   production ingestion candidate. Confirm report coverage, as-of semantics,
   correction behavior, and freshness before selecting it.
5. If Flex is inadequate, decide whether the product accepts a user-local
   connector or can obtain IBKR third-party OAuth approval. Do not deploy CPGW
   credentials in a hosted password automation scheme.

### Why Web API first for empirical discovery

- **Fact:** `/portfolio/accounts` exposes viewable accounts and is the required
  initialization call for portfolio endpoints.
- **Fact:** `/portfolio2/{accountId}/positions` removes caching present in the
  paginated legacy positions endpoint and provides near-real-time updates.
- **Fact:** the response contains the core position and instrument fields needed
  to test normalization.
- **Inference:** REST snapshots are simpler to validate at the broker boundary
  than a long-lived TWS socket stream and align better with the modular
  monolith's eventual adapter shape.

### Why this is not yet a production recommendation

The Web API is not an unattended hosted solution for individual users. The
[CPGW limitations](https://www.interactivebrokers.com/docs/web-api/authentication/cpgw/limitations-of-the-client-portal-gateway)
require browser login and API calls on the gateway machine, while the [CPGW
FAQ](https://www.interactivebrokers.com/docs/web-api/authentication/cpgw/client-portal-gateway-faq)
says login automation is unsupported and reauthentication is daily.

## 5. Authentication and deployment implications

### Client Portal Gateway for individuals

- **Fact:** retail/individual clients use CPGW, a local Java reverse proxy, and
  authenticate in a browser at the gateway's localhost URL.
- **Fact:** the browser and every API caller must be on the CPGW machine.
- **Fact:** the live account must be funded, open, and IBKR Pro; a paper account
  uses its separate paper username.
- **Fact:** a Web API session has an outer read-only layer for non-`/iserver`
  endpoints and an optional brokerage layer for market data/trading.
- **Fact:** position endpoints under `/portfolio` do not require the brokerage
  layer. `/iserver` market-data endpoints do.
- **Fact:** sessions can last up to 24 hours, reset at the applicable regional
  midnight, and idle out after roughly 5–6 minutes unless `/tickle` is called.
  Daily maintenance can disconnect sooner. See the [authentication
  FAQ](https://www.interactivebrokers.com/docs/web-api/authentication/faq).
- **Fact:** `/tickle` prevents idle timeout but does not remove the daily browser
  reauthentication requirement.
- **Fact:** logout terminates the Web API session; subsequent activity requires
  authentication again.
- **Unknown:** whether an explicitly read-only CPGW login can be selected or
  policy-enforced independently from avoiding `/iserver` and order endpoints.
  The documentation clearly defines a read-only session tier, but does not
  document an application-specific least-privilege scope for retail CPGW.

**Security implication:** storing an IBKR username/password does not make CPGW
authentication automatable and would create unnecessary secret exposure. A
later integration must not collect those credentials merely to drive an
unsupported browser automation flow.

### OAuth 1.0a and third-party access

- **Fact:** [IBKR's authentication overview](https://www.interactivebrokers.com/docs/web-api/authentication/introduction)
  states that OAuth 1.0a is the only supported authentication method for a
  third-party software developer accessing unrelated clients.
- **Fact:** IBKR's [prospective third-party integration
  requirements](https://www.interactivebrokers.com/docs/third-party-integrations/prospective-third-party-integrations)
  describe the approval, organization, product, security, and compliance
  information required before integration access is granted.
- **Fact:** OAuth 1.0a uses registered key material, user authorization, an
  access token, and signed live-session-token requests.
- **Inference:** this better matches ADR-003's encrypted server-side token model
  than CPGW, but it is an organizational/commercial onboarding path, not a
  feature that can be assumed available during initial implementation.
- **Unknown:** exact token revocation UX, access-token lifetime for the approved
  third-party profile, read-only scopes, and whether portfolio-only approval is
  available. Confirm with IBKR API Solutions before architecture commitment.

### OAuth 2.0

- **Fact:** OAuth 2.0 is unavailable to individual account structures and is
  offered to licensed organizations and supported institutional structures
  after approval. See [registration](https://www.interactivebrokers.com/docs/web-api/authentication/oauth-2/register).
- **Fact:** it uses an RSA key of at least 3072 bits and `private_key_jwt` client
  authentication. The access-token exchange uses `client_credentials`; an SSO
  session assertion includes the username and current public IP.
- **Fact:** OAuth tokens allow direct calls to `api.ibkr.com` without CPGW.
- **Inference:** key storage fits server-side secret management, but the IP-bound
  session assertion affects failover and egress design.

### TWS API

- **Fact:** a current TWS or IB Gateway process must run and the client connects
  to it over a TCP socket.
- **Fact:** IBKR recommends “Never lock Trader Workstation” and “Auto restart”
  for API users, but weekly reauthentication can require manual login. See
  [daily and weekly reauthentication](https://www.interactivebrokers.com/docs/tws-api/doc/tws-settings/daily-weekly-reauthentication).
- **Fact:** current IBKR setup guidance says Read-Only API is enabled by default
  and blocks API orders. This is the strongest directly documented read-only
  control among the real-time APIs.
- **Inference:** a dedicated username and read-only API setting reduce risk but
  do not eliminate the operational dependency on a user-local or managed
  gateway process.

### Flex Web Service

- **Fact:** a user enables Flex Web Service and creates a token in Client Portal.
  The token can live from 6 hours to 1 year, can be restricted by source IP, and
  can be regenerated/revoked.
- **Fact:** the service uses a two-step HTTPS flow: request generation with token
  and saved query ID, then fetch by reference code.
- **Inference:** store the token encrypted at rest, never log request URLs (the
  token is a query parameter), and treat the query ID as configuration rather
  than a secret.
- **Security tension:** sensitive tokens in query strings are more likely to
  leak through access logs and tracing than authorization headers. The HTTP
  client and observability policy must redact full URLs.

## 6. Capability matrix

| Canonical capability       | Web API                   | TWS API                                | Flex Web Service                     | Important caveats                                                                                                                                          |
| -------------------------- | ------------------------- | -------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account metadata           | **Supported**             | **Supported**                          | **Uncertain/limited**                | Web API has accounts, subaccounts, alias, currency, type and status-like fields; semantic meanings need validation                                         |
| Positions                  | **Supported**             | **Supported**                          | **Conditional; suitability unknown** | Web uncached endpoint is near-real-time; TWS supplies initial stream plus updates; Flex report coverage, as-of semantics, and freshness require validation |
| Balances                   | **Supported**             | **Supported**                          | **Supported as reporting data**      | Web ledger is per currency; summary fields have timestamps/null flags                                                                                      |
| Transactions/executions    | **Partially supported**   | **Supported for executions**           | **Supported**                        | Web PortfolioAnalyst transactions defaults to 90 days and is paced; TWS executions are not a complete long-term transaction history                        |
| Historical transactions    | **Supported with limits** | **Not a complete account-history API** | **Supported by configured report**   | Date range, corrections, corporate actions, and pagination require empirical validation                                                                    |
| Current prices/market data | **Supported**             | **Supported**                          | **Not a live-price capability**      | Permissions/subscriptions required; Web snapshots need a pre-flight call; delayed/frozen states must be preserved                                          |

**Fact:** Web API PortfolioAnalyst transaction requests are limited to one per
15 minutes and accept a day count that defaults to 90. The current reference
does not establish an unlimited historical window.

**Inference:** account metadata and positions are the initial candidate core for
the mock and IBKR integration. They are not yet proven universal across brokers;
the second broker remains the validation point. Balances, transactions, and
prices must remain optional capabilities as ADR-007 requires.

## 7. Account model findings

The Web API account bootstrap is `GET /portfolio/accounts` for non-tiered
structures. It must be called before other portfolio endpoints. Tiered advisor
or broker structures use `/portfolio/subaccounts` (up to 100) or
`/portfolio/subaccounts2` for larger structures. See [Portfolio and
Positions](https://www.interactivebrokers.com/campus/ibkr-api-page/webapi-doc/#portfolio-and-positions).

| Provider field/concept                | Finding                                                                     | Canonical treatment                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `id` / `accountId`                    | **Fact:** examples expose the IB account ID in both fields                  | Retain one validated provider account ID as the stable synchronization key; test equality and format variants |
| `accountAlias`                        | **Fact:** optional/null display alias                                       | Display-only optional metadata; never use as identity                                                         |
| `displayName`, `desc`, `accountTitle` | **Fact:** human-readable/display fields                                     | Optional display metadata only                                                                                |
| `currency`                            | **Fact:** account response exposes a currency                               | Candidate base currency; empirically compare with account summary/ledger before asserting semantics           |
| `type`, `tradingType`, `businessType` | **Fact:** exposed as provider codes                                         | Preserve only if a canonical business need exists; do not leak IBKR codes into domain enums prematurely       |
| `accountStatus`, `clearingStatus`     | **Fact:** exposed, but current examples do not fully define their semantics | Keep provider-internal until validated; do not translate timestamp-looking values into invented statuses      |
| `parent`                              | **Fact:** indicates some parent/child structure attributes                  | Use only for discovery/relationship normalization after testing tiered accounts                               |

The TWS API's managed-accounts and account-summary flows also discover multiple
accessible accounts. **Unknown:** whether Web API and TWS return identical
account identifiers for all universal, segmented, advisor, family, and paper
structures. A proof of concept must capture synthetic schemas, not real IDs.

## 8. Position and instrument findings

### Preferred Web API endpoint

Use `GET /portfolio2/{accountId}/positions` for the later proof of concept.
**Fact:** it requires `/portfolio/accounts` or `/portfolio/subaccounts` first,
returns near-real-time data, and removes caching present in the legacy endpoint.
The [current endpoint
reference](https://www.interactivebrokers.com/docs/web-api/api-reference/trading/trading-portfolio/get-uncached-positions)
shows a resource timestamp.

The legacy `GET /portfolio/{accountId}/positions/{pageId}` returns at most 100
positions per page, starts at page 0, and exposes richer contract fields. It is
cached. **Unknown:** the current documentation does not define a definitive
last-page marker beyond page size/empty results or guarantee snapshot coherence
across pages. Do not use one page as evidence of a complete account.

### Field classification

| Canonical concern         | Web API source                                                   | Classification                                                                           | Notes                                                                                                          |
| ------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Account ID                | path plus legacy `acctId`                                        | Broker-reported/request-scoped                                                           | Verify response account when supplied                                                                          |
| Provider instrument ID    | `conid`                                                          | Broker-reported                                                                          | Required identity component; retain as a string canonically even though JSON documents it as integer           |
| Symbol/local symbol       | `description` in new endpoint; `contractDesc`/`ticker` in legacy | Broker-reported, but semantic label is inconsistent                                      | Treat as display data until contract lookup confirms local symbol                                              |
| Security type/asset class | `secType`, `assetClass`                                          | Broker-reported                                                                          | Map explicitly; preserve unknown provider codes                                                                |
| Listing exchange          | legacy `listingExchange`                                         | Broker-reported                                                                          | Optional; not returned by the documented new endpoint example                                                  |
| Currency                  | `currency`                                                       | Broker-reported                                                                          | Required for monetary interpretation when present                                                              |
| Quantity                  | `position`                                                       | Broker-reported                                                                          | Exact-decimal candidate                                                                                        |
| Average cost              | `avgCost`                                                        | Broker-reported or unavailable                                                           | New reference demonstrates `null`; do not substitute `avgPrice`                                                |
| Average price             | `avgPrice`                                                       | Broker-reported                                                                          | Meaning differs from cost for contracts with multipliers                                                       |
| Current price             | `marketPrice` (new), `mktPrice` (legacy)                         | Broker-reported observation                                                              | May reflect permissions/delay; retain timestamp/freshness                                                      |
| Market value              | `marketValue`/`mktValue`                                         | Broker-reported when present; reliably derivable only with contract multiplier semantics | Do not blindly calculate `quantity × price` for derivatives                                                    |
| Unrealized P/L            | `unrealizedPnl`                                                  | Broker-reported                                                                          | Do not derive without explicit cost-basis semantics                                                            |
| Realized P/L              | `realizedPnl`                                                    | Broker-reported, documented as current/day-oriented                                      | Not lifetime realized P/L                                                                                      |
| Observation timestamp     | new endpoint `timestamp`                                         | Broker-reported resource/position timestamp                                              | Validate seconds versus milliseconds; legacy `time` is documented as generation duration, not observation time |
| Local symbol              | not unambiguously documented in new endpoint                     | Unclear                                                                                  | Enrich through contract details only if needed                                                                 |

### Numeric representation and precision

- **Fact:** Web API schemas document quantity and financial fields as JSON
  `float`/`double`, and examples contain binary floating-point artifacts.
- **Fact:** some fields vary in representation; for example, documented examples
  have numeric `conid` in one place and a string-like example elsewhere, while
  strike may be a string in the current reference.
- **Fact:** TWS position quantities use the API's Decimal type, while portfolio
  price, value, cost, and P/L callbacks are documented as floating values.
- **Inference:** the IBKR boundary must validate both shape and finite numeric
  values and reject field-invalid exponent, sentinel, or non-finite values as
  appropriate. If the original JSON numeric token carries precision that a
  JavaScript `number` cannot represent, the HTTP boundary must use a lossless
  JSON-number parsing strategy and convert from the preserved token into the
  project exact-decimal type.
- **Inference:** converting an already parsed JavaScript `number` to a decimal
  preserves only that parsed approximation; it cannot recover digits lost by
  binary floating-point parsing. When lossless token preservation is not
  possible or not required by the provider's documented precision, provenance
  and diagnostics must describe the value as source-limited rather than imply
  exact recovery.
- **Unknown:** field-specific maximum precision and scale are not documented.
  Capture sanitized raw numeric tokens and parsed values across fractional
  shares, crypto, options, bonds, FX, and negative positions before selecting
  the IBKR JSON parser or setting database limits.

### Missing, null, zero, and sentinel behavior

- **Fact:** the new position example contains `avgCost: null` while other numeric
  fields contain known zero. Null and zero are therefore observably distinct.
- **Fact:** TWS documents explicit unset values and may use API-specific maximum
  integer/double sentinels for unavailable values in some messages.
- **Inference:** IBKR DTO validation must recognize field-specific null, absence,
  and documented TWS sentinels before canonical conversion. A zero stays zero.
- **Unknown:** no official source found guarantees that absent Web API fields,
  null fields, and all zero values have one uniform meaning across asset classes.
  Test per field; otherwise map to unavailable with provider diagnostics kept
  internal.

### Contract identifiers

**Fact:** IBKR defines `conid` as the identifier for an exact contract. Contract
objects may also require exchange, symbol, security type, primary exchange,
currency, and derivative-specific fields. See the TWS [Contract
Object](https://www.interactivebrokers.com/docs/tws-api/doc/contracts-financial-instruments/the-contract-object).

**Inference:** retain:

- provider name (`IBKR`),
- provider account ID,
- `conid` as an opaque string,
- security type,
- currency,
- listing/primary exchange when reported,
- local symbol/description as optional display metadata, and
- derivative expiry, strike, right, multiplier, and trading class when needed
  to explain the position.

Do not use symbol alone as identity. A single application-owned instrument may
accumulate more than one provider identifier across brokers or contract changes.

**Unknown:** IBKR does not make a broad immutability guarantee for `conid` in the
reviewed material. Corporate actions, relistings, reorganizations, expired
derivatives, and continuous contracts may require a new contract ID. Preserve
historical provider IDs and reconcile mappings explicitly rather than rewriting
history.

## 9. Precision, missing-data, and provenance findings

The minimal canonical observation must preserve source meaning rather than copy
the provider DTO:

- Exact financial values are project decimals internally and decimal strings at
  JSON boundaries, per ADR-008.
- Each optional valuation value distinguishes a known zero from unavailable.
- `marketValue` is broker-reported when the response supplies it.
- A derived market value is permitted only when quantity, price, and the
  contract's multiplier/unit semantics make the calculation unambiguous.
- For ordinary fractional stock shares, `quantity × currentPrice` is a
  reasonable derivation subject to currency agreement. For options, futures,
  bonds, FX, and other multiplier/notional products it is unsafe without a
  validated formula.
- Provider timestamps and application retrieval timestamps must remain distinct.
  When the provider supplies no defensible observation time, record retrieval
  time as such rather than labeling it broker-as-of.
- Delayed, frozen, stale, and unavailable prices are not equivalent. Market-data
  permissions and subscription status are provenance/freshness inputs.

## 10. Rate-limit and operational constraints

### Web API

**Fact:** the documented global limit is 10 requests per second per authenticated
username/session. `/portfolio/accounts` and `/portfolio/subaccounts` are limited
to one request per five seconds. `/pa/transactions` is limited to one request per
15 minutes; `/tickle` to one per second. A `429` indicates throttling; repeated
violations can place an IP in a ten-minute penalty box and potentially lead to a
longer block. See [Pacing
Limitations](https://www.interactivebrokers.com/campus/ibkr-api-page/webapi-doc/#pacing-limitations).

The Web API is generally available during the week, but `/iserver` brokerage
functionality is briefly unavailable near 01:00 in each region and broader
maintenance occurs on Saturday evenings. Portfolio-only flows may avoid some
`/iserver` resets, but outer-session and gateway restarts still affect them.

Market-data snapshots require a pre-flight request and the first response may
contain no data. The 2025 changelog limits a snapshot call to 100 `conid` values
and 50 fields. Market-data subscription and permissions determine real-time
availability.

### TWS API

**Fact:** the default request pacing is 50 messages per second, derived from 100
market-data lines divided by two. Error 100 reports an exceeded message rate and
the client is likely to be disconnected. Streaming subscriptions count when
opened, not for every update.

**Fact:** system code 1100 means connectivity to IBKR was lost; 1101 means it was
restored but market-data requests were lost and must be resubmitted; 1102 means
data was maintained. Nightly reset and competing sessions can cause disconnects.

### Session concurrency

**Fact:** one username can have only one active brokerage session across Web
API, Client Portal, TWS, and IBKR Mobile. A second username is needed for
simultaneous products. Market-data subscriptions are username-specific and may
incur separate fees. The non-`/iserver` read-only Web session can coexist with a
brokerage session elsewhere, which is another reason to avoid initializing an
unneeded brokerage session for positions.

### Paper accounts

**Fact:** both Web and TWS APIs support paper accounts. Paper usernames are
separate; linked market-data configuration can differ, and the simulation has
execution limitations. **Inference:** positions/account payload shapes should be
representative, but paper tests cannot prove live market-data freshness,
corporate-action timing, or all account-structure behavior.

### Backoff policy

Use endpoint-aware throttling, bounded concurrency, jittered exponential backoff
for 429/temporary 5xx/network failures, and the provider's retry timing when
supplied. Do not retry authentication, authorization, unsupported capability, or
invalid-data failures without a state change. A 429 without a trustworthy retry
time should stop the affected resource long enough to avoid the documented
penalty behavior.

## 11. Canonical error mappings

| Provider evidence                                                                                                   | Canonical mapping            | Retry?                                                                                                  | Intervention and sanitization                                                                          |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| HTTP 401; Web session `authenticated: false`; expired/invalid token                                                 | `AuthenticationError`        | No automatic credential guessing; reinitialize only when outer session remains valid and docs permit it | User login/token renewal; omit username, cookies, JWTs and response headers                            |
| HTTP 403 or documented missing account/resource permission; TWS 10089/10187 market-data permission failures         | `AuthorizationError`         | No until permissions/subscription change                                                                | Explain required permission generically; do not expose account ID or subscription detail unnecessarily |
| HTTP 429; TWS code 100                                                                                              | `RateLimitError`             | Yes, later with bounded backoff                                                                         | No user action unless persistent; retain only sanitized endpoint class and retry metadata              |
| HTTP 5xx that is temporary; TWS 1101/recoverable farm/disconnect events                                             | `TransientBrokerError`       | Yes; refetch complete resource and restore subscriptions as required                                    | No user action unless retry budget exhausted                                                           |
| Capability absent for the selected auth/account/API, such as live prices without chosen capability                  | `UnsupportedCapabilityError` | No                                                                                                      | Surface unsupported state, not an empty collection                                                     |
| HTTP 200 with malformed shape, non-finite/sentinel value not valid for the field, contradictory account or currency | `InvalidBrokerDataError`     | No immediate overwrite; later retry may revalidate                                                      | Preserve prior valid resource; sanitize raw payload and never persist secrets                          |
| CPGW/TWS process unreachable; HTTP 503; TWS code 504/not connected; maintenance window                              | `BrokerUnavailableError`     | Yes, outside maintenance/with bounded reconnect                                                         | User action for stopped gateway or expired interactive login                                           |

**Important ambiguity:** an HTTP 500 can represent a provider defect, an
invalid request, or a provider data problem. Map it to transient/unavailable
only when request validation has succeeded and retry evidence supports that
classification. Preserve the provider code internally in sanitized diagnostics,
not in application/domain contracts.

## 12. Synchronization and reconciliation implications

### Completeness and absence

No reviewed official Web API documentation states that one uncached positions
response is an authoritative, complete closure set under every account type,
asset class, maintenance state, or partial provider failure. The legacy endpoint
is paginated and cached; the newer endpoint says it returns a list and is
near-real-time, but does not define closure/tombstone semantics.

Therefore:

- **Unknown:** absence from one response is not reliable evidence that a
  position closed.
- A positions refresh is successful only after bootstrap, all expected pages or
  the complete uncached response, boundary validation, and account-scope checks
  succeed.
- Even after a successful refresh, mark a missing prior position as
  `missing_pending_confirmation`, not closed/deleted.
- Confirm closure through a later complete observation, a zero-quantity
  observation, transaction/execution evidence, or an explicit provider rule
  validated in the proof of concept.
- Preserve prior state on timeout, 401, 429, 5xx, validation failure, incomplete
  pagination, or gateway disconnect.

### Idempotency and identity

Use `(brokerConnectionId, providerAccountId, conid, model-or-segment-if-needed)`
as the provider observation identity. Do not include mutable symbol, description,
price, or timestamp. Normalize decimal values before equality comparison so
equivalent representations do not create changes.

The same effective response should update freshness/attempt metadata as defined
by the use case but must not duplicate positions or create a new semantic state
version solely because retrieval time changed.

### Partial success

Accounts, positions, balances, transactions, and prices are separate resources.
Persist a successfully validated positions resource even when transaction
history fails. Never replace failed balances or prices with zero or null.
Freshness belongs to each resource and each required valuation input.

### Snapshot coherence

A broker-reported `marketValue` in a position response is not by itself proof of
a coherent portfolio valuation. A standard snapshot is eligible only when all
required positions/pages and required cash/FX/price inputs satisfy the explicit
freshness policy. If Web API positions span retrieval times or market-data
subscriptions yield delayed values, store those facts and skip a normal snapshot
when the policy is not met, per ADR-008.

### TWS stream semantics

TWS position/account subscriptions deliver an initial set followed by updates,
and completion callbacks identify the end of the initial request. **Inference:**
this is stronger than interpreting an arbitrary stream interval as a snapshot,
but reconnect codes can require subscription replay and a fresh baseline. Do not
reconcile closures from a stream until its initial completion marker is observed.

## 13. Recommended mock-broker scenarios

All fixtures must use synthetic account IDs, symbols, and contract IDs.

| Scenario               | Synthetic observation                                                                               | Expected behavior                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Fractional stock       | Quantity `"12.625934"`, price `"127.883741"`, derived value `"1614.651673539094"`, USD, stock       | Preserve exact decimals and derived provenance                               |
| Known zero             | Realized P/L `"0"` with unavailable average cost                                                    | Zero remains known; average cost remains unavailable                         |
| Reliably derived value | Fractional stock with quantity and price, missing market value, multiplier semantics explicitly `1` | Derive exact market value and label it `derived`                             |
| Unsafe derivation      | Option position with quantity/price but missing multiplier or unit semantics                        | Market value stays unavailable                                               |
| Multiple currencies    | USD stock and EUR stock plus account base currency USD                                              | Preserve position currency; do not sum without a sourced FX rate             |
| Stale resource         | Successful positions observed earlier than the freshness threshold                                  | Return prior positions with stale freshness; do not make a standard snapshot |
| Partial failure        | Positions succeed, balances receive sanitized 503                                                   | Persist positions, preserve old balances, report partial success             |
| Idempotent replay      | Same semantic decimals with harmless textual scale differences                                      | No duplicate or semantic state change                                        |
| One-response absence   | Previously known `conid` omitted once from otherwise valid response                                 | Mark pending confirmation; do not close/delete                               |
| Confirmed closure      | Same `conid` later reported at quantity `"0"` or closure corroborated by configured evidence        | Apply explicit closure policy, preserving history                            |
| Canonical error        | Synthetic HTTP 429 with retry metadata                                                              | Produce `RateLimitError`, retryable, with no provider payload leakage        |
| Invalid numeric data   | Non-finite/sentinel price or contradictory currency                                                 | Fail positions resource with `InvalidBrokerDataError`; preserve prior state  |
| Cached versus uncached | Legacy response older than new endpoint timestamp                                                   | Track source/freshness; do not pretend both are one coherent snapshot        |

## 14. Implications for the minimal canonical observation contract

The mock-broker slice should keep the contract smaller than the IBKR response.
A sufficient discovery shape is conceptually:

```text
BrokerAccountObservation
- providerAccountId: opaque string
- displayName?: string
- alias?: string
- baseCurrency?: CurrencyCode
- observedAt?: provider timestamp
- retrievedAt: application timestamp

BrokerPositionObservation
- providerAccountId: opaque string
- providerInstrumentId: opaque string (IBKR conid)
- symbol?: string
- localSymbol?: string
- securityType: canonical known value or explicit unknown
- listingExchange?: string
- currency: CurrencyCode
- quantity: ExactDecimal
- averageCost?: ObservedValue<ExactDecimal>
- currentPrice?: ObservedValue<ExactDecimal>
- marketValue?: ObservedValue<ExactDecimal>
- unrealizedPnl?: ObservedValue<ExactDecimal>
- realizedPnl?: ObservedValue<ExactDecimal>
- providerObservedAt?: timestamp
- retrievedAt: timestamp
```

`ObservedValue<T>` must distinguish `broker-reported`, `derived`, and
`externally-sourced`; absence represents unavailable and is not zero. The exact
TypeScript representation remains an implementation decision for the mock
slice. Provider DTO names, pagination fields, CPGW session state, and IBKR error
codes do not belong in this public contract.

Account discovery and positions remain the initial candidate core for the mock
and IBKR integration. Do not claim universality until a second broker validates
the boundary. Do not add transactions, balances, or prices to `BrokerAdapter`
until the mock slice and first real proof of concept establish their
cross-provider semantics.

## 15. Conflicts or tensions with existing ADRs

This section applies the architecture-decision review workflow.

### Existing decision

ADR-003 accepts a server-side model with encrypted, read-only broker credentials,
anticipates automatic synchronization, and states that the initial version will
not require a desktop application or local agent.

### Original assumption

A broker would offer a server-usable credential/token lifecycle that the backend
could store encrypted, refresh or rotate where supported, and use for scheduled
read-only synchronization.

### New evidence

- Individual Web API clients must use CPGW.
- CPGW requires browser login and API calls on the same machine.
- IBKR explicitly does not support automated CPGW authentication and requires
  daily reauthentication.
- OAuth 2.0 is explicitly unavailable to individual account structures.
- TWS/IB Gateway requires a local process and periodic manual reauthentication.
- Flex supports unattended token use but is a reporting API whose current-state
  freshness and reconciliation semantics differ from near-real-time portfolio
  endpoints.

### Conflict and impact

The intended individual-account, hosted, unattended synchronization model is not
supported by the primary current-position APIs as documented. This is a
deployment and credential-boundary conflict, not something an adapter can hide.
Unsupported browser automation would violate IBKR guidance and increase secret
risk. A per-user gateway would introduce the local-agent/deployment shape that
ADR-003 rejected.

ADR-007's minimal accounts/positions core is not contradicted: IBKR provides
both. Its conservative absence and partial-failure rules are reinforced because
IBKR does not document a universal absence-means-closure guarantee.

### Options

| Option                                                 | Advantages                                                           | Costs/risks                                                                                                  |
| ------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Retain ADR-003 and defer real IBKR                     | No architecture change; mock validates boundaries                    | No production IBKR integration yet                                                                           |
| Hosted backend with Flex Web Service                   | Unattended, read-only reporting token; fits encrypted-secret storage | Lower/uncertain freshness; user-configured query; token in URL; may not satisfy current monitoring semantics |
| User-local CPGW connector                              | Near-real-time portfolio API for individuals                         | New local-agent deployment, daily user interaction, local security/update burden                             |
| Operated TWS/IB Gateway                                | Rich data and read-only API control                                  | Per-user process, weekly human reauth, session contention, high operational cost                             |
| Approved third-party OAuth integration                 | Direct programmatic multi-user server access                         | Compliance/business onboarding, uncertain read-only scopes and lead time                                     |
| Limit initial audience to eligible institution/advisor | OAuth 2.0 direct access                                              | Changes product audience and onboarding assumptions                                                          |

### Recommendation

Retain ADR-003 for the mock slice and do not begin a production IBKR adapter.
Run the isolated paper-account validation, clarify whether daily/end-of-day Flex
freshness satisfies the product, and contact IBKR API Solutions about a
portfolio-only third-party OAuth profile.

Create a new ADR before the real integration if any of these becomes necessary:

- adopting a user-local connector,
- accepting Flex reporting as the authoritative synchronization mechanism,
- operating per-user gateway processes,
- changing the initial audience to approved institutional accounts, or
- changing the background-sync/freshness promise.

The ADR should supersede only the affected credential/deployment assumptions,
not weaken read-only access, encryption, secret-safe logging, or broker-boundary
requirements.

## 16. Open questions requiring empirical validation

1. Does `/portfolio2/{accountId}/positions` return every open position in one
   atomic response for the target individual account types, and what indicates
   completeness?
2. How does it represent a just-closed position: omission, one zero-quantity
   observation, delayed disappearance, or another event?
3. Are response timestamps seconds for every asset class and per position, and
   do they represent valuation time, cache time, or response-generation time?
4. What are the actual null/absent/sentinel cases for quantity, cost, price,
   value, and P/L across stocks, fractional shares, options, futures, bonds, FX,
   funds, and crypto?
5. What field precision and scale occur in practice, especially after JSON
   parsing, and can the API emit exponent notation?
6. Does the uncached endpoint expose listing exchange, local symbol, multiplier,
   and derivative details reliably, or is contract-detail enrichment required?
7. Is `conid` stable through splits, mergers, symbol/exchange changes, relisting,
   and other corporate actions? Which events create a new `conid`?
8. Are `id` and `accountId` always identical, and how should universal account
   segments, models, family accounts, and advisor subaccounts be keyed?
9. Can a retail Web API session be cryptographically or configurationally
   constrained to portfolio-only access, beyond simply not calling write
   endpoints?
10. What exact OAuth 1.0a scopes, token lifetimes, revocation mechanisms, and
    portfolio-only permissions would IBKR approve for this product?
11. Can a Flex Activity Query provide current open positions, account base
    currency, cash by currency, `conid`, multiplier, and defensible as-of times?
12. What is the earliest and latest availability of a Flex report, how are
    corrections restated, and does an empty section mean no positions or report
    generation failure?
13. What maximum historical window and stable transaction identifier does each
    candidate supply? How are dividends, fees, transfers, FX, corporate actions,
    and cancellations represented?
14. How do paper and live account payloads differ for read-only data and delayed
    market-data status?
15. During daily maintenance or competing sessions, do non-`/iserver` portfolio
    requests remain usable and complete?

The proof of concept should record sanitized schemas, timings, completion
markers, and error categories only. It must not commit raw account payloads,
credentials, tokens, cookies, account IDs, or real holdings.

## 17. Sources

All sources below are official IBKR materials and were accessed on 2026-08-22.

### Web API and authentication

- [Web API introduction](https://www.interactivebrokers.com/docs/web-api/introduction)
- [Web API authentication methods](https://www.interactivebrokers.com/docs/web-api/authentication/introduction)
- [OAuth 1.0a authentication](https://www.interactivebrokers.com/docs/web-api/authentication/oauth-1a/introduction)
- [Prospective third-party integration requirements](https://www.interactivebrokers.com/docs/third-party-integrations/prospective-third-party-integrations)
- [Getting started: retail versus institutional](https://www.interactivebrokers.com/docs/web-api/getting-started)
- [Session authentication and the read-only tier](https://www.interactivebrokers.com/docs/web-api/authentication/sessions)
- [Managing multiple sessions](https://www.interactivebrokers.com/docs/web-api/authentication/multiple-sessions)
- [Authentication FAQ: lifetime, tickle, and daily reset](https://www.interactivebrokers.com/docs/web-api/authentication/faq)
- [CPGW installation and authentication](https://www.interactivebrokers.com/docs/web-api/authentication/cpgw/installation-authentication)
- [CPGW limitations](https://www.interactivebrokers.com/docs/web-api/authentication/cpgw/limitations-of-the-client-portal-gateway)
- [CPGW FAQ: no automated login and daily reauthentication](https://www.interactivebrokers.com/docs/web-api/authentication/cpgw/client-portal-gateway-faq)
- [OAuth 2.0 introduction](https://www.interactivebrokers.com/docs/web-api/authentication/oauth-2/introduction)
- [OAuth 2.0 registration and account eligibility](https://www.interactivebrokers.com/docs/web-api/authentication/oauth-2/register)
- [OAuth 2.0 access-token flow](https://www.interactivebrokers.com/docs/web-api/authentication/oauth-2/access-token)
- [OAuth 2.0 bearer/session-token flow](https://www.interactivebrokers.com/docs/web-api/authentication/oauth-2/bearer-token)
- [Web API changelog](https://www.interactivebrokers.com/docs/web-api/changelog)

### Accounts, positions, market data, and operations

- [Web API portfolio and positions workflow](https://www.interactivebrokers.com/campus/ibkr-api-page/webapi-doc/#portfolio-and-positions)
- [Quick start: requesting positions](https://www.interactivebrokers.com/docs/web-api/quick-start/requesting-positions)
- [Uncached positions reference](https://www.interactivebrokers.com/docs/web-api/api-reference/trading/trading-portfolio/get-uncached-positions)
- [Paginated cached positions reference](https://www.interactivebrokers.com/docs/web-api/api-reference/trading/trading-portfolio/get-paginated-positions)
- [Position cache refresh reference](https://www.interactivebrokers.com/docs/web-api/api-reference/trading/trading-portfolio/invalidate-position-cache)
- [PortfolioAnalyst transaction history reference](https://www.interactivebrokers.com/docs/web-api/api-reference/trading/trading-portfolio-analyst/get-transactions)
- [Brokerage session status reference](https://www.interactivebrokers.com/docs/web-api/api-reference/trading/trading-session/get-brokerage-status)
- [Web API pacing, maintenance, and market-data initialization](https://www.interactivebrokers.com/campus/ibkr-api-page/webapi-doc/#pacing-limitations)

### Flex Web Service

- [Flex Web Service workflow](https://www.interactivebrokers.com/docs/web-api/flex-web-service/using-flex-web-service/introduction)
- [Enable and create a Flex token](https://www.interactivebrokers.com/docs/web-api/flex-web-service/client-portal-configuration/enable-and-create-access-token)
- [SendRequest parameters and pacing](https://www.interactivebrokers.com/docs/web-api/flex-web-service/using-flex-web-service/make-request-to-send-request)

### TWS API

- [TWS API introduction](https://www.interactivebrokers.com/docs/tws-api/doc/introduction)
- [TWS API requirements](https://www.interactivebrokers.com/docs/tws-api/doc/notes-limitations/requirements)
- [TWS/IB Gateway daily and weekly reauthentication](https://www.interactivebrokers.com/docs/tws-api/doc/tws-settings/daily-weekly-reauthentication)
- [TWS API pacing](https://www.interactivebrokers.com/docs/tws-api/doc/pacing-limitations/introduction)
- [TWS synchronous portfolio fields](https://www.interactivebrokers.com/docs/tws-api/doc/synchronous-api/portfolio)
- [TWS Contract object](https://www.interactivebrokers.com/docs/tws-api/doc/contracts-financial-instruments/the-contract-object)
- [TWS system message codes](https://www.interactivebrokers.com/docs/tws-api/doc/error-handling/system-message-codes)
- [TWS error codes](https://www.interactivebrokers.com/docs/tws-api/doc/error-handling/error-codes)
- [TWS paper-account limitations](https://www.interactivebrokers.com/docs/tws-api/doc/notes-limitations/limitations/paper-trading)
- [Official TWS API configuration lesson: Read-Only API](https://www.interactivebrokers.com/campus/trading-lessons/installing-configuring-tws-for-the-api/)
