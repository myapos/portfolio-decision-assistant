import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import type { BrokerPositionObservation } from '#modules/brokers/domain/broker-observation';
import type { BrokerTransactionObservation } from '#modules/brokers/application/ports/transaction-capability';
import {
  brokerReported,
  unavailable,
} from '#modules/brokers/domain/observed-value';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';
import { XMLParser } from 'fast-xml-parser';

const serviceBaseUrl =
  'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/';
const userAgent = 'PortfolioDecisionAssistant-Step8-Flex-Spike/1.0';
const reportPollIntervalMs = 2_000;
const reportPollAttempts = 5;

type Fetch = typeof fetch;
type Wait = (milliseconds: number) => Promise<void>;

export interface IbkrFlexClientOptions {
  readonly token: string;
  readonly queryId: string;
  readonly fetch?: Fetch;
  readonly wait?: Wait;
}

export interface IbkrFlexReportShape {
  readonly contentType: string;
  readonly elementNames: readonly string[];
  readonly hasOpenPositionsSection: boolean;
  readonly openPositionCount: number;
  readonly sectionFields: Readonly<Record<string, readonly string[]>>;
  readonly cashTransactionTypes: readonly string[];
  readonly timeZoneLabels: readonly string[];
  readonly dateTimeShapes: readonly string[];
}

export interface IbkrFlexPositionsReport {
  readonly providerAccountIds: readonly string[];
  readonly positions: readonly BrokerPositionObservation[];
  readonly transactions: readonly BrokerTransactionObservation[];
  readonly transactionHistoryComplete: boolean;
  readonly retrievedAt: string;
}

export class IbkrFlexClient {
  readonly #token: string;
  readonly #queryId: string;
  readonly #fetch: Fetch;
  readonly #wait: Wait;

  constructor(options: IbkrFlexClientOptions) {
    this.#token = requireNumericSecret(options.token, 'Flex token');
    this.#queryId = requireNumericSecret(options.queryId, 'Flex Query ID');
    this.#fetch = options.fetch ?? fetch;
    this.#wait = options.wait ?? wait;
  }

  async inspectReport(): Promise<IbkrFlexReportShape> {
    const report = await this.#retrieveReport();

    return describeXmlReport(report.body, report.contentType);
  }

  async getPositionsReport(): Promise<IbkrFlexPositionsReport> {
    const report = await this.#retrieveReport();
    return parsePositionsReport(report.body);
  }

  async #retrieveReport(): Promise<{
    readonly body: string;
    readonly contentType: string | null;
  }> {
    const sendResponse = await this.#request('SendRequest', {
      q: this.#queryId,
      t: this.#token,
      v: '3',
    });
    const sendBody = await sendResponse.text();
    const status = readElement(sendBody, 'Status');

    if (status !== 'Success') {
      throw flexFailure(sendBody);
    }

    const referenceCode = readElement(sendBody, 'ReferenceCode');

    if (referenceCode === undefined || !/^\d+$/.test(referenceCode)) {
      throw invalidProviderData('Flex did not return a valid reference code.');
    }

    for (let attempt = 1; attempt <= reportPollAttempts; attempt += 1) {
      const reportResponse = await this.#request('GetStatement', {
        q: referenceCode,
        t: this.#token,
        v: '3',
      });
      const reportBody = await reportResponse.text();

      if (readElement(reportBody, 'Status') !== 'Fail') {
        return {
          body: reportBody,
          contentType: reportResponse.headers.get('content-type'),
        };
      }

      const failure = flexFailure(reportBody);
      const generationPending = getProviderCode(failure) === '1019';

      if (!generationPending || attempt === reportPollAttempts) {
        throw failure;
      }

      await this.#wait(reportPollIntervalMs);
    }

    throw invalidProviderData('IBKR Flex report polling ended unexpectedly.');
  }

  async #request(
    endpoint: 'SendRequest' | 'GetStatement',
    parameters: Readonly<Record<string, string>>,
  ): Promise<Response> {
    const url = new URL(endpoint, serviceBaseUrl);
    url.search = new URLSearchParams(parameters).toString();

    let response: Response;

    try {
      response = await this.#fetch(url, {
        headers: {
          Accept: 'application/xml, text/xml, text/plain',
          'User-Agent': userAgent,
        },
        signal: AbortSignal.timeout(15_000),
      });
    } catch (cause) {
      throw new BrokerIntegrationError(
        'BROKER_UNAVAILABLE',
        'IBKR Flex Web Service is unavailable.',
        {
          retryable: true,
          cause: {
            errorName: cause instanceof Error ? cause.name : 'UnknownError',
          },
        },
      );
    }

    if (response.ok) return response;

    if (response.status === 429) {
      throw new BrokerIntegrationError(
        'RATE_LIMIT',
        'IBKR Flex Web Service rate limit was reached.',
        { retryable: true },
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new BrokerIntegrationError(
        'AUTHENTICATION',
        'IBKR Flex authentication failed.',
        { retryable: false },
      );
    }

    throw new BrokerIntegrationError(
      response.status >= 500 ? 'BROKER_UNAVAILABLE' : 'INVALID_BROKER_DATA',
      'IBKR Flex returned an unsuccessful response.',
      { retryable: response.status >= 500 },
    );
  }
}

