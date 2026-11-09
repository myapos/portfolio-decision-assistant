# ADR-013: Portfolio Valuation and Currency Policy

## Status

Accepted

Extended by [ADR-014](014-account-cash-and-total-valuation.md) to add
independently fresh cash balances and a combined estimated portfolio value.

Extends [ADR-008](008-canonical-models-api-contracts-snapshot-coherence.md)
with the first current-portfolio valuation policy. It does not authorize a
historical snapshot or performance-return calculation.

## Context

The aggregate portfolio now contains positions from multiple brokers and in
multiple currencies. Adding their broker-reported market values directly would
produce a meaningless number. A trustworthy subtotal also needs to disclose
which prices and rates were used, whether retained data is stale, and which
portfolio resources are not included.

The first valuation slice needs a reporting currency, an independent foreign
exchange (FX) source, exact-decimal conversion rules, and explicit failure
semantics. Cash and account balances are not implemented until Step 14, so the
result must not be presented as total account value.

The [European Central Bank (ECB) publishes euro foreign exchange reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)
around 16:00 CET on working days. They are suitable for an informational
portfolio view, but the ECB explicitly discourages using them for transaction
purposes, so they must not be represented as executable trading rates.

## Decision

Each authenticated user has one persisted portfolio reporting currency. EUR is
the default until the user explicitly changes it. The preference belongs to the
portfolio module and is not inferred from a broker account.

The application uses the ECB daily euro reference-rate table as its first FX
source. The infrastructure adapter validates the external XML and exposes a
canonical rate table; provider details do not enter the domain or API contract.
The table is cached for one hour. A rate may be used for at most four calendar
days after its observation date, allowing normal weekends and common holiday
gaps without treating an indefinitely old rate as current.

The current valuation contract is a **position subtotal**:

- It sums broker-reported position market values only. It does not derive a
  missing market value from quantity and price.
- Cash, balances, pending activity, and liabilities are excluded and the UI
  says so explicitly.
- Values already in the reporting currency use an identity rate. Other values
  are converted through the ECB's EUR base table.
- Cross rates are divided to 18 decimal places using half-even rounding. All
  multiplication and addition stays in the project-owned exact-decimal type.
  Currency display rounding remains a frontend concern.
- The response records calculation time, the earliest and latest effective
  position input times, every applied FX rate, its observation date, and its
  source. A broker timestamp takes precedence, followed by an account report
  as-of date and finally application retrieval time; those meanings are not
  conflated in persisted canonical data.
- Retained positions after a failed refresh produce a stale-position warning.
  Position observations more than 24 hours apart produce a mixed-time warning.
  These warnings do not hide the retained indicative subtotal.
- An account without any successful position synchronization, a missing
  position market value, missing required rate, stale rate, or unavailable FX
  source makes the entire subtotal unavailable. The application never treats
  unknown positions as zero, substitutes a rate of one, or silently drops an
  unvalued position.

This current subtotal is not a coherent historical snapshot. Snapshot creation
continues to require the stricter workflow-specific input policy from ADR-008.

## Consequences

Users can compare supported multi-currency positions in a chosen currency while
seeing exactly why a subtotal is incomplete or indicative. Later cash and
allocation work can reuse the reporting-currency preference and conversion
contract without relabeling the position-only result as a total.

The API read may depend on the ECB when a cross-currency rate is not cached.
Failure is contained to valuation: persisted positions remain available. The
one-hour process-local cache is intentionally simple for the current
single-process deployment; durable rate observations can be added when
historical snapshots or multi-instance deployment demonstrate the need.

ECB coverage is limited to its published currencies and its rates are daily,
informational reference values. Unsupported currencies make the subtotal
unavailable rather than triggering a broker-specific fallback.

## Alternatives Considered

### Sum each currency independently only

This remains safe but does not provide the requested application reporting
currency or a useful aggregate position valuation. It was the behavior before
this decision.

### Use each broker's base-currency conversion

Rejected because provider-specific rate sources and times would make the same
portfolio depend on account placement and would weaken cross-provider
comparability.

### Use a real-time commercial FX feed

Deferred. The current informational dashboard does not demonstrate a need for
executable intraday FX prices or the operational and credential cost of a
commercial provider.

### Treat missing rates or values as zero or one

Rejected because it creates a plausible but incorrect financial subtotal.
