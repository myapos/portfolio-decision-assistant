import https from 'node:https';
import type { IncomingHttpHeaders } from 'node:http';

import type { BrokerAdapter } from '#modules/brokers/application/ports/broker-adapter';
import type {
  BrokerCashBalanceObservation,
  CashBalanceCapability,
} from '#modules/brokers/application/ports/cash-balance-capability';
import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import type {
  BrokerAccountObservation,
  BrokerPositionObservation,
  SecurityType,
} from '#modules/brokers/domain/broker-observation';
import {
  brokerReported,
  unavailable,
} from '#modules/brokers/domain/observed-value';
import { resolveLocalGatewayUrl } from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-connection-probe';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const defaultBaseUrl = 'https://127.0.0.1:5000/v1/api/';
const maximumResponseBytes = 1024 * 1024;

interface GatewayResponse {
  readonly statusCode: number | undefined;
  readonly body: string;
  readonly headers?: IncomingHttpHeaders;
}

export type GatewayRequest = (url: URL) => Promise<GatewayResponse>;

export interface IbkrCpgwAdapterOptions {
  readonly baseUrl?: string;
  readonly now?: () => Date;
  readonly request?: GatewayRequest;
}

/** Read-only adapter for the empirically validated CPGW stock-position slice. */
export class IbkrCpgwAdapter implements BrokerAdapter, CashBalanceCapability {
  readonly #baseUrl: URL;
  readonly #now: () => Date;
  readonly #request: GatewayRequest;
  readonly #accounts: Promise<readonly BrokerAccountObservation[]>;

  constructor(options: IbkrCpgwAdapterOptions = {}) {
    this.#baseUrl = resolveLocalGatewayUrl(options.baseUrl ?? defaultBaseUrl);
    this.#now = options.now ?? (() => new Date());
    this.#request = options.request ?? createGatewayRequest();
    // Account discovery is the provider-required bootstrap for portfolio reads.
    this.#accounts = this.#loadAccounts();
  }

  getAccounts(): Promise<readonly BrokerAccountObservation[]> {
    return this.#accounts;
  }

  async getPositions(
    providerAccountId: string,
  ): Promise<readonly BrokerPositionObservation[]> {
    const accounts = await this.#accounts;
    if (
      !accounts.some(
        (account) => account.providerAccountId === providerAccountId,
      )
    ) {
      throw failure(
        'AUTHORIZATION',
        'The requested IBKR account is not available to this Gateway session.',
        false,
      );
    }

    const response = await this.#request(
      new URL(
        `portfolio2/${encodeURIComponent(providerAccountId)}/positions`,
        this.#baseUrl,
      ),
    );
    requireSuccessfulResponse(response);
    const retrievedAt = this.#now().toISOString();
    const records = requireRecordArray(
      parseLosslessJson(response.body),
      'positions',
    );
    const positions = records.map((record) =>
      parsePosition(record, providerAccountId, retrievedAt),
    );
    const identifiers = positions.map(
      ({ providerInstrumentId }) => providerInstrumentId,
    );
    if (new Set(identifiers).size !== identifiers.length) {
      throw invalidData('IBKR CPGW returned duplicate position identifiers.');
    }
    return positions;
  }

  async getCashBalances(
    providerAccountId: string,
  ): Promise<readonly BrokerCashBalanceObservation[]> {
    const accounts = await this.#accounts;
    if (
      !accounts.some(
        (account) => account.providerAccountId === providerAccountId,
      )
    ) {
      throw failure(
        'AUTHORIZATION',
        'The requested IBKR account is not available to this Gateway session.',
        false,
      );
    }
    const response = await this.#request(
      new URL(
        `portfolio/${encodeURIComponent(providerAccountId)}/ledger`,
        this.#baseUrl,
      ),
    );
    requireSuccessfulResponse(response);
    const retrievedAt = this.#now().toISOString();
    const ledger = requireRecord(parseLosslessJson(response.body), 'ledger');
    const currencyEntries = Object.entries(ledger).filter(
      ([currency]) => currency !== 'BASE',
    );
    if (currencyEntries.length === 0) {
      throw invalidData('IBKR CPGW returned no currency cash balances.');
    }
    return currencyEntries.map(([currency, value]) => {
      const record = requireRecord(value, 'ledger currency');
      const returnedAccountId = optionalText(record.acctcode);
      if (
        returnedAccountId !== undefined &&
        returnedAccountId !== providerAccountId
      ) {
        throw invalidData(
          'IBKR CPGW returned a cash balance for a different account.',
        );
      }
      if (requiredText(record.currency, 'ledger currency') !== currency) {
        throw invalidData('IBKR CPGW returned mismatched ledger currency.');
      }
      return {
        providerAccountId,
        currency: requiredCurrency(currency),
        cash: requiredDecimal(record.cashbalance, 'cash balance'),
        settledCash:
          record.settledcash === undefined || record.settledcash === null
            ? null
            : requiredDecimal(record.settledcash, 'settled cash'),
        providerObservedAt: requiredEpochSeconds(record.timestamp),
        retrievedAt,
      };
    });
  }

  async #loadAccounts(): Promise<readonly BrokerAccountObservation[]> {
    const response = await this.#request(
      new URL('portfolio/accounts', this.#baseUrl),
    );
    requireSuccessfulResponse(response);
    const retrievedAt = this.#now().toISOString();
    return requireRecordArray(parseLosslessJson(response.body), 'accounts').map(
      (account) => parseAccount(account, retrievedAt),
    );
  }
}