function parsePositionsReport(xml: string): IbkrFlexPositionsReport {
  let document: unknown;

  try {
    document = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      parseAttributeValue: false,
    }).parse(xml);
  } catch {
    throw invalidProviderData('IBKR Flex returned malformed XML.');
  }

  const root = requireRecord(document, 'Flex report');
  const response = requireRecord(root.FlexQueryResponse, 'FlexQueryResponse');
  const statementsContainer = requireRecord(
    response.FlexStatements,
    'FlexStatements',
  );
  const statements = toArray(statementsContainer.FlexStatement);

  if (statements.length === 0) {
    throw invalidProviderData('IBKR Flex returned no account statements.');
  }

  const retrievedAt = new Date().toISOString();
  const positions: BrokerPositionObservation[] = [];
  const transactions: BrokerTransactionObservation[] = [];
  let transactionHistoryComplete = true;
  const providerAccountIds = statements.map((value) => {
    const statement = requireRecord(value, 'FlexStatement');
    const providerAccountId = statement.accountId;

    if (
      typeof providerAccountId !== 'string' ||
      providerAccountId.length === 0
    ) {
      throw invalidProviderData(
        'IBKR Flex statement has no account identifier.',
      );
    }

    const openPositions = statement.OpenPositions;
    if (openPositions === undefined) {
      throw invalidProviderData(
        'IBKR Flex statement has no OpenPositions section.',
      );
    }
    const reportDate = requireReportDate(statement.toDate);
    const rawPositions =
      openPositions === ''
        ? []
        : toArray(requireRecord(openPositions, 'OpenPositions').OpenPosition);
    for (const rawPosition of rawPositions) {
      positions.push(
        parsePosition(rawPosition, providerAccountId, reportDate, retrievedAt),
      );
    }

    const cashTransactions = statement.CashTransactions;
    const trades = statement.Trades;
    if (cashTransactions === undefined || trades === undefined) {
      transactionHistoryComplete = false;
    } else {
      const rawCashTransactions =
        cashTransactions === ''
          ? []
          : toArray(
              requireRecord(cashTransactions, 'CashTransactions')
                .CashTransaction,
            );
      const rawTrades =
        trades === '' ? [] : toArray(requireRecord(trades, 'Trades').Trade);
      for (const rawTransaction of rawCashTransactions) {
        transactions.push(
          parseCashTransaction(rawTransaction, providerAccountId, retrievedAt),
        );
      }
      for (const rawTrade of rawTrades) {
        transactions.push(parseTrade(rawTrade, providerAccountId, retrievedAt));
      }
    }

    return providerAccountId;
  });

  if (new Set(providerAccountIds).size !== providerAccountIds.length) {
    throw invalidProviderData(
      'IBKR Flex returned duplicate account statements.',
    );
  }

  const keys = positions.map(
    (position) =>
      `${position.providerAccountId}:${position.providerInstrumentId}`,
  );
  if (new Set(keys).size !== keys.length) {
    throw invalidProviderData('IBKR Flex returned duplicate positions.');
  }

  const transactionKeys = transactions.map(
    ({ providerAccountId, providerTransactionId }) =>
      `${providerAccountId}:${providerTransactionId}`,
  );
  if (new Set(transactionKeys).size !== transactionKeys.length) {
    throw invalidProviderData('IBKR Flex returned duplicate transactions.');
  }

  return {
    providerAccountIds,
    positions,
    transactions,
    transactionHistoryComplete,
    retrievedAt,
  };
}

