# ADR-014: Account Cash and Total Valuation

## Status

Accepted

Extends [ADR-013](013-portfolio-valuation-and-currency-policy.md) from a
position-only subtotal to an explicitly composed positions-plus-cash valuation.

## Context

Step 13 intentionally excluded cash because provider semantics had not yet been
validated. Provider evidence now establishes a shared read-only cash concept:

- [Alpaca `GET /v2/account`](https://docs.alpaca.markets/us/reference/getaccount-1)
  reports `cash` in the account's `currency`.
- [IBKR Client Portal `GET /portfolio/{accountId}/ledger`](https://ibkrcampus.com/docs/web-api/api-reference/trading/trading-portfolio/get-portfolio-ledger)
  reports `cashbalance` and `settledcash` by currency, plus a synthetic `BASE`
  aggregate.

Buying power, available funds, margin, receivables, and net liquidation value
have different meanings and are not interchangeable with cash. IBKR Flex does
not currently provide a validated cash resource in this application.

## Decision

Cash balances are an optional broker capability rather than part of the minimal
broker adapter. Alpaca paper and IBKR Client Portal Gateway implement it; IBKR
Flex does not.

The canonical cash observation contains account identity, currency, cash,
optional settled cash, provider observation time, and retrieval time. Alpaca's
`cash` maps to cash and leaves settled cash unavailable. IBKR's per-currency
`cashbalance` maps to cash and `settledcash` maps separately. The IBKR `BASE`
row is excluded because summing it with currency rows would double-count cash.

Cash synchronizes and persists independently from positions. Each resource has
its own success and failure freshness. A cash failure retains the last valid
cash state and does not roll back a successful position refresh, and vice
versa. An empty or malformed provider cash resource is not interpreted as a
known zero.

Valuation exposes three derived amounts in the user's reporting currency:

1. Position subtotal.
2. Cash subtotal.
3. Combined estimated portfolio value.

Every amount preserves exact-decimal conversion, applied foreign-exchange rate
provenance, input timestamps, and unavailable reasons. The combined value is
available only when both component subtotals are available. Negative cash is
valid and must not be clamped to zero.

The combined value still excludes buying power, margin, pending activity,
accrued interest or dividends, liabilities not represented in cash, and any
unsupported account resource. The UI discloses these exclusions.

## Consequences

Users can see broker-reported cash by currency and an estimated combined value
without conflating cash with buying power or broker net liquidation value.
Independent resource freshness makes partial failures visible while preserving
valid data.

The API and persistence model become larger, and equivalent IBKR CPGW/Flex
accounts must select the freshest position and cash resources independently.
Historical snapshots remain outside this decision and continue to require
ADR-008's explicit coherence policy.

## Alternatives Considered

### Use broker-reported portfolio or net liquidation value

Rejected because providers compose these values differently, and it would make
cross-broker totals depend on provider-specific policy.

### Treat buying power as cash

Rejected because margin can make buying power materially larger than owned
cash.

### Represent cash as a synthetic position

Rejected because cash has independent provider endpoints, freshness, and
settlement semantics. Modeling it as a security position would obscure those
differences.

### Require Flex cash before showing any IBKR cash

Rejected. CPGW is the validated fresh balance source; Flex remains a delayed
position fallback and unsupported data is not fabricated.
