# Step 18 local acceptance

## Purpose

Verify that the authenticated application presents a reproducible
cash-flow-adjusted portfolio return without interpreting deposits as investment
performance. This scenario is synthetic and local-only; it does not validate a
real broker transaction contract.

## Prerequisites

For the database-backed check, the local identity must own only the mock
account. This is intentional: an aggregate user with a provider whose
transaction history is unsupported must receive `transaction-history-unavailable`
rather than a fabricated zero cash flow.

## Seed the deterministic history

Run:

```bash
npm run portfolio:seed-mock-performance
```

The optional command is idempotent and refuses non-loopback databases. It creates two
EUR snapshots, one on August 10, 2026 at EUR 1,000 and one on August 20, 2026 at
EUR 1,200, with a EUR 100 deposit halfway through the period. It verifies the
real application use case produces a Modified Dietz return of
`0.095238095238095238`, displayed as 9.52%.

## Deterministic browser scenario

The browser acceptance scenario uses the existing test-only authentication and
HTTP interception boundary, so it does not require a special Auth0 identity or
weaken transaction completeness for real local accounts:

```bash
npm run test:e2e -- e2e/authenticated.spec.ts
```

For a visible, manually paced run:

```bash
npm run dev:web:e2e
npm run test:e2e:watch -- e2e/authenticated.spec.ts
```

`dev:web:e2e` uses a test-only authentication adapter. Clicking **Sign in**
creates a local test session immediately; it intentionally does not send an
Auth0 network request. Production and normal `dev:web`/`dev:mock` runs continue
to use Auth0 redirects.

## Browser checklist

On the authenticated portfolio page:

- Confirm the Portfolio performance panel is keyboard reachable and readable
  in light and dark themes.
- Confirm it shows a 9.52% Modified Dietz return.
- Confirm beginning value is EUR 1,000, ending value is EUR 1,200, net external
  cash flow is EUR 100, and the period contains one external cash flow.
- Confirm the period is August 10–20, 2026 and the method limitations are
  visible without relying on color.
- Activate **Capture snapshot**. With the current mock valuation, confirm the
  application explicitly reports why capture was skipped rather than creating a
  normal-looking partial snapshot.
- Run the seed command again, refresh the page, and confirm the values and
  external-flow count do not change.

Record the date, browser, theme and keyboard checks, displayed values, snapshot
outcome, and any discrepancy in the Step 18 plan entry before declaring local
acceptance complete.