function parseCashTransaction(
  raw: unknown,
  providerAccountId: string,
  retrievedAt: string,
): BrokerTransactionObservation {
  const transaction = requireRecord(raw, 'CashTransaction');
  requireMatchingAccount(transaction, providerAccountId, 'cash transaction');
  const amount = requiredDecimal(transaction.amount, 'cash transaction amount');
  const providerType = requiredText(transaction.type, 'cash transaction type');
  return {
    providerAccountId,
    providerTransactionId: `cash:${requiredText(transaction.transactionID, 'cash transaction ID')}`,
    type: cashTransactionType(providerType, amount),
    effectiveAt: parseFlexDateTime(transaction.dateTime),
    currency: requiredCurrency(transaction.currency),
    amount,
    providerObservedAt: null,
    retrievedAt,
  };
}

function parseTrade(
  raw: unknown,
  providerAccountId: string,
  retrievedAt: string,
): BrokerTransactionObservation {
  const trade = requireRecord(raw, 'Trade');
  requireMatchingAccount(trade, providerAccountId, 'trade');
  return {
    providerAccountId,
    providerTransactionId: `trade:${requiredText(trade.tradeID, 'trade ID')}`,
    type: 'trade',
    effectiveAt: parseFlexDateTime(trade.dateTime),
    currency: requiredCurrency(trade.currency),
    amount: requiredDecimal(trade.netCash, 'trade net cash'),
    providerObservedAt: null,
    retrievedAt,
  };
}

function requireMatchingAccount(
  record: Record<string, unknown>,
  providerAccountId: string,
  resource: string,
): void {
  if (record.accountId !== providerAccountId) {
    throw invalidProviderData(
      `IBKR Flex ${resource} account does not match its statement.`,
    );
  }
}

function cashTransactionType(
  providerType: string,
  amount: ExactDecimal,
): BrokerTransactionObservation['type'] {
  if (providerType === 'Deposits/Withdrawals') {
    if (amount.isZero()) {
      throw invalidProviderData(
        'IBKR Flex deposit or withdrawal has a zero amount.',
      );
    }
    return amount.toString().startsWith('-') ? 'withdrawal' : 'deposit';
  }
  if (providerType.startsWith('Broker Interest')) return 'interest';
  if (
    providerType.includes('Dividend') ||
    providerType.includes('Payment in Lieu')
  ) {
    return 'dividend';
  }
  if (
    providerType.includes('Fee') ||
    providerType.includes('Commission') ||
    providerType.includes('Withholding Tax')
  ) {
    return 'fee';
  }
  throw invalidProviderData(
    'IBKR Flex returned an unsupported cash transaction type.',
  );
}

