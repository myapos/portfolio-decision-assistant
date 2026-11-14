# ADR-015: Target Allocation and Classification Policy

## Status

Accepted

Extended by
[ADR-016](016-hypothetical-contribution-recommendation-policy.md) for
hypothetical new-money guidance and
[ADR-017](017-read-only-rebalancing-guidance-policy.md) for reallocating
existing portfolio value.

## Context

The application can now value positions and cash from multiple brokers in one
reporting currency. Target allocation and drift require an application-owned
plan plus a classification policy that does not mistake inconsistent broker
instrument codes for investment intent.

Current providers reliably expose the canonical security type used by the
integration boundary, but they do not provide a common, validated geography,
sector, or strategy taxonomy. IBKR may also report an exchange-traded fund with
the stock security code, demonstrating that a provider-derived type sometimes
needs an explicit correction.

## Decision

The first allocation dimension is asset class. Supported target classes are
stock, fund, bond, option, future, foreign exchange, cryptocurrency, cash, and
other. Position security type supplies the default classification, and cash
balances classify as cash. An unknown security type remains unclassified.

Users may persist an application-owned asset-class override for a current owned
instrument. The override takes precedence over canonical security type and does
not alter broker-normalized observations or portfolio positions. Geography,
sector, and strategy remain explicitly unsupported until a reliable external
source or a separately modeled user taxonomy is implemented; the application
must not infer them from ticker symbols, listing exchanges, or names.

Targets are per-user application configuration. Positive target percentages
must total exactly 100 percent and use at most four decimal places. Current
allocation includes supported position market values and cash in the existing
portfolio reporting currency. It uses the same validated valuation inputs and
foreign-exchange rates as ADR-013 and ADR-014.

Current percentage is calculated as category value divided by the combined
portfolio value, multiplied by 100, and rounded once to four decimal places
using half-even rounding. Drift is current percentage minus target percentage,
so positive drift means above target and negative drift means below target.
Display rounding remains separate.

Allocation is unavailable when the combined valuation is unavailable or not
positive. Unclassified holdings, retained stale valuation inputs, observation
time skew, and concentration remain visible limitations. A category is marked
concentrated when it represents at least 50 percent of the valued portfolio;
this is an informational signal, not investment advice.

## Consequences

Targets and overrides remain independent of broker state and survive broker
synchronization. Users can correct known classification mismatches without
changing authoritative provider data. Allocation stays deterministic and uses
exact decimals across persistence and the API.

The first slice does not provide geography, sector, strategy, look-through fund
holdings, or recommendations. The 50 percent concentration threshold is a
simple disclosed policy and may later become user-configurable if product
evidence warrants it.

## Alternatives Considered

### Infer classifications from symbols, names, or exchanges

Rejected because the result would look authoritative while being unreliable
for funds, depositary receipts, multinational issuers, and broker-specific
symbols.

### Store classification inside synchronized positions

Rejected because user intent and corrections are application-owned data, while
positions are broker-owned current state with a different lifecycle.

### Calculate allocation from native-currency values

Rejected because percentages across unlike currencies are meaningless. The
accepted reporting-currency valuation is the coherent input.

### Use JavaScript numbers for percentages

Rejected because drift is financial decision-support output and must retain the
project's exact-decimal guarantees.