function parseAccount(
  account: Record<string, unknown>,
  retrievedAt: string,
): BrokerAccountObservation {
  const id = optionalText(account.id);
  const accountId = optionalText(account.accountId);
  if (id !== undefined && accountId !== undefined && id !== accountId) {
    throw invalidData('IBKR CPGW returned conflicting account identifiers.');
  }
  const providerAccountId = id ?? accountId;
  if (providerAccountId === undefined) {
    throw invalidData('IBKR CPGW returned an account without an identifier.');
  }

  const displayName =
    optionalText(account.displayName) ?? optionalText(account.desc);
  const alias = optionalText(account.accountAlias);
  return {
    providerAccountId,
    ...(displayName === undefined ? {} : { displayName }),
    ...(alias === undefined ? {} : { alias }),
    baseCurrency:
      account.currency === undefined || account.currency === null
        ? unavailable('not-reported')
        : brokerReported(requiredCurrency(account.currency)),
    providerObservedAt: null,
    retrievedAt,
  };
}

function parsePosition(
  position: Record<string, unknown>,
  providerAccountId: string,
  retrievedAt: string,
): BrokerPositionObservation {
  const returnedAccountId = optionalText(position.acctId);
  if (
    returnedAccountId !== undefined &&
    returnedAccountId !== providerAccountId
  ) {
    throw invalidData('IBKR CPGW returned a position for a different account.');
  }
  const securityType = mapSecurityType(position.assetClass, position.secType);
  if (securityType !== 'stock') {
    throw invalidData('IBKR CPGW returned an unsupported position category.');
  }

  const symbol =
    optionalText(position.ticker) ?? optionalText(position.description);
  const localSymbol = optionalText(position.contractDesc);
  const listingExchange = optionalText(position.listingExchange);
  return {
    providerAccountId,
    providerInstrumentId: requiredDigits(position.conid, 'conid'),
    ...(symbol === undefined ? {} : { symbol }),
    ...(localSymbol === undefined ? {} : { localSymbol }),
    securityType,
    ...(listingExchange === undefined ? {} : { listingExchange }),
    currency: requiredCurrency(position.currency),
    quantity: requiredDecimal(position.position, 'position'),
    averageCost: optionalDecimal(position.avgCost),
    currentPrice: optionalDecimal(position.marketPrice),
    marketValue: optionalDecimal(position.marketValue),
    unrealizedPnl: optionalDecimal(position.unrealizedPnl),
    realizedPnl: optionalDecimal(position.realizedPnl),
    // This is the provider's portfolio-request timestamp, not quote age.
    providerObservedAt: requiredEpochSeconds(position.timestamp),
    retrievedAt,
  };
}

function mapSecurityType(assetClass: unknown, secType: unknown): SecurityType {
  const supplied = [assetClass, secType].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  if (supplied.length === 0 || supplied.some((value) => value !== 'STK')) {
    return 'unknown';
  }
  return 'stock';
}

function requiredDigits(value: unknown, name: string): string {
  if (typeof value !== 'string' || !/^\d+$/u.test(value)) {
    throw invalidData(`IBKR CPGW position has an invalid ${name}.`);
  }
  return value;
}

function requiredText(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw invalidData(`IBKR CPGW returned an invalid ${name}.`);
  }
  return value;
}

function requiredDecimal(value: unknown, name: string): ExactDecimal {
  if (typeof value !== 'string') {
    throw invalidData(`IBKR CPGW returned an invalid ${name}.`);
  }
  try {
    return ExactDecimal.from(value);
  } catch {
    throw invalidData(`IBKR CPGW returned an invalid ${name}.`);
  }
}

