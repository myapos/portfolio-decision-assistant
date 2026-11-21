# Portfolio Information Architecture

## Status

Implemented as the initial post-MVP frontend redesign. The route structure,
persistent status, compact overview, broker sub-navigation, and responsive
record layouts are in place. Visual hierarchy and content density remain open
to refinement from page-by-page user feedback.

## Purpose

The MVP placed portfolio capabilities on one long page so each vertical slice
could be validated in context. With Steps 1-19 complete, that page now mixes
overview information, analysis, guidance, broker details, and operational
status. This design groups related information into stable destinations while
preserving the evidence, provenance, freshness, and limitations needed to
interpret financial results correctly.

This is a frontend information-architecture decision, not an ADR. It does not
change the SPA/backend boundary, API authority, financial calculations,
security model, or read-only broker policy established by the accepted ADRs.

## Navigation model

The authenticated portfolio area will use this primary order:

1. **Overview**
2. **Performance**
3. **Allocation**
4. **Guidance**
5. **Insights**
6. **Accounts**

Overview remains first because users need the portfolio's value, freshness,
and overall health before interpreting analytical results. Performance is the
first detailed analytical destination and should also receive prominent
summary treatment on Overview.

On wider screens, the destinations may be presented as a horizontal menu or
accessible tab-like navigation. On smaller screens they may collapse into a
menu or another space-efficient navigation pattern. The implementation must
preserve the same destinations, order, URLs, and meaning across layouts.

Navigation changes the current destination rather than acting as an in-page
filter. Each destination therefore needs a meaningful URL that can be
bookmarked, refreshed, and reached with browser back and forward navigation.
The proposed route structure is:

```text
/portfolio
/portfolio/performance
/portfolio/allocation
/portfolio/guidance
/portfolio/insights
/portfolio/accounts
/portfolio/accounts/ibkr
/portfolio/accounts/alpaca
```

The exact router representation may change during implementation, but the
user-visible deep-link behavior must remain.

## Destination responsibilities

### Overview

Overview provides a compact answer to three questions: what is the portfolio
worth, how is it doing, and can the displayed data be trusted?

It should contain:

- estimated total portfolio value and reporting currency;
- the persistent portfolio status summary;
- a prominent performance summary linked to Performance;
- a current-versus-target allocation summary linked to Allocation;
- the most important active insights linked to Insights;
- aggregate cash and account summaries linked to Accounts; and
- visible freshness, unavailability, or retained-data warnings that materially
  affect the overview figures.

Overview should summarize rather than duplicate complete tables, methodology,
configuration forms, or every insight.

### Performance

Performance owns historical valuation and return interpretation:

- Modified Dietz return;
- beginning portfolio value;
- ending portfolio value;
- measurement period and snapshot information;
- external cash-flow total and count;
- snapshot capture control;
- methodology education; and
- limitations such as incomplete history or unavailable historical FX.

Future period selection belongs here. Until it is implemented, the page must
clearly state that performance uses the latest two eligible coherent
snapshots.

### Allocation

Allocation owns the relationship between current holdings and the user's plan:

- current allocation by asset class;
- target allocation and signed drift;
- target-plan configuration;
- instrument classification overrides; and
- classification, concentration, freshness, and time-skew limitations relevant
  to the calculation.

### Guidance

Guidance groups the two read-only answers to "what could I change?":

- hypothetical contribution recommendations; and
- asset-class rebalancing guidance.

The page must preserve the distinction between adding new money and
redistributing existing portfolio value. It must retain the current warnings
that guidance does not select instruments or accounts, model fees or taxes, or
prepare or place orders.

### Insights

Insights owns application-generated signals and their evidence:

- allocation drift;
- concentration;
- stale valuation inputs;
- synchronization failures; and
- other deterministic rules introduced for demonstrated needs.

Each insight must continue to expose its severity, evidence, threshold, and
limitations. A count of insights needing attention may appear in navigation,
but the count must not be the only indication that attention is required.

### Accounts

Accounts owns broker- and account-level detail. IBKR and Alpaca form secondary
navigation within this destination. Each broker view may contain:

