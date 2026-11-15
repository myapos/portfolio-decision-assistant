import type { BrokerAdapter } from '#modules/brokers/application/ports/broker-adapter';
import type {
  BrokerCashBalanceObservation,
  CashBalanceCapability,
} from '#modules/brokers/application/ports/cash-balance-capability';
import type { AlpacaPaperCredentials } from '#modules/brokers/application/ports/alpaca-paper-credential-vault';
import type {
  BrokerTransactionObservation,
  TransactionCapability,
} from '#modules/brokers/application/ports/transaction-capability';
import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import type {
  BrokerAccountObservation,
  BrokerPositionObservation,
} from '#modules/brokers/domain/broker-observation';
import {
  brokerReported,
  unavailable,
} from '#modules/brokers/domain/observed-value';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const paperApiBaseUrl = new URL('https://paper-api.alpaca.markets/v2/');
const maximumResponseBytes = 1024 * 1024;
const requestTimeoutMs = 5_000;

interface AlpacaResponse {
  readonly statusCode: number;
  readonly body: string;
}

export type AlpacaPaperRequest = (
  path: string,
  credentials: AlpacaPaperCredentials,
) => Promise<AlpacaResponse>;

export interface AlpacaPaperAdapterOptions {
  readonly credentials: AlpacaPaperCredentials;
  readonly now?: () => Date;
  readonly request?: AlpacaPaperRequest;
}

/** Read-only adapter pinned to Alpaca's isolated paper API. */
export class AlpacaPaperAdapter
  implements BrokerAdapter, CashBalanceCapability, TransactionCapability
{
  readonly #credentials: AlpacaPaperCredentials;
  readonly #now: () => Date;
  readonly #request: AlpacaPaperRequest;
  readonly #account: Promise<{
    readonly observation: BrokerAccountObservation;
    readonly cash: unknown;
  }>;

  constructor(options: AlpacaPaperAdapterOptions) {
    this.#credentials = validateCredentials(options.credentials);
    this.#now = options.now ?? (() => new Date());
    this.#request = options.request ?? createPaperRequest();
    this.#account = this.#loadAccount();
  }

  async getAccounts(): Promise<readonly BrokerAccountObservation[]> {
    return [(await this.#account).observation];
  }

  async getPositions(
    providerAccountId: string,
  ): Promise<readonly BrokerPositionObservation[]> {
    const account = (await this.#account).observation;
    if (account.providerAccountId !== providerAccountId) {
      throw failure(
        'AUTHORIZATION',
        'The requested Alpaca paper account is unavailable.',
        false,
      );
    }
    if (account.baseCurrency.status !== 'available') {
      throw invalidData('Alpaca paper account currency is unavailable.');
    }
    const accountCurrency = account.baseCurrency.value;

    const response = await this.#request('positions', this.#credentials);
    requireSuccessfulResponse(response);
    const rawPositions = requireRecordArray(
      parseJson(response.body),
      'positions',
    );
    const retrievedAt = this.#now().toISOString();
    const positions: BrokerPositionObservation[] = [];
    for (const position of rawPositions) {
      const assetId = requiredText(position.asset_id, 'asset identifier');
      const assetResponse = await this.#request(
        `assets/${encodeURIComponent(assetId)}`,
        this.#credentials,
      );
      requireSuccessfulResponse(assetResponse);
      positions.push(
        parsePosition(
          position,
          requireRecord(parseJson(assetResponse.body), 'asset'),
          providerAccountId,
          accountCurrency,
          retrievedAt,
        ),
      );
    }
    const identifiers = positions.map(
      ({ providerInstrumentId }) => providerInstrumentId,
    );
    if (new Set(identifiers).size !== identifiers.length) {
      throw invalidData(
        'Alpaca paper returned duplicate position identifiers.',
      );
    }
    return positions;
  }

  async getCashBalances(
    providerAccountId: string,
  ): Promise<readonly BrokerCashBalanceObservation[]> {
    const account = await this.#account;
    if (account.observation.providerAccountId !== providerAccountId) {
      throw failure(
        'AUTHORIZATION',
        'The requested Alpaca paper account is unavailable.',
        false,
      );
    }
    if (account.observation.baseCurrency.status !== 'available') {
      throw invalidData('Alpaca paper account currency is unavailable.');
    }
    return [
      {
        providerAccountId,
        currency: account.observation.baseCurrency.value,
        cash: requiredDecimal(account.cash, 'cash balance'),
        settledCash: null,
        providerObservedAt: null,
        retrievedAt: account.observation.retrievedAt,
      },
    ];
  }

  async getTransactions(
    providerAccountId: string,
  ): Promise<readonly BrokerTransactionObservation[]> {
    const account = (await this.#account).observation;
    if (account.providerAccountId !== providerAccountId) {
      throw failure(
        'AUTHORIZATION',
        'The requested Alpaca paper account is unavailable.',
        false,
      );
    }
    const transactions: BrokerTransactionObservation[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 100; page += 1) {
      const parameters = new URLSearchParams({
        direction: 'asc',
        page_size: '100',
        ...(pageToken === undefined ? {} : { page_token: pageToken }),
      });
      const response = await this.#request(
        `account/activities?${parameters.toString()}`,
        this.#credentials,
      );
      requireSuccessfulResponse(response);
      const activities = requireRecordArray(
        parseJson(response.body),
        'account activities',
      );
      for (const activity of activities) {
        const transaction = parseActivity(
          activity,
          providerAccountId,
          account.retrievedAt,
        );
        if (transaction !== null) transactions.push(transaction);
      }
      if (activities.length < 100) break;
      pageToken = requiredText(activities.at(-1)?.id, 'activity identifier');
      if (page === 99) {
        throw invalidData(
          'Alpaca paper activity pagination exceeded the limit.',
        );
      }
    }
    const identities = transactions.map(
      ({ providerTransactionId }) => providerTransactionId,
    );
    if (new Set(identities).size !== identities.length) {
      throw invalidData('Alpaca paper returned duplicate activities.');
    }
    return transactions;
  }

  async #loadAccount(): Promise<{
    readonly observation: BrokerAccountObservation;
    readonly cash: unknown;
  }> {
    const response = await this.#request('account', this.#credentials);
    requireSuccessfulResponse(response);
    const account = requireRecord(parseJson(response.body), 'account');
    const providerAccountId = requiredText(account.id, 'account identifier');
    if (requiredText(account.status, 'account status') !== 'ACTIVE') {
      throw failure(
        'AUTHORIZATION',
        'The Alpaca paper account is not active.',
        false,
      );
    }
    return {
      observation: {
        providerAccountId,
        displayName: 'Alpaca account',
        baseCurrency: brokerReported(requiredCurrency(account.currency)),
        providerObservedAt: null,
        retrievedAt: this.#now().toISOString(),
      },
      cash: account.cash,
    };
  }
}