function parseFlexDateTime(value: unknown): string {
  const source = requiredText(value, 'transaction date and time');
  const dateOnly = source.match(/^(\d{4})(\d{2})(\d{2})$/u);
  if (dateOnly !== null) {
    const [, year, month, day] = dateOnly;
    const result = new Date(
      Date.UTC(Number(year), Number(month) - 1, Number(day), 12),
    );
    if (
      Number.isNaN(result.getTime()) ||
      result.toISOString().slice(0, 10) !== `${year}-${month}-${day}`
    ) {
      throw invalidProviderData('IBKR Flex transaction date is invalid.');
    }
    // Some cash activities have calendar-day precision only. Noon UTC is a
    // deterministic neutral point within that provider-reported day.
    return result.toISOString();
  }
  const match = source.match(
    /^(\d{4})(\d{2})(\d{2});(\d{2})(\d{2})(\d{2}) ([A-Z]{2,5}|[+-]\d{4})$/u,
  );
  if (match === null) {
    throw invalidProviderData(
      'IBKR Flex transaction timestamp has an unsupported format.',
    );
  }
  const [, year, month, day, hour, minute, second, zone] = match;
  const local = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    ),
  );
  if (
    local.getUTCFullYear() !== Number(year) ||
    local.getUTCMonth() !== Number(month) - 1 ||
    local.getUTCDate() !== Number(day) ||
    local.getUTCHours() !== Number(hour) ||
    local.getUTCMinutes() !== Number(minute) ||
    local.getUTCSeconds() !== Number(second)
  ) {
    throw invalidProviderData('IBKR Flex transaction timestamp is invalid.');
  }
  const offsetMinutes = flexOffsetMinutes(zone!);
  const utc = local.getTime() - offsetMinutes * 60_000;
  const result = new Date(utc);
  if (Number.isNaN(result.getTime())) {
    throw invalidProviderData('IBKR Flex transaction timestamp is invalid.');
  }
  return result.toISOString();
}

function flexOffsetMinutes(zone: string): number {
  const namedOffsets: Readonly<Record<string, number>> = {
    UTC: 0,
    GMT: 0,
    EST: -5 * 60,
    EDT: -4 * 60,
    CET: 60,
    CEST: 2 * 60,
    EET: 2 * 60,
    EEST: 3 * 60,
  };
  const named = namedOffsets[zone];
  if (named !== undefined) return named;
  const match = zone.match(/^([+-])(\d{2})(\d{2})$/u);
  if (match === null) {
    throw invalidProviderData(
      'IBKR Flex transaction timestamp has an unsupported time zone.',
    );
  }
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -minutes : minutes;
}

function parsePosition(
  raw: unknown,
  providerAccountId: string,
  reportDate: string,
  retrievedAt: string,
): BrokerPositionObservation {
  const position = requireRecord(raw, 'OpenPosition');
  if (position.accountId !== providerAccountId) {
    throw invalidProviderData(
      'IBKR Flex position account does not match its statement.',
    );
  }
  if (
    position.assetCategory !== 'STK' ||
    position.levelOfDetail !== 'SUMMARY'
  ) {
    throw invalidProviderData(
      'IBKR Flex position category or detail is unsupported.',
    );
  }
  if (position.reportDate !== reportDate) {
    throw invalidProviderData(
      'IBKR Flex position date does not match its statement.',
    );
  }
  const conid = requiredText(position.conid, 'conid');
  if (!/^\d+$/u.test(conid)) {
    throw invalidProviderData('IBKR Flex position has an invalid conid.');
  }
  const quantity = requiredDecimal(position.position, 'position');
  if (quantity.isZero()) {
    throw invalidProviderData('IBKR Flex open position has zero quantity.');
  }
  if (
    (position.side === 'Long' && quantity.toString().startsWith('-')) ||
    (position.side === 'Short' && !quantity.toString().startsWith('-')) ||
    (position.side !== 'Long' && position.side !== 'Short')
  ) {
    throw invalidProviderData('IBKR Flex position side and quantity disagree.');
  }

  const symbol = requiredText(position.symbol, 'symbol');
  const currency = requiredCurrency(position.currency);
  const listingExchange = optionalText(position.listingExchange);
  return {
    providerAccountId,
    providerInstrumentId: conid,
    symbol,
    localSymbol: symbol,
    securityType: 'stock',
    ...(listingExchange === undefined ? {} : { listingExchange }),
    currency,
    quantity,
    averageCost: optionalDecimal(position.costBasisPrice),
    currentPrice: optionalDecimal(position.markPrice),
    marketValue: optionalDecimal(position.positionValue),
    unrealizedPnl: optionalDecimal(position.fifoPnlUnrealized),
    realizedPnl: unavailable('not-reported'),
    // Flex reports a calendar date, not an observation instant. Do not invent
    // a midnight timestamp with misleading precision.
    providerObservedAt: null,
    asOfDate: `${reportDate.slice(0, 4)}-${reportDate.slice(4, 6)}-${reportDate.slice(6, 8)}`,
    retrievedAt,
  };
}

