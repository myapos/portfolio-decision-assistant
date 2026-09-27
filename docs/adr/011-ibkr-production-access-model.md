# ADR-011: IBKR Production Access Model

## Status

Accepted

Clarifies [ADR-003](003-security-authentication-broker-credentials.md): the
selected personal-use IBKR topology requires the provider-supplied local CPGW
process, while a project-owned desktop application or local agent remains deferred.

## Context

Step 7 proved that an independent backend process can read a paper account and changing intraday position valuations through Interactive Brokers Client Portal Gateway (CPGW). Step 8 also proved that Flex Web Service reports can be normalized and synchronized, but their calendar-date as-of semantics and delayed availability do not satisfy the preferred fresh-data experience.

IBKR requires retail and individual users to authenticate CPGW interactively. The session cannot be established by collecting an IBKR username or password in this application, and it requires periodic reauthentication. Approved third-party OAuth would remove CPGW but IBKR expects an established business entity, public product presence, compliance review, and legal onboarding. This personal project will not target that route.

The selected model must preserve a useful personal developer experience without pretending that IBKR's required login can be automated or that Flex is current market data.

## Decision

CPGW is the primary IBKR source for fresh read-only account and position observations. Flex Web Service remains an unattended, delayed fallback and recovery source. Third-party OAuth is outside the active roadmap unless the project later becomes an eligible business-backed product.

The first production slice will:

- Probe CPGW from the backend and expose canonical `ready`, `authentication-required`, `reauthentication-required`, `session-disconnected`, `session-conflict`, or `unavailable` connection states.
- Authorize the status check against the requested portfolio account, require an explicit backend association between its portfolio provider and IBKR, and show actionable connection guidance in the authenticated UI without exposing provider errors or local endpoint details from the API.
- Keep CPGW configuration restricted to an HTTPS literal-loopback URL. Its self-signed-certificate exception must never be generalized to remote broker traffic.
- Require the user to complete IBKR authentication in IBKR's browser page. The application must never collect or automate IBKR credentials.
- Keep startup and process supervision manual initially. A local launcher or companion may later start and supervise CPGW, but it cannot remove the interactive IBKR login requirement.
- Retain Flex's backend-only token transport and credential controls from ADR-010. Flex data must remain visibly identified by its report as-of date.

The connection-status contract is broker-independent in meaning and is registered unconditionally in the application contract even though the first transport route and recovery instructions are IBKR-specific. Provider DTOs and session details stay inside the IBKR adapter.

## Consequences

Fresh IBKR reads require the API and CPGW to run on the same trusted machine under the current personal-use topology. This is not an unattended hosted multi-user solution.

The UI can distinguish a stopped Gateway from a required login and guide recovery, while existing persisted positions remain available with their recorded freshness. Connection failure must not delete prior valid portfolio state.

Flex provides an unattended fallback, but it does not silently replace CPGW freshness. Source selection and synchronization scheduling remain explicit application behavior to implement in Step 9.

If the project later targets unrelated external users, this ADR must be revisited because a local CPGW topology, business-approved OAuth, or another broker access model materially changes deployment and trust boundaries.

## Alternatives Considered

### Approved third-party OAuth now

Rejected from the active roadmap because IBKR's onboarding is designed for established third-party vendors and requires business, compliance, and legal approval. The integration boundary remains capable of adding an approved adapter later.

### Flex as the only production source

Rejected because validated reporting lag and date-only as-of semantics do not meet the preferred fresh portfolio experience. It remains valuable for unattended fallback and completed-statement reconciliation.

### Automatically submit IBKR credentials

Rejected. It would violate the provider-supported authentication flow and expand the application's credential risk. The user authenticates only on IBKR-controlled pages.

### Hide CPGW completely in the first release

Deferred. Packaging and supervising a Java process adds platform, update, and security responsibilities without eliminating interactive authentication. Connection detection and precise recovery guidance provide the smallest useful improvement first.