function parseActivity(
  activity: Record<string, unknown>,
  providerAccountId: string,
  retrievedAt: string,
): BrokerTransactionObservation | null {
  const providerType = requiredText(activity.activity_type, 'activity type');
  const providerTransactionId = requiredText(
    activity.id,
    'activity identifier',
  );
  if (providerType === 'FILL' || providerType === 'CFEE') {
    // Fills are internal and crypto fees can be asset-denominated without a
    // canonical monetary amount. Both remain reflected in snapshot value.
    return null;
  }
  const internalStockActivities = new Set([
    'ACATS',
    'JNLS',
    'MA',
    'NC',
    'OPASN',
    'OPCA',
    'OPCSH',
    'OPEXC',
    'OPEXP',
    'OPTRD',
    'REORG',
    'SPIN',
    'SPLIT',
  ]);
  if (internalStockActivities.has(providerType)) return null;

  const amount = requiredDecimal(activity.net_amount, 'activity net amount');
  const type = alpacaActivityType(providerType, amount);
  return {
    providerAccountId,
    providerTransactionId: `activity:${providerTransactionId}`,
    type,
    effectiveAt: alpacaActivityTimestamp(activity),
    currency: requiredCurrency(activity.currency),
    amount,
    providerObservedAt:
      typeof activity.created_at === 'string'
        ? requireTimestamp(activity.created_at, 'activity creation time')
        : null,
    retrievedAt,
  };
}

