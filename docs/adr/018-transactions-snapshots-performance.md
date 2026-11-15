# ADR-018: Transactions, coherent snapshots, and performance returns

## Status

Accepted

## Context

ADR-008 requires a workflow-specific coherent valuation policy before creating
historical snapshots. ADR-013 and ADR-014 define the current positions-plus-cash
valuation, but explicitly do not authorize historical snapshots or returns.
Step 18 also requires external cash flows and broker corrections to have clear
semantics before performance is presented.

## Decision

Transactions are an optional read-only broker capability. A canonical
observation has a stable provider transaction ID, account, type, effective
time, currency, exact amount, retrieval time, and provider provenance. The
initial supported types are trade, dividend, fee, deposit, and withdrawal.
Unsupported providers remain unsupported; missing transaction capability is
never interpreted as an empty history.

Transaction synchronization is idempotent by provider, account, and provider
transaction ID. A changed observation with the same identity is an explicit
broker correction: the current canonical record is replaced and its revision
counter and correction time are retained. Records are not deleted merely
because one response omits them.

A standard snapshot is append-only and may be captured only when the combined
positions-plus-cash valuation is available and has no stale-data or mixed-time
warnings. The maximum input skew is therefore the 24-hour policy already used
by current valuation. The snapshot stores capture time, total exact value,
reporting currency, earliest and latest effective input times, and every FX
rate with its observation date and source. An identical capture request is
idempotent by its complete valuation-input fingerprint. Changing reporting
currency starts a new comparable series; returns never cross currencies.

The first return methodology is Modified Dietz over two selected snapshots:

`(ending value - beginning value - net external cash flow) /
 (beginning value + time-weighted external cash flow)`

Deposits are positive external flows and withdrawals negative. Each flow is
converted to the snapshot reporting currency using a retained, dated rate and
weighted by the fraction of the measurement period remaining after the flow.
Trades, dividends, and fees are internal portfolio effects and are reflected
through portfolio value rather than subtracted as external flows. The result is
unavailable when comparable snapshots, complete external-flow history, or
required historical FX inputs are unavailable, or when the denominator is
zero. Division uses 18 decimal places with half-even rounding.

The API must name the methodology and disclose the period, values, external
flows, and limitations. It must not label Modified Dietz as a time-weighted or
money-weighted rate of return and does not annualize the result.

## Consequences

Performance can be calculated without daily valuations while accounting for
the timing of user-controlled cash flows. Results remain estimates because
intraperiod valuation is unavailable. Immutable coherent snapshots and dated
FX inputs make calculations reproducible. Provider transaction adapters and
historical FX conversion can be added incrementally after their contracts are
validated.

Daily time-weighted returns are deferred until sufficiently dense coherent
snapshots exist. IRR is deferred because it requires a root-finding policy and
answers a different investor-experience question. Broker-reported performance
is not used because providers compose values and cash flows differently.