- owned accounts and account metadata;
- positions;
- cash balances;
- position and cash freshness;
- synchronization state and last successful update; and
- provider provenance and resource-specific failures.

Detailed cash balances belong here rather than in primary navigation. Overview
shows the aggregate cash summary and links to the underlying account detail.
The design must remain extensible to another broker without embedding a
two-broker assumption into shared components or routes.

## Persistent portfolio status

Portfolio status must remain visible in a clean, consistent position in the
authenticated portfolio header. Its compact form should communicate both the
state and the most relevant time, for example:

```text
Portfolio status: Up to date · Updated 4 minutes ago
Portfolio status: Needs attention · 2 issues
```

Selecting the status summary should reveal or navigate to details covering:

- overall valuation availability and freshness;
- active synchronization progress;
- per-broker state;
- failed, retained, incomplete, or unsupported resources;
- transaction-history completeness;
- last successful update times; and
- links to the account or insight where the user can investigate further.

The user-visible vocabulary is:

- **Up to date**
- **Synchronizing**
- **Stale**
- **Partially available**
- **Unavailable**
- **Needs attention**

These labels describe distinct financial and operational states and must not
collapse unavailable or failed data into zero. Text and appropriate semantics
must accompany icons and color.

Status information follows this hierarchy:

1. persistent overall status in the portfolio header;
2. a concise status summary on Overview;
3. broker and resource details under Accounts; and
4. explainable consequences under Insights.

This avoids duplicating full diagnostics on every page while keeping material
warnings visible wherever affected financial values are shown.

## Interaction and accessibility requirements

- Use semantic navigation and links for destinations. Do not imitate links
  with click handlers on non-interactive elements.
- Indicate the current destination programmatically as well as visually.
- Preserve logical keyboard order, visible focus, and browser navigation.
- Do not use color alone for active navigation, status, drift, or severity.
- Keep status and material warnings reachable without hover.
- Move focus deliberately only when an interaction such as opening a status
  dialog requires it; normal route changes must not create surprising focus
  behavior.
- Preserve readable contrast with semantic design tokens in system, light, and
  dark themes.
- Keep primary actions and financial summaries usable at narrow widths without
  requiring horizontal page scrolling.
- Use concise summaries with links to evidence rather than hiding limitations
  behind decorative tooltips.

## Asynchronous feedback and layout stability

Loading feedback distinguishes initial acquisition from background work. When a
query has no usable data yet, the destination renders a feature-shaped skeleton
that reserves approximately the same responsive geometry as the eventual
summary, metric grid, or record collection. Skeletons are presentation only:
they are hidden from assistive technology and accompanied by one concise live
status message naming the information being loaded.

Once usable data exists, refetching must preserve it. Broker synchronization and
query refreshes show compact textual progress in a fixed overlay toast,
accompanied by an indeterminate spinner, without inserting transient content
into the page flow, replacing financial values with skeletons, or blanking the
current route. The persistent portfolio status remains the authoritative
ongoing state. Successful refresh toasts dismiss automatically; partial failures
remain available as in-flow diagnostics after the transient toast disappears.
This makes retained data readable while clearly distinguishing it from a
completed refresh. Mutations such as snapshot capture,
allocation-plan saving, contribution calculation, and explicit refresh use an
inline spinner and a verb describing the active operation inside the initiating
control.

Skeleton and progress styling must use semantic design tokens in system, light,
and dark themes. Skeleton motion is subtle and disabled when
`prefers-reduced-motion: reduce` is active. Progress cannot be communicated by
animation alone: controls retain text, affected regions expose `aria-busy`, and
errors continue to replace progress with an explicit alert. Route navigation
and unaffected controls remain usable during background work.
Toast entry and exit use brief opacity and vertical-motion transitions so state
changes are noticeable without delaying interaction. Reduced-motion preference
removes both the movement and fade animation.
All native disclosures, including compact navigation, status details,
methodology explanations, record details, and allocation-plan configuration,
use the same brief size-and-opacity transition without replacing their
`details` and `summary` semantics.

## State and data ownership

