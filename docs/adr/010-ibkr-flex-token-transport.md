# ADR-010: IBKR Flex Token Transport Exception

## Status

Accepted

Clarifies [ADR-003](003-security-authentication-broker-credentials.md) only
for the provider-required IBKR Flex Web Service transport. It does not select
Flex as the production IBKR ingestion source or approve a production deployment.

## Context

ADR-003 requires server-side handling of encrypted, read-only broker
credentials and prohibits transmitting sensitive credentials in URL query
parameters. That rule reduces accidental exposure through browser history,
access logs, proxies, tracing, and error reporting.

IBKR's documented Flex Web Service requires its token as the `t` query
parameter on both the report-generation and report-retrieval HTTPS requests.
The paper-account proof has confirmed a backend client can retrieve empty and
populated reports with this method. No header-based token alternative is
documented or validated for those Flex endpoints. Keeping the absolute
prohibition would exclude Flex even for server-to-server calls; pretending that
a settings page changes the provider's transport would not resolve the conflict.

The relevant provider documentation is [Generate a Report](https://www.interactivebrokers.com/docs/web-api/flex-web-service/using-flex-web-service/generate-the-report)
and [Retrieve Generated Report](https://www.interactivebrokers.com/docs/web-api/api-reference/get-statement).

## Decision

Allow the IBKR Flex token in the query parameter **only** for backend-initiated
HTTPS requests to the two documented IBKR Flex Web Service endpoints. This is
a provider-specific exception, not permission for other broker integrations or
browser requests to put credentials in URLs.

The user may submit a token and Flex Query ID to the authenticated application
backend over HTTPS. The browser must not call IBKR Flex directly, persist the
token in client storage, or receive the token back after registration. The
backend remains responsible for account ownership, credential handling, and
read-only broker access.

Before production use, the Flex transport and credential lifecycle must meet
these controls:

- Keep endpoint origins and paths fixed and allowlisted; never follow a
  provider-returned download URL or an HTTP redirect containing the token.
- Suppress token-bearing URLs and query parameters from application logs,
  reverse-proxy/access logs, tracing, analytics, exception capture, and support
  diagnostics. Log only sanitized outcomes and safe provider error codes.
- Use TLS with normal certificate validation for the upstream connection.
  Do not apply the local Client Portal Gateway certificate exception to Flex.
- Encrypt stored tokens at rest with keys separated from the credential store,
  restrict decryption to the broker integration boundary, and never return a
  stored token through a read API.
- Support replacement, disconnection, and revocation guidance. Record only
  non-secret credential metadata and audit events. Detect rejected or expired
  tokens from provider responses; do not claim an exact expiry unless it is
  supplied and verified through an available provider mechanism or entered by
  the user as metadata.
- Preserve the last valid portfolio state when authentication or report
  retrieval fails. A failed or outdated report must not silently become a
  current zero-position observation.

The broker connection UI may present a consistent connection-health and
replacement experience across providers, but each adapter owns its actual
credential fields, validation, expiration behavior, and upstream transport.
This decision does not require a generic credential framework.

## Alternatives considered

### Keep the blanket prohibition and reject Flex

This avoids query-string exposure but removes the only empirically validated
unattended reporting path for the current individual paper account. It remains
an option if the required controls cannot be met or Flex freshness proves
unsuitable.

### Send the Flex token in a header or through the browser

IBKR documents query-parameter authentication for these endpoints; a header
is not an established alternative. Browser-to-IBKR requests would expose the
broker token across an additional trust boundary and conflict with ADR-003.

### Operate Client Portal Gateway or TWS/IB Gateway instead

These offer different account or market-data capabilities but require a
gateway session and human authentication. They do not provide an equivalent
unattended hosted replacement for Flex under the current deployment model.
They remain alternatives if product latency requirements justify their
operational cost and a separate architecture decision.

## Trade-offs and consequences

The exception accepts residual URL exposure risk at IBKR's receiving edge and
in any infrastructure that handles the outbound request. Backend-to-backend
transport and strict URL suppression reduce—but cannot eliminate—that risk.
The production implementation must verify the listed controls rather than
assuming the local proof-of-concept client is production-ready.

ADR-003 otherwise remains authoritative: strong user authentication, backend
authorization, encrypted broker credentials, read-only operations, secret-safe
logging, and credential lifecycle requirements are unchanged. Flex report
freshness and the final production ingestion choice remain open in Step 8.
