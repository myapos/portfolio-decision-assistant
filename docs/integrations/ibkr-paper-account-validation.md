# IBKR Paper-Account Contract Validation

## Purpose

This Step 7 spike inspects the read-only IBKR Web API contract through Client
Portal Gateway (CPGW). It does not implement the production broker adapter,
persist broker data, automate IBKR login, or call trading endpoints.

The probe is intentionally limited to:

1. `GET /portfolio/accounts`, which initializes portfolio access and discovers
   viewable accounts.
2. `GET /portfolio2/{accountId}/positions`, the preferred uncached positions
   resource. If CPGW rejects that route with `403` or `404`, the inspector
   records the status and follows the documented paginated
   `GET /portfolio/{accountId}/positions/{pageId}` resource instead.

The inspector derives the account identifier from the first response and never
prints or writes it. Its report contains only counts, timings, JSON field names,
and type/null/absence counts. It does not retain response values.

## Prerequisites

- An activated IBKR paper account with its separate paper username.
- A supported Java runtime.
- Client Portal Gateway downloaded from IBKR's official Web API documentation.
- No other active login using the same paper username.

Do not place the paper username, password, account identifier, cookies, or raw
responses in `.env`, command arguments, screenshots, logs, issues, or committed
files.

## Run the first inspection

1. Extract Client Portal Gateway outside the repository.
   On this development machine it is currently extracted at
   `/home/myros/Downloads/clientportal.gw`. If it is moved, locate the launcher
   with:

   ```bash
   find "$HOME" -type f -path '*/clientportal.gw/bin/run.sh' 2>/dev/null
   ```

2. Change to the extracted `clientportal.gw` directory before starting it. The
   launcher resolves `dist/` and configuration paths relative to the current
   directory:

   ```bash
   cd /home/myros/Downloads/clientportal.gw
   ./bin/run.sh root/conf.yaml
   ```

   Keep that terminal running. A successful startup listens on the configured
   HTTPS port; the checked local `root/conf.yaml` uses port `5000`. From another
   terminal, distinguish a stopped Gateway from an authentication issue with:

   ```bash
   curl -k https://127.0.0.1:5000/v1/api/iserver/auth/status
   ```

3. Open `https://localhost:5000` in a browser. The certificate warning is
   expected for the gateway's local self-signed certificate. Continue only when
   the address is exactly `localhost:5000`, then sign in manually with the
   separate paper username and complete the IBKR challenge.
4. From this repository, run:

   ```bash
   npm run ibkr:paper:inspect
   ```

5. Review the ignored, sanitized report at
   `.local/ibkr/paper-contract-report.json`. If CPGW returns multiple viewable
   accounts, select by zero-based position without exposing an identifier:

   ```bash
   IBKR_CPGW_ACCOUNT_INDEX=1 npm run ibkr:paper:inspect
   ```

The inspector accepts an alternative CPGW port through `IBKR_CPGW_BASE_URL`,
but rejects non-HTTPS and non-loopback hosts. TLS certificate verification is
disabled only for this fixed local CPGW connection; it is not a production HTTP
client policy.

## Evidence checklist

The first probe establishes response shape, types, nulls, absent fields, record
counts, and request duration without retaining financial values. Follow-up
experiments should record sanitized conclusions for:

- account `id` versus `accountId` behavior;
- `conid` representation and instrument fields;
- decimal token precision before JavaScript number conversion;
- known zero versus null and absent valuation fields;
- position timestamp units and meaning;
- completeness and any pagination behavior;
- documented pacing responses;
- idle and daily session expiry;
- behavior when one resource fails;
- how a closed paper position changes across complete observations.

Never infer deletion from one missing position. Never treat a failed or empty
response as a valid zero-position portfolio. Any finding that changes the
accepted authentication/deployment model or canonical broker contract must be
reviewed before implementation.

## Validation record

### 2026-09-12 — paper account with no open positions

Facts observed without retaining account identifiers or financial values:

- Manual paper authentication through CPGW succeeded.
- The gateway reported an authenticated, connected session with no competing
  brokerage session.
- The bundled browser demo received `200` from `GET /portfolio/accounts`.
- The browser demo received `200` with `[]` from page zero of the legacy
  positions endpoint. This is a valid empty positions resource, not an
  unavailable value or an authorization failure.
