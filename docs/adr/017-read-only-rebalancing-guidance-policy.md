# ADR-017: Read-Only Rebalancing Guidance Policy

## Status

Accepted

## Context

ADR-015 provides current asset-class allocation and targets. ADR-016 applies
new hypothetical money without reducing existing holdings. A separate question
is how the current portfolio would need to change to match its targets when no
new money is introduced.

The application can defend current reporting-currency values and asset-class
targets. It cannot yet defend instrument selection, broker-account eligibility,
tax lots, fees, taxes, minimum order sizes, liquidity, or executable prices.

## Decision

Rebalancing guidance is ephemeral, read-only, and calculated at asset-class
level. For each classified asset class, its target value is the current total
portfolio value multiplied by its target percentage. The signed difference
between target value and current value determines whether that class should
increase, decrease, or remain unchanged. The reported amount is the absolute
value of that difference.

Target-value percentage division shifts the exact decimal point by two places;
it does not round the calculation. Display rounding is separate and follows
the reporting currency's presentation precision.

Cash participates as an asset class. Decreasing cash is described as
reallocation, not a sale. The calculation does not introduce or remove
portfolio value and does not produce orders, order drafts, transfers, or broker
instructions.

Guidance is unavailable when the target plan or accepted allocation valuation
is unavailable. It is also unavailable while any holding remains unclassified,
because omitting that value would make the increases and decreases incomplete.
Stale valuation, mixed observation times, and concentration remain visible
warnings rather than being silently ignored.

The response includes the reporting currency, current total value, valuation
time, current and target values and percentages, increase/decrease/hold action,
inherited warnings, and structured limitations. Exact-decimal arithmetic and
stable asset-class ordering keep equivalent inputs deterministic.

The UI must disclose that instrument and account selection, fees, taxes, tax
lots, minimum sizes, liquidity, and execution are unavailable. It must not call
the output a trade, order, or personalized investment instruction.

## Consequences

Users can see why zero drift requires reallocating existing value and can
distinguish that scenario from adding new money. Every amount traces directly
to current value, target percentage, and current total value.

The result is not executable. A class-level decrease does not identify which
security or account should be reduced, and actual outcomes can differ because
of market movement and the excluded constraints.

## Alternatives Considered

### Select concrete instruments and accounts

Rejected because asset-class targets do not establish suitability,
tradability, account eligibility, or which tax lot should be changed.

### Assume fees, taxes, and liquidity are zero

Rejected because unavailable constraints are not known zeroes and could
materially change a real decision.

### Produce partial guidance with unclassified holdings

Rejected because increases and decreases would not account for the whole
portfolio and could falsely appear to reach the targets.

### Execute or prepare broker orders

Rejected by the read-only broker boundary. Any write-capable broker operation
requires a separate security and architecture decision.
