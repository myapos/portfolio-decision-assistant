# Step 19 local acceptance

## Automated evidence

Run:

```bash
npm run verify
```

The broker boundary tests must confirm that IBKR Flex and Alpaca normalize only
validated monetary activity. The insight tests must confirm stable rule IDs,
inclusive thresholds, and visible evidence.

## Live-data prerequisites

- The [IBKR Flex Activity Query](../integrations/ibkr-flex-activity-query.md)
  matches the recorded account, position, trade, cash-transaction, fee-section,
  period, and date/time configuration.
- Alpaca paper credentials are registered for the same local user.
- Both live read-only synchronizations complete successfully.

## Browser checklist

- Trigger a manual synchronization and confirm both accounts retain their
  positions and cash balances.
- Capture two coherent snapshots at different times. Confirm performance stays
  unavailable until every logical account has successful transaction history.
- Synchronize provider state and transaction history, then capture the ending
  snapshot. Confirm performance becomes available only when history covers the
  snapshot's latest valuation input and every provider activity has an
  unambiguous canonical meaning.
- Confirm the displayed period uses the latest two coherent snapshots and does
  not include hidden mock acceptance history.
- Confirm a cross-currency external flow without a retained dated FX input is
  reported unavailable rather than converted using a current rate.
- Configure a target with at least 5 percentage points of drift and confirm the
  insight names the current percentage, target, drift, and threshold.
- Confirm a category at 50% or more shows concentration evidence.
- Confirm stale or failed resources produce a warning that identifies the
  affected account or valuation state.
- Refresh repeatedly and confirm no duplicate insight cards appear.
- Check keyboard navigation, light and dark themes, and that warning meaning is
  conveyed by text rather than color alone.

Record the date, browser, providers, displayed evidence, theme and keyboard
checks, and any discrepancy before marking Step 19 complete.

## Acceptance result

Completed locally on November 15, 2026. The browser name was not recorded.

- IBKR Flex synchronized one position and four canonical transactions; Alpaca
  paper synchronized one position, one cash balance, and one canonical monetary
  transaction.
- The Alpaca dashboard identified `JNLC` as `Journal cash between accounts`;
  its November 2 positive amount was normalized as a deposit before the tested
  snapshot period.
- Two distinct coherent live snapshots used the latest live series rather than
  hidden Step 18 mock fixtures.
- Modified Dietz became available for November 15, 2026, 15:43–15:48 Europe/Athens
  with unchanged beginning and ending values of EUR 1,093,332.55, zero external
  flows, and a 0.00% return.
- Allocation drift, cash concentration, stale valuation, and synchronization
  failure cards showed their evidence and thresholds. Repeated refreshes did
  not duplicate cards.
- Keyboard navigation and disclosure controls passed. Light and dark themes
  were readable, warning meaning did not rely on color, and the tester noted a
  personal preference for the less-bright dark theme.
- The live interval had no cross-currency external flow; the unavailable
  historical-FX path is therefore retained as deterministic automated coverage
  rather than claimed as a live observation.