- An independent Node process on the same machine could discover the account
  but received `403` from both the uncached and legacy positions endpoints.
- Using the same IPv4 loopback address as the browser did not change that
  result.

At the time, this appeared to show a difference between browser and backend
access. The 2026-09-19 follow-up below identified a missing `User-Agent` in
the inspector's HTTP requests; the earlier `403` was not evidence that a
separate backend process cannot use an authenticated CPGW session. Supplying
IBKR credentials to Fastify or copying browser cookies remains outside the
accepted security model.

The empty legacy positions contract was validated, but the earlier backend
authorization conclusion is superseded by the follow-up evidence.

### 2026-09-19 — populated uncached positions from an independent process

- The paper account held one open position, visible in the CPGW browser demo.
- After browser login, independent `curl` requests returned `200` for both
  brokerage-session status and `GET /portfolio/accounts`.
- The Node inspector initially received `403` for account discovery. A
  `curl` request with the same `Accept` header and no `User-Agent` also
  received `403`. Adding an identifying `User-Agent` to the inspector allowed
  account discovery and the uncached positions request to succeed. No browser
  cookie, paper credential, or account identifier was copied into the inspector.
- `GET /portfolio2/{accountId}/positions` returned `200` with one position;
  the legacy fallback was not used. The sanitized report records fields for
  quantity, market price, market value, unrealized P&L, and a numeric
  timestamp, but no financial values or account identifiers.

This validates a read-only backend-to-local-CPGW path for the paper account.
It does not validate live price update frequency, market-data entitlements,
unattended operation, or a hosted production deployment. CPGW still requires a
locally operated Gateway and interactive reauthentication. ADR-011 subsequently
selected CPGW as the primary fresh-data path for this personal-use topology and
retained Flex as the unattended delayed fallback.

