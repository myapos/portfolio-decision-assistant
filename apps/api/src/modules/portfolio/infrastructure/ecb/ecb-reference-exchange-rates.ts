import { XMLParser } from 'fast-xml-parser';

import type {
  ReferenceExchangeRates,
  ReferenceExchangeRateTable,
} from '#modules/portfolio/application/ports/reference-exchange-rates';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const defaultUrl =
  'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const defaultCacheLifetimeMs = 60 * 60 * 1000;

export interface EcbReferenceExchangeRatesOptions {
  readonly fetch?: typeof globalThis.fetch;
  readonly now?: () => Date;
  readonly url?: string;
  readonly cacheLifetimeMs?: number;
}

export class EcbReferenceExchangeRates implements ReferenceExchangeRates {
  readonly #fetch: typeof globalThis.fetch;
  readonly #now: () => Date;
  readonly #url: string;
  readonly #cacheLifetimeMs: number;
  #cached?: {
    readonly expiresAt: number;
    readonly table: ReferenceExchangeRateTable;
  };

  constructor(options: EcbReferenceExchangeRatesOptions = {}) {
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#now = options.now ?? (() => new Date());
    this.#url = options.url ?? defaultUrl;
    this.#cacheLifetimeMs = options.cacheLifetimeMs ?? defaultCacheLifetimeMs;
  }

  async getLatest(): Promise<ReferenceExchangeRateTable> {
    const now = this.#now();
    if (this.#cached !== undefined && this.#cached.expiresAt > now.getTime()) {
      return this.#cached.table;
    }
    const response = await this.#fetch(this.#url, {
      headers: { Accept: 'application/xml' },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error('ECB reference rates are unavailable');
    const table = parseRates(await response.text(), now.toISOString());
    this.#cached = {
      expiresAt: now.getTime() + this.#cacheLifetimeMs,
      table,
    };
    return table;
  }
}

function parseRates(
  xml: string,
  retrievedAt: string,
): ReferenceExchangeRateTable {
  let document: unknown;
  try {
    document = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      parseAttributeValue: false,
    }).parse(xml);
  } catch {
    throw new Error('ECB returned malformed XML');
  }
  const envelope = requireRecord(document, 'Envelope');
  const outerCube = requireRecord(
    envelope['gesmes:Envelope'],
    'gesmes:Envelope',
  );
  const cube = requireRecord(outerCube.Cube, 'Cube');
  const datedCube = requireRecord(cube.Cube, 'dated Cube');
  if (
    typeof datedCube.time !== 'string' ||
    !isValidCalendarDate(datedCube.time)
  ) {
    throw new Error('ECB returned an invalid observation date');
  }
  const rows = Array.isArray(datedCube.Cube)
    ? datedCube.Cube
    : [datedCube.Cube];
  const rates = new Map<string, ExactDecimal>();
  for (const value of rows) {
    const row = requireRecord(value, 'currency Cube');
    if (typeof row.currency !== 'string' || typeof row.rate !== 'string') {
      throw new Error('ECB returned an invalid exchange rate');
    }
    const currency = CurrencyCode.from(row.currency);
    const rate = ExactDecimal.from(row.rate);
    if (!rate.isPositive()) {
      throw new Error('ECB returned a non-positive exchange rate');
    }
    rates.set(currency.toString(), rate);
  }
  if (rates.size === 0) throw new Error('ECB returned no exchange rates');
  return {
    baseCurrency: CurrencyCode.from('EUR'),
    rates,
    observedOn: datedCube.time,
    retrievedAt,
    source: 'ecb-reference-rates',
  };
}

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function requireRecord(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`ECB returned an invalid ${name}`);
  }
  return value as Record<string, unknown>;
}