Navigation state should be represented by the router and URL. Temporary local
interactions, such as an expanded explanation, remain local React state.
Remote portfolio data remains TanStack Query state obtained through the
generated OpenAPI client. The redesign must not copy API data into a new global
client store merely to share it between destinations.

Portfolio destination modules are loaded on demand behind an accessible route
skeleton. Shared portfolio queries, synchronization, navigation, and status
remain owned by the eager workspace shell so changing destinations reuses
cached server state rather than restarting portfolio requests. A destination
download or render failure is contained by the workspace and offers an explicit
page reload instead of leaving the authenticated application blank.

The first implementation should reuse existing API responses and calculations.
If a destination demonstrates that a new read model is necessary, its API
contract should be designed explicitly rather than reconstructing backend
domain logic in the browser.

## Frontend code organization

The routed portfolio workspace should remain discoverable as it grows:

- Keep one meaningful exported React component per file. Route pages,
  navigation elements, account detail, status, and reusable cards are separate
  components rather than private components collected in a large page file.
- Keep route pages declarative. The portfolio workspace owns shared query and
  synchronization orchestration; each page owns only the composition required
  for its destination.
- Extract reusable formatting, selection, filtering, status derivation, and
  revision logic from React components into named files under `utils/`.
- Prefer one cohesive utility concern per file. Do not create files for
  incidental one-line expressions that have no independent meaning.
- Add direct unit tests for every extracted utility that contains a decision,
  transformation, financial presentation rule, or fallback.
- Test React components through visible output, semantics, navigation, and
  interaction rather than testing private implementation details.

This organization is a maintainability convention, not authorization to create
generic shared abstractions. Code moves into shared areas only after more than
one feature demonstrates the same ownership and semantics.

## Responsive behavior

The redesign will be mobile-first and will use the existing Tailwind breakpoint
scale rather than JavaScript viewport detection. Content order and route state
must remain the same at every width; CSS changes presentation, not financial
meaning.

### Compact layout: below 768 px

- Stack the portfolio title, overall status, navigation control, and page
  actions vertically. The status control occupies its own row so its label and
  update time are not truncated.
- Replace the six-link horizontal menu with a clearly labelled **Portfolio
  section** disclosure. Its closed state names the current destination, for
  example `Portfolio section: Performance`. Its open state contains ordinary
  route links in the documented order.
- The disclosure must expose expanded state to assistive technology, close on
  Escape and after route selection, and return focus to its trigger when
  dismissed. It must not be a hover-only menu.
- Opening and closing the disclosure uses a brief size-and-opacity transition
  while retaining native `details` and `summary` behavior. The transition is
  removed when reduced motion is requested.
- Keep the overall status present on every route, but do not make the entire
  header sticky. Selecting status expands a full-width details region directly
  below the header; this avoids a small popover or modal competing for limited
  space.
- Render page summaries and independent cards in one column. Place the primary
  value or result first, then its period, freshness, provenance, warnings, and
  actions in reading order.
- Stack related metric values as a one-column definition list by default. A
  two-column metric grid may begin at 640 px only when every label and value
  fits without truncation.
- Make form fields and primary actions full width where that improves touch
  use. Secondary actions may size to their content, but all interactive targets
  must be at least 44 by 44 CSS pixels and must not depend on icon-only meaning.
- Present IBKR and Alpaca as a compact secondary link list or two-item segmented
  navigation. If more brokers are added, allow wrapping or change to the same
  disclosure pattern; do not require swipe-only discovery.

### Regular layout: 768–1023 px

- Show the primary destinations as a horizontal navigation bar when all six
  labels fit at 200% text zoom without truncation. If they do not fit, retain
  the compact disclosure rather than introducing horizontal navigation
  scrolling.
- Use one or two content columns according to meaning. Independent overview
  summaries may share a row; status, warnings, forms, explanations, and
  full-width analysis remain spanning content.
- Keep page-level actions beside the heading only when this does not compress
  the heading or status. Otherwise place them on the following row.

### Wide layout: 1024 px and above

- Use the horizontal primary navigation and the existing bounded content
  container.
