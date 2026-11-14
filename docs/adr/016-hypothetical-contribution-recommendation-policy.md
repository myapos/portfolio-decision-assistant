# ADR-016: Hypothetical Contribution Recommendation Policy

## Status

Accepted

## Context

ADR-015 provides an exact current asset-class allocation and application-owned
targets. A user who plans to add money needs an explainable way to see how that
new money could reduce existing allocation drift without implying that the
application can transfer funds, choose securities, or place orders.

The first recommendation must work with the information the application can
currently defend: valued asset classes, configured targets, the reporting
currency, and explicit valuation warnings. It does not yet have reliable fees,
tax treatment, instrument eligibility, account constraints, minimum order
sizes, or liquidity data.

## Decision

Contribution recommendations are hypothetical, ephemeral, and read-only. The
user supplies a positive amount in the current reporting currency with at most
two decimal places and a minimum supported increment of `0.01`. The amount is
not persisted and does not represent a deposit, transfer, order, or instruction
to a broker.

The recommendation operates at the configured asset-class level. It first
calculates the portfolio value after the hypothetical contribution. For every
target asset class, it calculates the positive monetary shortfall between its
target ending value and current value. Overweight classes have a zero shortfall
and never receive a negative recommendation.

The contribution is divided among positive shortfalls in proportion to their
size. Recommended amounts use exact decimal arithmetic and half-even rounding
to two decimal places. Classes are processed in stable asset-class order and
the final positive-shortfall class receives the remaining amount, ensuring the
recommendations total the contribution exactly.

The response includes the input amount, reporting currency, valuation time,
portfolio value before and after, current and estimated percentages, targets,
estimated signed drift, inherited valuation warnings, and structured
limitations. Recommendation output is unavailable when the target plan is not
configured or the accepted allocation valuation is unavailable.

The UI must explain that the result:

- does not select a broker account or instrument;
- excludes fees and taxes;
- uses only the reporting currency and current valued portfolio state; and
- never places or prepares an executable order.

## Consequences

Equivalent portfolio state, targets, and contribution input produce the same
recommended amounts. New money can be explored without modifying portfolio or
broker state, and every amount can be traced to a disclosed target shortfall.

The result is guidance at asset-class resolution, not a complete investment
plan. It may retain limitations from stale, mixed-time, concentrated, or
unclassified portfolio inputs. Instrument selection, account eligibility,
minimum trade sizes, fees, taxes, and liquidity require reliable future inputs
before they can constrain recommendations.

## Alternatives Considered

### Allocate everything to the largest shortfall

This is easy to calculate but can ignore other materially underweight target
classes and creates abrupt changes when two shortfalls are close. Rejected in
favor of proportional, stable guidance.

### Optimize to the mathematically closest ending allocation

A constrained optimizer could minimize a selected drift metric. It would add a
less transparent policy choice and implementation burden before account,
instrument, fee, tax, and lot constraints exist. Deferred until those inputs
make optimization materially more useful.

### Recommend specific instruments or accounts

Rejected because asset-class targets do not identify the user's preferred
security or establish that a particular account or instrument is eligible,
tradable, liquid, or appropriate.

### Treat existing cash as the contribution

Rejected because Step 16 models genuinely new hypothetical money. Moving
existing cash or selling holdings belongs to separate read-only rebalancing
guidance with different semantics.
