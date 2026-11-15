# ADR-019: Live history authorities and explainable portfolio insights

## Status

Accepted

## Context

Step 18 deliberately left real-provider transaction history unsupported until
the relevant provider resources were observed. Step 19 requires live Modified
Dietz inputs and useful alerts without fabricating missing monetary values or
introducing notification infrastructure before the in-application model is
proven.

IBKR Client Portal Gateway and Flex can describe the same account through
different transports. Gateway is suited to fresh current state while Flex
provides the configured long-window activity statement. Alpaca activity also
contains both fiat monetary events and asset-denominated execution or crypto
fee records that do not carry a trustworthy fiat amount.

## Decision

IBKR Flex is the transaction-history authority for an IBKR account and Client
Portal Gateway remains the preferred fresh current-state source. Transaction
completeness collapses these equivalent providers only when their provider
account identifiers match. Either transport may retain its own observations
and provenance; equivalence does not rewrite provider identities.

The Alpaca adapter imports activity only when the provider supplies a complete
fiat monetary amount and currency. Explicit deposits, withdrawals, ACATS cash
transfers, interest, dividends, and monetary fees are normalized. The observed
paper dashboard presents `JNLC` as `Journal cash between accounts`, establishing
a transfer for this single-account adapter; it is normalized from its signed
amount without depending on the unrelated raw description field. Executions
and asset-denominated crypto fees remain internal valuation effects and are not
converted using an invented price. Unknown activity types fail the resource
rather than being silently classified.

Initial insights are calculated on request from current normalized portfolio
state. They are deterministic and have stable semantic identifiers. The first
rules are:

- allocation drift at an absolute difference of at least 5 percentage points;
- asset-class concentration at 50% or more of portfolio value, reusing the
  allocation policy;
- stale valuation inputs under the existing valuation freshness policy; and
- latest position or cash synchronization failure for an owned logical
  account.

Every insight names its rule, evidence, and threshold where applicable. This
slice does not persist notification instances, delivery state, acknowledgement,
or preferences. Therefore evaluation is idempotent and cannot create duplicate
notifications. Delivery channels remain deferred.

## Consequences

Modified Dietz can become available for a combined IBKR and Alpaca owner after
each logical account has a successful supported history synchronization at or
after the ending snapshot's latest valuation input and two comparable coherent
snapshots. Using the input cutoff rather than the later button-click time keeps
a freshly synchronized valuation valid when it is captured. Failed, ambiguous,
stale, or incomplete history still makes the return unavailable. Cross-currency
external flows still require retained dated FX evidence under ADR-018 and are
not approximated with a current rate.

Until the UI offers explicit period selection, performance uses the latest two
coherent snapshots. Providers hidden by the runtime portfolio policy do not
participate in transaction completeness or cash-flow selection. This prevents
local acceptance fixtures from contaminating a live portfolio series while
preserving their immutable historical rows.

The insight endpoint is read-only, reproducible, and useful without a queue or
generic event bus. Threshold changes are product-policy changes and must update
tests and user-facing evidence together. Persistent notifications can be added
later if demonstrated use requires lifecycle and delivery semantics.