function alpacaActivityType(
  providerType: string,
  amount: ExactDecimal,
): BrokerTransactionObservation['type'] {
  if (providerType === 'CSD') return requireSignedFlow(amount, 'deposit');
  if (providerType === 'CSW') return requireSignedFlow(amount, 'withdrawal');
  if (providerType === 'ACATC' || providerType === 'JNLC') {
    if (amount.isZero()) {
      throw invalidData('Alpaca paper cash transfer has a zero amount.');
    }
    return amount.toString().startsWith('-') ? 'withdrawal' : 'deposit';
  }
  if (providerType.startsWith('DIV')) return 'dividend';
  if (providerType === 'INT' || providerType.startsWith('INT')) {
    return 'interest';
  }
  if (
    providerType === 'FEE' ||
    providerType === 'PTC' ||
    providerType === 'PTR'
  ) {
    return 'fee';
  }
  throw invalidData('Alpaca paper returned an unsupported activity type.');
}

function requireSignedFlow(
  amount: ExactDecimal,
  expected: 'deposit' | 'withdrawal',
): 'deposit' | 'withdrawal' {
  if (amount.isZero()) {
    throw invalidData(`Alpaca paper ${expected} has a zero amount.`);
  }
  const actual = amount.toString().startsWith('-') ? 'withdrawal' : 'deposit';
  if (actual !== expected) {
    throw invalidData(`Alpaca paper ${expected} has an invalid sign.`);
  }
  return actual;
}

function alpacaActivityTimestamp(activity: Record<string, unknown>): string {
  if (typeof activity.transaction_time === 'string') {
    return requireTimestamp(activity.transaction_time, 'transaction time');
  }
  if (typeof activity.created_at === 'string') {
    return requireTimestamp(activity.created_at, 'activity creation time');
  }
  const date = requiredText(activity.date, 'activity date');
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) {
    throw invalidData('Alpaca paper returned an invalid activity date.');
  }
  const timestamp = `${date}T12:00:00.000Z`;
  if (new Date(timestamp).toISOString() !== timestamp) {
    throw invalidData('Alpaca paper returned an invalid activity date.');
  }
  return timestamp;
}

function requireTimestamp(value: string, name: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw invalidData(`Alpaca paper returned an invalid ${name}.`);
  }
  return parsed.toISOString();
}

function parsePosition(
  position: Record<string, unknown>,
  asset: Record<string, unknown>,
  providerAccountId: string,
  currency: CurrencyCode,
  retrievedAt: string,
): BrokerPositionObservation {
  const assetId = requiredText(position.asset_id, 'asset identifier');
  const positionSymbol = requiredText(position.symbol, 'position symbol');
  const assetSymbol = requiredText(asset.symbol, 'asset symbol');
  if (
    requiredText(position.asset_class, 'asset class') !== 'crypto' ||
    requiredText(asset.class, 'asset class') !== 'crypto'
  ) {
    throw invalidData('Alpaca paper returned an unsupported asset class.');
  }
  const positionExchange = requiredText(position.exchange, 'exchange');
  if (requiredText(asset.exchange, 'exchange') !== positionExchange) {
    throw invalidData('Alpaca paper returned a mismatched asset exchange.');
  }
  if (assetSymbol.replaceAll('/', '') !== positionSymbol) {
    throw invalidData('Alpaca paper returned mismatched asset metadata.');
  }
  if (requiredText(position.side, 'position side') !== 'long') {
    throw invalidData('Alpaca paper returned an unsupported position side.');
  }

  return {
    providerAccountId,
    providerInstrumentId: assetId,
    symbol: assetSymbol,
    localSymbol: positionSymbol,
    securityType: 'crypto',
    listingExchange: positionExchange,
    currency,
    quantity: requiredDecimal(position.qty, 'quantity'),
    averageCost: brokerReported(
      requiredDecimal(position.avg_entry_price, 'average entry price'),
    ),
    currentPrice: brokerReported(
      requiredDecimal(position.current_price, 'current price'),
    ),
    marketValue: brokerReported(
      requiredDecimal(position.market_value, 'market value'),
    ),
    unrealizedPnl: brokerReported(
      requiredDecimal(position.unrealized_pl, 'unrealized profit and loss'),
    ),
    realizedPnl: unavailable('not-reported'),
    providerObservedAt: null,
    retrievedAt,
  };
}