function requiredText(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw invalidProviderData(`IBKR Flex position has an invalid ${name}.`);
  }
  return value;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function requiredDecimal(value: unknown, name: string): ExactDecimal {
  if (typeof value !== 'string') {
    throw invalidProviderData(`IBKR Flex position has an invalid ${name}.`);
  }
  try {
    return ExactDecimal.from(value);
  } catch {
    throw invalidProviderData(`IBKR Flex position has an invalid ${name}.`);
  }
}

function optionalDecimal(value: unknown) {
  return value === undefined || value === ''
    ? unavailable('not-reported')
    : brokerReported(requiredDecimal(value, 'financial value'));
}

function requiredCurrency(value: unknown): CurrencyCode {
  if (typeof value !== 'string') {
    throw invalidProviderData('IBKR Flex position has an invalid currency.');
  }
  try {
    return CurrencyCode.from(value);
  } catch {
    throw invalidProviderData('IBKR Flex position has an invalid currency.');
  }
}

function requireReportDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{8}$/u.test(value)) {
    throw invalidProviderData('IBKR Flex statement has an invalid end date.');
  }
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  if (new Date(`${iso}T00:00:00.000Z`).toISOString().slice(0, 10) !== iso) {
    throw invalidProviderData('IBKR Flex statement has an invalid end date.');
  }
  return value;
}

function requireRecord(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalidProviderData(`IBKR Flex ${name} has an invalid shape.`);
  }
  return value as Record<string, unknown>;
}

function toArray(value: unknown): readonly unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function requireNumericSecret(value: string, name: string): string {
  if (!/^\d+$/.test(value)) {
    throw new TypeError(`${name} must contain only digits.`);
  }

  return value;
}