- Allow denser summary grids, including up to four short performance metrics in
  one row. Detailed prose, warnings, configuration, and evidence retain a
  readable line length rather than expanding to fill the viewport.
- Use multiple columns only for independently understandable content. Do not
  place sequential tasks or a warning separate from the value it qualifies.

### Positions, balances, and other dense records

Desktop tables must not simply be squeezed onto a phone. Below 768 px,
positions and cash balances will use a record-list presentation backed by the
same view model as the desktop table:

- show the instrument or currency, current value, quantity or balance, and
  freshness in the collapsed record;
- expose the remaining identifiers, provenance, timestamps, and limitations in
  an accessible details region;
- retain explicit column labels as definition terms rather than relying on
  spatial alignment; and
- keep sorting or filtering controls above the collection if those capabilities
  are later introduced.

At 768 px and above, use semantic tables when row-and-column comparison is
valuable. If an unusually wide table still needs overflow, confine horizontal
scrolling to a labelled table region with visible overflow affordance; the
whole page must never scroll horizontally. No field may be omitted solely
because of viewport size.

### Responsive status and warnings

The compact status summary always shows the textual state. The timestamp may
move to a second line, but it must not disappear. Material warnings remain next
to the affected summary and may additionally link to Insights or Accounts.
Responsive layouts must not move all warnings into the global status panel and
leave a financial value looking unqualified.

### Responsive verification

Browser acceptance will cover at least 320, 375, 768, 1024, and 1440 CSS-pixel
viewport widths in the dark and light themes. It will also verify:

- browser text zoom at 200%;
- keyboard-only navigation through both navigation forms;
- visible focus and correct focus return for disclosures;
- no page-level horizontal overflow;
- readable long currency values, account labels, timestamps, and warning text;
- touch-sized actions at compact widths; and
- direct navigation, refresh, back, and forward behavior for every route.

System theme remains covered separately because its rendered colors resolve to
either the light or dark token set. Responsive changes may alter layout density,
but must not remove status, provenance, warnings, calculation limitations, or
data fields.

## Non-goals

This redesign does not:

- change financial calculations or their authority;
- introduce a backend-for-frontend or new API solely for layout convenience;
- introduce micro-frontends or a new frontend framework;
- add notification delivery or acknowledgement state;
- add trading, order preparation, or money movement;
- make IBKR or Alpaca data interchangeable when provenance matters; or
- make light theme the preferred theme; all three supported theme modes remain
  functional and accessible.

## Implementation sequence

1. Inventory the current page sections, queries, mutations, and warning states.
2. Introduce route-aware primary navigation and persistent status without
   changing the underlying feature behavior.
3. Build Overview from compact summaries linked to detailed destinations.
4. Move Performance, Allocation, and Guidance into their destinations.
5. Move deterministic signals into Insights.
6. Build Accounts with broker-level secondary navigation and move positions and
   cash detail there.
7. Remove obsolete duplicate rendering only after route and browser tests prove
   that every state remains reachable.
8. Refine responsive layout and visual hierarchy from page-by-page feedback.

Each stage should remain reviewable and should avoid a single all-at-once page
rewrite.

## Acceptance criteria

- Every existing portfolio capability and warning remains reachable.
- Overview makes value, performance, important insights, cash, and overall
  status understandable without reproducing all detail.
- Performance is the first detailed analytical destination.
- Guidance clearly separates contribution and rebalancing scenarios.
- Accounts provides distinct IBKR and Alpaca detail with provenance intact.
- Refreshing or directly opening a destination preserves the selected page.
- Browser back and forward navigation work as expected.
- Overall status remains visible on every portfolio destination.
- The complete flow is keyboard-operable and meaning does not depend on color.
- System, light, and dark themes remain readable at desktop and narrow widths.
- Loading, empty, unavailable, stale, partial, synchronizing, failure, and
  success states remain explicit.

## Evidence that would require revisiting this design

Revisit the navigation model if user testing shows that users cannot predict
where information belongs, frequently need to compare details split across
destinations, or primarily work within a single broker rather than the
aggregate portfolio. Create or supersede an ADR only if the response would
change an accepted architectural boundary, technology, security model, data
authority, or deployment model.