function optionalDecimal(value: unknown) {
  return value === undefined || value === null
    ? unavailable('not-reported')
    : brokerReported(requiredDecimal(value, 'financial value'));
}

function requiredCurrency(value: unknown): CurrencyCode {
  if (typeof value !== 'string') {
    throw invalidData('IBKR CPGW returned an invalid currency.');
  }
  try {
    return CurrencyCode.from(value);
  } catch {
    throw invalidData('IBKR CPGW returned an invalid currency.');
  }
}

function requiredEpochSeconds(value: unknown): string {
  if (typeof value !== 'string' || !/^\d+$/u.test(value)) {
    throw invalidData('IBKR CPGW returned an invalid timestamp.');
  }
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    throw invalidData('IBKR CPGW returned an invalid timestamp.');
  }
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.valueOf())) {
    throw invalidData('IBKR CPGW returned an invalid timestamp.');
  }
  return date.toISOString();
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function requireRecordArray(
  value: unknown,
  resource: string,
): Record<string, unknown>[] {
  if (
    !Array.isArray(value) ||
    value.some(
      (item) =>
        typeof item !== 'object' || item === null || Array.isArray(item),
    )
  ) {
    throw invalidData(`IBKR CPGW returned an invalid ${resource} response.`);
  }
  return value as Record<string, unknown>[];
}

function requireRecord(
  value: unknown,
  resource: string,
): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalidData(`IBKR CPGW returned an invalid ${resource} response.`);
  }
  return value as Record<string, unknown>;
}

function requireSuccessfulResponse(response: GatewayResponse): void {
  if (response.statusCode === 200) return;
  if (response.statusCode === 401) {
    throw failure(
      'AUTHENTICATION',
      'IBKR CPGW authentication is required.',
      false,
    );
  }
  if (response.statusCode === 403) {
    throw failure(
      'AUTHORIZATION',
      'IBKR CPGW denied the requested resource.',
      false,
    );
  }
  if (response.statusCode === 429) {
    throw failure('RATE_LIMIT', 'IBKR CPGW rate limit was reached.', true);
  }
  throw failure(
    'BROKER_UNAVAILABLE',
    'IBKR CPGW returned an unsuccessful response.',
    true,
  );
}

/** Parse JSON while retaining every numeric token as its original string. */
export function parseLosslessJson(source: string): unknown {
  let output = '';
  let inString = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === undefined) continue;
    if (inString) {
      output += character;
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') {
      inString = true;
      output += character;
      continue;
    }
    if (character === '-' || /\d/u.test(character)) {
      const match = source
        .slice(index)
        .match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u);
      if (match === null)
        throw invalidData('IBKR CPGW returned malformed JSON.');
      output += JSON.stringify(match[0]);
      index += match[0].length - 1;
      continue;
    }
    output += character;
  }
  try {
    return JSON.parse(output) as unknown;
  } catch {
    throw invalidData('IBKR CPGW returned malformed JSON.');
  }
}

function createGatewayRequest(): GatewayRequest {
  const cookies = new Map<string, string>();
  return (url) =>
    new Promise((resolve, reject) => {
      const cookie = [...cookies]
        .map(([name, value]) => `${name}=${value}`)
        .join('; ');
      const request = https.get(
        url,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'portfolio-decision-assistant/1.0',
            ...(cookie === '' ? {} : { Cookie: cookie }),
          },
          rejectUnauthorized: false,
        },
        (response) => {
          for (const value of response.headers['set-cookie'] ?? []) {
            const pair = value.split(';', 1)[0];
            const separator = pair?.indexOf('=') ?? -1;
            if (pair !== undefined && separator > 0) {
              cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
            }
          }
          const chunks: Buffer[] = [];
          let bytes = 0;
          response.on('data', (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > maximumResponseBytes) {
              response.destroy(
                new Error('CPGW response exceeded the size limit.'),
              );
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () =>
            resolve({
              statusCode: response.statusCode,
              body: Buffer.concat(chunks).toString('utf8'),
              headers: response.headers,
            }),
          );
          response.on('error', reject);
        },
      );
      request.setTimeout(5_000, () =>
        request.destroy(new Error('CPGW request timed out.')),
      );
      request.on('error', (cause) =>
        reject(
          failure(
            'BROKER_UNAVAILABLE',
            'IBKR CPGW is unavailable.',
            true,
            cause,
          ),
        ),
      );
    });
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