function readElement(xml: string, name: string): string | undefined {
  const match = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`, 'u'));
  return match?.[1]?.trim();
}

function flexFailure(xml: string): BrokerIntegrationError {
  const providerCode = readElement(xml, 'ErrorCode');
  const authenticationCodes = new Set(['1011', '1012', '1013', '1015', '1016']);
  const rateLimitCodes = new Set(['1018']);
  const transientCodes = new Set(['1009', '1019', '1021']);

  if (providerCode !== undefined && authenticationCodes.has(providerCode)) {
    return new BrokerIntegrationError(
      'AUTHENTICATION',
      'IBKR Flex authentication or query authorization failed.',
      { retryable: false, cause: { providerCode } },
    );
  }

  if (providerCode !== undefined && rateLimitCodes.has(providerCode)) {
    return new BrokerIntegrationError(
      'RATE_LIMIT',
      'IBKR Flex Web Service rate limit was reached.',
      { retryable: true, cause: { providerCode } },
    );
  }

  if (providerCode !== undefined && transientCodes.has(providerCode)) {
    return new BrokerIntegrationError(
      'TRANSIENT',
      'IBKR Flex report generation is temporarily unavailable.',
      { retryable: true, cause: { providerCode } },
    );
  }

  return new BrokerIntegrationError(
    'INVALID_BROKER_DATA',
    'IBKR Flex rejected the report request.',
    {
      retryable: false,
      ...(providerCode === undefined ? {} : { cause: { providerCode } }),
    },
  );
}

function getProviderCode(error: BrokerIntegrationError): string | undefined {
  if (
    error.cause !== null &&
    typeof error.cause === 'object' &&
    'providerCode' in error.cause &&
    typeof error.cause.providerCode === 'string'
  ) {
    return error.cause.providerCode;
  }

  return undefined;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function invalidProviderData(message: string): BrokerIntegrationError {
  return new BrokerIntegrationError('INVALID_BROKER_DATA', message, {
    retryable: false,
  });
}

function describeXmlReport(
  xml: string,
  contentType: string | null,
): IbkrFlexReportShape {
  const elementNames = [
    ...new Set(
      [...xml.matchAll(/<([A-Za-z][A-Za-z0-9:_-]*)(?:\s|>|\/)/gu)].flatMap(
        (match) => (match[1] === undefined ? [] : [match[1]]),
      ),
    ),
  ].sort();

  if (elementNames.length === 0) {
    throw invalidProviderData('IBKR Flex returned a non-XML report.');
  }

  let document: unknown;
  try {
    document = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      parseAttributeValue: false,
    }).parse(xml);
  } catch {
    throw invalidProviderData('IBKR Flex returned malformed XML.');
  }
  const root = requireRecord(document, 'Flex report');
  const response = requireRecord(root.FlexQueryResponse, 'FlexQueryResponse');
  const statementsContainer = requireRecord(
    response.FlexStatements,
    'FlexStatements',
  );
  const statements = toArray(statementsContainer.FlexStatement).map((value) =>
    requireRecord(value, 'FlexStatement'),
  );
  const sectionFields: Record<string, readonly string[]> = {};
  for (const [sectionName, itemName] of [
    ['OpenPositions', 'OpenPosition'],
    ['CashTransactions', 'CashTransaction'],
    ['Trades', 'Trade'],
    // The Client Portal UI labels this section "Transaction Fees", while the
    // Flex XML contract observed from the configured query names it
    // TransactionTaxes.
    ['TransactionTaxes', 'TransactionTax'],
  ] as const) {
    sectionFields[sectionName] = collectSectionFields(
      statements,
      sectionName,
      itemName,
    );
  }
  const cashTransactionTypes = [
    ...new Set(
      statements.flatMap((statement) => {
        const section = statement.CashTransactions;
        if (section === undefined || section === '') return [];
        const records = toArray(
          requireRecord(section, 'CashTransactions').CashTransaction,
        );
        return records.flatMap((value) => {
          const type = requireRecord(value, 'CashTransaction').type;
          return typeof type === 'string' && type.length > 0 ? [type] : [];
        });
      }),
    ),
  ].sort();
  const timeZoneLabels = [
    ...new Set(
      statements.flatMap((statement) =>
        ['CashTransactions', 'Trades'].flatMap((sectionName) => {
          const section = statement[sectionName];
          if (section === undefined || section === '') return [];
          const itemName =
            sectionName === 'CashTransactions' ? 'CashTransaction' : 'Trade';
          return toArray(requireRecord(section, sectionName)[itemName]).flatMap(
            (value) => {
              const dateTime = requireRecord(value, itemName).dateTime;
              if (typeof dateTime !== 'string') return [];
              const label = dateTime.match(
                /\s([A-Za-z]{2,5}|[+-]\d{4})$/u,
              )?.[1];
              return label === undefined ? [] : [label];
            },
          );
        }),
      ),
    ),
  ].sort();
  const dateTimeShapes = [
    ...new Set(
      statements.flatMap((statement) =>
        ['CashTransactions', 'Trades'].flatMap((sectionName) => {
          const section = statement[sectionName];
          if (section === undefined || section === '') return [];
          const itemName =
            sectionName === 'CashTransactions' ? 'CashTransaction' : 'Trade';
          return toArray(requireRecord(section, sectionName)[itemName]).flatMap(
            (value) => {
              const dateTime = requireRecord(value, itemName).dateTime;
              return typeof dateTime === 'string'
                ? [dateTime.replace(/\d/gu, '#').replace(/[A-Za-z]/gu, 'A')]
                : [];
            },
          );
        }),
      ),
    ),
  ].sort();

  return {
    contentType: contentType ?? 'not-reported',
    elementNames,
    hasOpenPositionsSection: elementNames.includes('OpenPositions'),
    openPositionCount: [...xml.matchAll(/<OpenPosition(?:\s|>|\/)/gu)].length,
    sectionFields,
    cashTransactionTypes,
    timeZoneLabels,
    dateTimeShapes,
  };
}

function collectSectionFields(
  statements: readonly Record<string, unknown>[],
  sectionName: string,
  itemName: string,
): readonly string[] {
  const fields = new Set<string>();
  for (const statement of statements) {
    const section = statement[sectionName];
    if (section === undefined || section === '') continue;
    const records = toArray(requireRecord(section, sectionName)[itemName]);
    for (const value of records) {
      for (const field of Object.keys(requireRecord(value, itemName))) {
        fields.add(field);
      }
    }
  }
  return [...fields].sort();
}