function validateCredentials(
  credentials: AlpacaPaperCredentials,
): AlpacaPaperCredentials {
  if (
    credentials.keyId.length === 0 ||
    credentials.secretKey.length === 0 ||
    /\s/u.test(credentials.keyId) ||
    /\s/u.test(credentials.secretKey)
  ) {
    throw new TypeError('Alpaca paper credentials are invalid.');
  }
  return credentials;
}

function requiredText(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw invalidData(`Alpaca paper returned an invalid ${name}.`);
  }
  return value;
}

function requiredCurrency(value: unknown): CurrencyCode {
  try {
    return CurrencyCode.from(requiredText(value, 'account currency'));
  } catch (error) {
    if (error instanceof BrokerIntegrationError) throw error;
    throw invalidData('Alpaca paper returned an invalid account currency.');
  }
}

function requiredDecimal(value: unknown, name: string): ExactDecimal {
  if (typeof value !== 'string') {
    throw invalidData(`Alpaca paper returned an invalid ${name}.`);
  }
  try {
    return ExactDecimal.from(value);
  } catch {
    throw invalidData(`Alpaca paper returned an invalid ${name}.`);
  }
}

function parseJson(source: string): unknown {
  try {
    return JSON.parse(source) as unknown;
  } catch {
    throw invalidData('Alpaca paper returned malformed JSON.');
  }
}

function requireRecord(
  value: unknown,
  resource: string,
): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalidData(`Alpaca paper returned an invalid ${resource} response.`);
  }
  return value as Record<string, unknown>;
}

function requireRecordArray(
  value: unknown,
  resource: string,
): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    throw invalidData(`Alpaca paper returned an invalid ${resource} response.`);
  }
  return value.map((item) => requireRecord(item, resource));
}

function requireSuccessfulResponse(response: AlpacaResponse): void {
  if (response.statusCode === 200) return;
  if (response.statusCode === 401) {
    throw failure(
      'AUTHENTICATION',
      'Alpaca paper authentication failed.',
      false,
    );
  }
  if (response.statusCode === 403) {
    throw failure('AUTHORIZATION', 'Alpaca paper denied the resource.', false);
  }
  if (response.statusCode === 429) {
    throw failure('RATE_LIMIT', 'Alpaca paper rate limit was reached.', true);
  }
  if (response.statusCode >= 500) {
    throw failure(
      'TRANSIENT',
      'Alpaca paper is temporarily unavailable.',
      true,
    );
  }
  throw invalidData('Alpaca paper returned an unsuccessful response.');
}

function createPaperRequest(): AlpacaPaperRequest {
  return async (path, credentials) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      const response = await fetch(new URL(path, paperApiBaseUrl), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'APCA-API-KEY-ID': credentials.keyId,
          'APCA-API-SECRET-KEY': credentials.secretKey,
        },
        signal: controller.signal,
      });
      const contentLength = Number(response.headers.get('content-length'));
      if (
        Number.isFinite(contentLength) &&
        contentLength > maximumResponseBytes
      ) {
        throw invalidData('Alpaca paper response exceeded the size limit.');
      }
      const body = await response.text();
      if (Buffer.byteLength(body, 'utf8') > maximumResponseBytes) {
        throw invalidData('Alpaca paper response exceeded the size limit.');
      }
      return { statusCode: response.status, body };
    } catch (cause) {
      if (cause instanceof BrokerIntegrationError) throw cause;
      throw failure(
        'BROKER_UNAVAILABLE',
        'Alpaca paper is unavailable.',
        true,
        cause,
      );
    } finally {
      clearTimeout(timeout);
    }
  };
}

function invalidData(message: string): BrokerIntegrationError {
  return failure('INVALID_BROKER_DATA', message, false);
}

function failure(
  code: ConstructorParameters<typeof BrokerIntegrationError>[0],
  message: string,
  retryable: boolean,
  cause?: unknown,
): BrokerIntegrationError {
  return new BrokerIntegrationError(code, message, {
    retryable,
    ...(cause === undefined ? {} : { cause }),
  });
}
