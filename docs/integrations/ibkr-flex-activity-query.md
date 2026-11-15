# IBKR Flex Activity Query configuration

The production read-only Flex integration depends on a deliberately configured
Activity Query. Treat changes to this query like an integration-contract
change: inspect the sanitized response shape, update boundary tests, and review
normalization semantics before relying on new or renamed fields.

IBKR documents the
[Activity Flex Query creation workflow](https://www.ibkrguides.com/complianceportal/activityflexqueries.htm)
and the
[Flex Web Service credential setup](https://www.interactivebrokers.com/docs/web-api/flex-web-service/client-portal-configuration/enable-and-create-access-token).

Never record the Flex token, query ID, account identifier, or report values in
this document, source control, screenshots, issue trackers, or chat.

## Query window

- Query type: **Activity Flex Query**
- Period: **Last 365 Calendar Days**
- Date format: **yyyyMMdd**
- Time format: **HHmmss TimeZone**
- Date/time separator: **; (semi-colon)**
- Profit and loss: **Default**

The rolling window is not interpreted as unlimited account history. A
performance result is authorized only after transaction synchronization covers
the ending snapshot. Previously reconciled records are retained when older
records roll out of the provider response.

## Sections and fields

### Account Information

- Account ID
- Currency

Account ID is required to bind every observation to its provider account.
Currency is retained in the query contract even though the current Flex account
observation does not yet expose it as canonical base currency.

### Open Positions

Select summary-level open-position fields:

- Account ID
- Asset Category
- Conid
- Cost Basis Price
- Currency
- FIFO P&L Unrealized
- Level of Detail
- Listing Exchange
- Mark Price
- Position
- Position Value
- Report Date
- Side
- Symbol

The current adapter accepts summary stock positions. `Account ID`, `Asset
Category`, `Conid`, `Currency`, `Level of Detail`, `Position`, `Report Date`,
`Side`, and `Symbol` are required. Cost, mark, value, unrealized P&L, and
listing exchange remain explicitly unavailable when omitted.

### Cash Transactions

- Account ID
- Amount
- Conid
- Currency
- Date/Time
- Description
- Report Date
- Symbol
- Transaction ID
- Type

The validated paper-account response contained `Broker Interest Received` and
`Deposits/Withdrawals`. Unsupported future type labels fail the transaction
resource rather than being guessed.

### Trades

- Account ID
- Buy/Sell
- Conid
- Currency
- Date/Time
- IB Commission
- IB Commission Currency
- Net Cash
- Original Trade ID
- Proceeds
- Quantity
- Report Date
- Symbol
- Trade ID
- Trade Price
- Transaction Type

The canonical trade observation currently requires Account ID, Currency,
Date/Time, Net Cash, and Trade ID. Trades are internal portfolio effects for
Modified Dietz; they are not treated as deposits or withdrawals.

### Transaction Fees

Select the section in the Client Portal query. The observed Flex XML calls this
section `TransactionTaxes`, not `TransactionFees`. The paper response contained
no fee/tax records, so the integration does not infer an unobserved record
shape. Trade commissions remain reflected in trade net cash and snapshot
values. A populated `TransactionTaxes` record must be inspected and normalized
explicitly before it becomes a canonical fee transaction.

## Safe validation

After saving a query change, run:

```bash
npm run ibkr:flex:inspect
```

The inspector uses the encrypted local credential when exactly one owner is
registered and writes an ignored sanitized shape report under `.local/ibkr/`.
Review element names, section field names, cash-transaction type labels,
date/time shapes, and time-zone labels. Do not copy the raw Flex XML into a
tracked file.

Then run the focused contract tests:

```bash
npm test --workspace=@portfolio-decision-assistant/api -- \
  --run src/modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client.test.ts \
  src/modules/brokers/infrastructure/ibkr-flex/ibkr-flex-adapter.test.ts
```