IBKR [documents the uncached positions endpoint](https://www.interactivebrokers.com/docs/web-api/v1/endpoints/portfolio/positions-new)
as near-real-time and describes its `timestamp` as the epoch time of the
portfolio request, **not** the last market-data tick. To compare two read-only
responses without recording financial values, run while signed in:

```bash
npm run ibkr:paper:freshness
```

The command reads the uncached positions endpoint twice, 20 seconds apart,
and prints only position counts, request-timestamp age, and counts of changed
price, value, and quantity fields. It does not write the sampled values or
identifiers. A weekend or closed-market run can check timestamp behavior but
cannot establish intraday price freshness. Repeat during the instrument's
trading session and compare with the broker's displayed market-data status;
an advanced request timestamp alone is not evidence of a fresh quote.

The 2026-09-19 closed-market run returned one position in both samples. Each
request timestamp was approximately one second old and advanced across the
20-second interval; price, market value, and quantity did not change. This
confirms that the endpoint generated new portfolio-response timestamps, but
does not establish the age of the underlying price or intraday update latency.

### 2026-09-22 — market-hours valuation changes observed

Three bounded probes ran during ETFplus continuous trading. Every pair returned
one position, advanced the request timestamp, and reported request-timestamp
ages between zero and one second. The first two 20-second comparisons reported
no valuation change. The third reported changes to both `marketPrice` and
`marketValue`, while quantity remained unchanged.

This confirms that changing intraday valuation data can reach an independent
backend process through the uncached positions endpoint. It does not establish
tick-by-tick delivery, a maximum update latency, or whether the underlying
market data was real-time or delayed by the paper user's entitlements. Those
remaining questions feed the CPGW positions-adapter and market-data policy work
in Step 8; the portfolio-request timestamp must not be presented as quote age.

### Step 7 contract and normalization checkpoint

| Concern                     | Evidence and current treatment                                                                                                                                                                                                                                                                                   | Still unproven                                                                                                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account identity            | The paper response exposed string `id` and `accountId`; the inspector accepts a matching pair and rejects a conflicting pair. Aliases are never used as keys.                                                                                                                                                    | Other account structures and segment identifiers.                                                                                                                                                                                              |
| Position identity and shape | One uncached position had string `conid`, numeric quantity and valuation fields, string currency and classification fields, and a numeric timestamp. Synthetic checks reject missing identity, non-finite sample values, and invalid timestamps.                                                                 | Other asset classes, null financial fields, duplicate positions, and corporate-action identity changes.                                                                                                                                        |
| Exact financial values      | The inspected Web API response supplies JSON numbers. The current probe uses native `JSON.parse` only for type inspection and change detection; it does not normalize or persist those numbers.                                                                                                                  | Production normalization must preserve original numeric tokens before conversion to `ExactDecimal`; native JavaScript `number` conversion is not an acceptable exact-money boundary. Exponent and scale behavior still need provider evidence. |
| Missing versus zero         | Synthetic checks accept numeric zero and reject missing or null fields needed for the freshness comparison. This is a probe constraint, not a claim that a missing broker valuation equals zero.                                                                                                                 | Real null/absent financial-field behavior and canonical unavailable-value mapping.                                                                                                                                                             |
| Completeness and pagination | The uncached endpoint returned one position with `200`; the legacy paginated fallback is exercised with synthetic responses. Failed reads are not translated to an empty portfolio.                                                                                                                              | Completeness with more than one open position and page-boundary behavior in a real account.                                                                                                                                                    |
| Pacing and sessions         | The inspector makes a bounded number of read requests. IBKR [documents Web API pacing](https://www.interactivebrokers.com/campus/ibkr-api-page/webapi-doc/#pacing-limitations) and [daily CPGW reauthentication](https://www.interactivebrokers.com/docs/web-api/authentication/cpgw/client-portal-gateway-faq). | Empirical throttling, idle expiry, and recovery; do not load-test the paper account merely to trigger limits.                                                                                                                                  |
| Partial failure             | Synthetic `403`, `429`, and `503` checks fail the resource read instead of producing zero positions. The CPGW adapter translates these failures into the canonical taxonomy, and generic synchronization records failure without replacing persisted positions.                                                  | Exercise recovery timing against real Gateway session expiry and pacing without load-testing the paper account.                                                                                                                                |

These checks validated a narrow stock-like response shape without treating a
diagnostic `number` as an exact canonical financial value. ADR-011 later
recorded the production access-model decision. The production CPGW adapter now
parses JSON numeric tokens losslessly, converts supported fields to project
exact decimals, and fails closed for unsupported categories or malformed data.

### Step 7 outcome

Step 7 is complete for its bounded purpose: the paper-account spike established
account discovery, empty and populated position responses, independent-process
access, the uncached endpoint's observed stock-like shape, changing intraday
valuation fields, sanitized diagnostics, and safe synthetic failure behavior.

It deliberately does not claim exhaustive provider-contract coverage. Exact
lossless normalization, real missing-value observations, multiple-position
completeness, entitlement detection, session operations, and production
deployment are acceptance criteria for the selected adapter in Steps 8 and 9.

### Flex authentication proof preparation

The paper account successfully generated the project Open Positions Activity
Flex Query manually, with an empty result matching its current holdings. This
confirms that the paper account can be used for the Flex proof.

The query was later extended for live history and performance. Its current
section, field, period, and date/time contract is recorded in the
[IBKR Flex Activity Query configuration](ibkr-flex-activity-query.md).

Prepare the ignored local configuration only after enabling Flex Web Service
and generating a short-lived token in Client Portal:

```bash
npm run ibkr:flex:setup
```

The setup command prompts visibly for the query ID and silently for the token,
then writes `.local/ibkr/flex.env` with owner-only permissions. Do not pass the
token as a command argument or paste it into chat. Run the two-step
`SendRequest`/`GetStatement` proof with:

```bash
npm run ibkr:flex:inspect
```

The client sends IBKR's required User-Agent, never logs request URLs, ignores
the provider-returned download URL, translates failures to canonical broker
errors, and writes only XML element names and Open Positions record counts to
the ignored sanitized report.

### 2026-09-12 — Flex Web Service authentication verified

The backend Flex client successfully completed the token-authenticated
`SendRequest` and `GetStatement` workflow for the paper-account query. The
retrieved XML contained `FlexQueryResponse`, `FlexStatements`, `FlexStatement`,
and `OpenPositions`; it contained zero `OpenPosition` records, matching the
manually generated empty paper report.

The token, query ID, account identifier, and financial values were absent from
the sanitized report and all tracked files. Both the local configuration and
the sanitized report remain ignored under `.local/ibkr/`.

This proves that Flex provides a standalone, non-interactive backend
authentication mechanism for the paper account. It does not yet prove report
freshness, correction behavior, position-field semantics, or suitability as
the production ingestion source.

### 2026-09-12 — empty report integrated end to end

The structurally validated empty report has completed the first real broker
vertical slice through the Flex client, IBKR adapter, portfolio synchronization
use case, local PostgreSQL persistence, authenticated REST API, generated web
client, and the existing portfolio screen. The synchronization recorded a
current refresh with zero positions; it did not fabricate a zero-valued
position.

Run the repeatable local flow with:

```bash
npm run db:deploy --workspace @portfolio-decision-assistant/api
npm run ibkr:flex:register -- '<exact-auth0-user-id>'
npm run portfolio:sync-ibkr-flex -- '<exact-auth0-user-id>'
npm run dev:ibkr
```

Before registration, set `BROKER_CREDENTIAL_KEY_VERSION=local-v1` and a
base64-encoded 32-byte `BROKER_CREDENTIAL_KEY_BASE64` in the ignored `.env`.
Generate a development-only paper-data key with `openssl rand -base64 32`.
ADR-012 defines the encryption and key-separation boundary. Registration reads
the token and query ID from the ignored `.local/ibkr/flex.env`; neither secret
is accepted as a command argument or written to output.

The manual Flex synchronization command resolves the selected Auth0 identity,
loads only that user's encrypted credential, and decrypts it inside the IBKR
infrastructure boundary. Step 9 adds authenticated lifecycle operations,
non-secret audit events, and scheduled synchronization for credential owners.

This remains a manual synchronization workflow. Run the synchronization command
with the same exact Auth0 subject used during local authentication setup whenever
a newer IBKR Flex report should replace or update the locally persisted
portfolio state. It is not necessary when merely restarting `dev:ibkr` or
reloading the SPA.

The synchronization command requires the local PostgreSQL container and
explicitly maps the synchronized IBKR account to the supplied Auth0 identity.
It writes only an ignored `.local/ibkr/web.json` UI resource selection. The Flex
token and query ID are stored as authenticated ciphertext in PostgreSQL by the
registration command. `.local/ibkr/flex.env` is only registration input and is
not read by synchronization; retain it only when it is needed for credential
replacement. The final `dev:ibkr` command parses the UI selection JSON as inert
data, validates its values, and starts the same API and SPA used by the mock flow
while selecting the locally synchronized IBKR resource.

The UI's **Refresh** and **Try again** actions only refetch the latest persisted
state through the authenticated Fastify endpoint. They do not invoke the Flex
client. Set `IBKR_FLEX_SYNC_INTERVAL_MINUTES` to at least 15 to enable the Step
9 unattended fallback; the command-line sync remains an explicit ingestion
boundary.

Credential status reveals only whether the authenticated user has registered
access. Disconnection deletes the encrypted application copy idempotently,
preserves the last valid portfolio state, and requires separate token
revocation in IBKR Client Portal. Scheduled runs process owners sequentially,
prevent overlap, retry only canonical retryable failures, and log aggregate
counts without credentials, user IDs, account IDs, request URLs, or provider
payloads.

The empty-report adapter initially failed closed when an `OpenPosition` record
appeared. The subsequent whole-share validation described below captured its
sanitized field contract and implemented exact decimal and unavailable-value mappings. A live
account report is unnecessary for the empty slice and should not be used as a
shortcut for paper validation.

### 2026-09-15 — cash-quantity paper simulation limitation confirmed

IBKR Client Services confirmed in a support response supplied by the developer
that cash-quantity fractional orders are not supported in the paper trading
simulator. The attempted euro-denominated VUAA order on BVME remained
`PreSubmitted` because the simulator could not process its cash quantity,
including after the order type was changed from Limit to Market.

This is support-confirmed evidence for this experiment, not a conclusion
inferred from delayed quotes, limit prices, or missing market-data permissions.
The developer's previous successful cash-quantity purchases in the live account
do not imply equivalent paper simulation support. No subscription or permission
change is justified by this finding.

At this checkpoint the populated-report validation remained pending. The later
whole-share experiment below completed that validation and extended the
fail-closed adapter. The application remained read-only throughout; it did not
submit or modify broker orders.

Fractional quantity precision can be covered independently with synthetic
fixtures containing exact decimal strings. Such fixtures test normalization
precision, but do not prove that fractional orders execute in paper trading or
that a live fractional-position Flex contract has been empirically validated.
Do not retain the private support correspondence, account identifiers, or order
identifiers in tracked files.

### 2026-09-18 — whole-share execution confirmed; Flex freshness still pending

A manually submitted whole-share VUAA paper order executed successfully. This
removes the paper simulator's cash-quantity limitation from the populated-report
experiment without changing the application's read-only boundary: the
application did not submit, modify, or cancel the order.

The first manual Flex downloads after execution still contained a structurally
valid but empty `OpenPositions` section. Sanitized inspection established that
the reports did not cover the trade date:

- one statement covered 2026-09-16;
- the latest statement covered 2026-09-07 through 2026-09-11 with
  `period="LastBusinessWeek"`;
- neither statement contained an `OpenPosition` element.

The empty result is therefore not evidence that Flex omitted a position within
the report's effective period, and it must not be interpreted as a current
zero-position observation. At the time of validation, Client Portal would only
allow statement dates ending two days before the current date.

The original short-lived Flex token had also expired and was rotated locally.
After rotation, a secret-safe diagnostic confirmed that `SendRequest` reached
IBKR but returned provider code `1004`: `Statement is incomplete at this time.
Please try again shortly.` The token and query ID were valid; the failure
occurred before IBKR issued a report reference. Immediate retries continued to
return the same provider state.

This was evidence that Flex availability can lag portfolio activity and cannot
be treated as an intraday or real-time positions source. It did not define
a stable maximum delay. The follow-up validation waited until Client Portal made
a report whose `toDate` is on or after the whole-share execution date, then:

1. run and download the saved query manually;
2. confirm that the sanitized structure contains one `OpenPosition`;
3. run `npm run ibkr:flex:inspect` and confirm `openPositionCount` is one;
4. capture only field names, types, nullability, and precision characteristics;
5. extend the fail-closed adapter only after that populated contract is
   understood.

Before this validation completed, the non-empty report was not synchronized.
Do not infer deletion or a zero-position portfolio from an empty statement
whose reporting period predates the trade.

### 2026-09-19 — populated Flex report normalized and synchronized locally

The completed manual statement covered the whole-share execution date and
contained one stock-like `SUMMARY` row in `OpenPositions`. The same saved query
was retrieved successfully through the Flex Web Service. Sanitized inspection
reported `openPositionCount: 1`; no raw report or financial value was recorded
in tracked files.

The observed row supplied a stable numeric `conid`, currency, symbol, listing
exchange, signed quantity, mark price, position value, cost-basis price, FIFO
unrealized P&L, side, and report date. The adapter now accepts only validated
`STK` summary rows, maps financial values through exact decimals, preserves
broker-reported provenance, and leaves realized P&L unavailable because this
query does not report it. Unsupported or malformed rows still fail closed.

The populated report passed local parsing and automated boundary tests. The
manual local sync then persisted one position for the previously linked Auth0
owner; a read-only database check confirmed one exact-decimal position and the
expected value provenance. The provider report supplies a calendar `toDate`,
not a precise observation instant, so the adapter does not fabricate a
`providerObservedAt` timestamp. At this stage the UI reported sync freshness,
not the statement's business as-of date. Flex must not be described as live or
real-time position data.

### 2026-09-19 — statement as-of date displayed separately

The populated position's `reportDate`, validated against its statement
`toDate`, is now carried as a date-only `asOfDate` through the portfolio
freshness record, OpenAPI response, generated client, and UI status. It is
displayed separately from the instant at which the application last
synchronized. No midnight timestamp is fabricated. Older records and empty
reports without a carried date return `null`; a failed refresh preserves the
last successful report date. The additive local migration was applied and the
same paper query was synchronized again; the stored as-of date is 2026-09-18.

Weekend-safe automated coverage now verifies invalid/expired-token translation,
HTTP and provider pacing errors, bounded polling while report generation is in
progress, malformed report handling, and removal of token-bearing URLs from
transport diagnostics. The proof deliberately does not invalidate the active
token or trigger real pacing limits against IBKR.

## Verification

The local inspector boundary tests run without CPGW or an IBKR account:

```bash
npm run test:ibkr:paper
```

They verify that remote/non-HTTPS gateway URLs are rejected and provider values
are discarded from the structural report.
