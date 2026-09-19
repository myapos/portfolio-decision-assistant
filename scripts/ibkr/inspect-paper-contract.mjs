import { mkdir, writeFile } from 'node:fs/promises';
import https from 'node:https';
import { pathToFileURL } from 'node:url';

const defaultBaseUrl = 'https://localhost:5000/v1/api/';
const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const reportPath = '.local/ibkr/paper-contract-report.json';
const freshnessSampleIntervalMs = 20_000;

export class CpgwHttpError extends Error {
  /** @param {number | undefined} statusCode */
  constructor(statusCode) {
    super(
      `CPGW returned HTTP ${statusCode ?? 'unknown'} for an allowlisted read request.`,
    );
    this.statusCode = statusCode;
  }
}

export function resolveGatewayUrl(value = defaultBaseUrl) {
  const url = new URL(value);

  if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname)) {
    throw new Error('The CPGW base URL must use HTTPS on the local machine.');
  }

  if (!url.pathname.endsWith('/')) {
    url.pathname += '/';
  }

  return url;
}

/**
 * @param {URL} baseUrl
 * @param {string} endpoint
 * @param {Map<string, string>} cookieJar
 * @returns {Promise<{ body: unknown, durationMs: number }>}
 */
function requestJson(baseUrl, endpoint, cookieJar) {
  const url = new URL(endpoint, baseUrl);
  const startedAt = performance.now();
  const cookie = [...cookieJar.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'portfolio-decision-assistant-paper-inspector/1.0',
          ...(cookie.length > 0 ? { Cookie: cookie } : {}),
        },
        rejectUnauthorized: false,
      },
      (response) => {
        /** @type {Buffer[]} */
        const chunks = [];

        for (const setCookie of response.headers['set-cookie'] ?? []) {
          const [pair] = setCookie.split(';', 1);
          const separator = pair.indexOf('=');

          if (separator > 0) {
            cookieJar.set(pair.slice(0, separator), pair.slice(separator + 1));
          }
        }

        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const durationMs = Math.round(performance.now() - startedAt);
          const body = Buffer.concat(chunks).toString('utf8');

          if (response.statusCode !== 200) {
            reject(new CpgwHttpError(response.statusCode));
            return;
          }

          try {
            resolve({ body: JSON.parse(body), durationMs });
          } catch {
            reject(new Error('CPGW returned a non-JSON response.'));
          }
        });
      },
    );

    request.setTimeout(5_000, () => request.destroy());
    request.on('error', () => {
      reject(
        new Error(
          'CPGW is unavailable on the configured local HTTPS endpoint.',
        ),
      );
    });
  });
}

/** @param {unknown} value */
function jsonType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/** @param {Record<string, unknown>[]} records */
export function describeObjects(records) {
  /** @type {Record<string, { present: number, types: Record<string, number> }>} */
  const fields = {};

  for (const record of records) {
    if (
      record === null ||
      Array.isArray(record) ||
      typeof record !== 'object'
    ) {
      throw new Error('Expected every provider record to be a JSON object.');
    }

    for (const [name, value] of Object.entries(record)) {
      const field = (fields[name] ??= { present: 0, types: {} });
      const type = jsonType(value);
      field.present += 1;
      field.types[type] = (field.types[type] ?? 0) + 1;
    }
  }

  return Object.fromEntries(
    Object.entries(fields)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, field]) => [
        name,
        {
          ...field,
          absent: records.length - field.present,
          types: Object.fromEntries(Object.entries(field.types).sort()),
        },
      ]),
  );
}

/**
 * @param {unknown} value
 * @param {string} resource
 * @returns {Record<string, unknown>[]}
 */
function requireArray(value, resource) {
  if (!Array.isArray(value)) {
    throw new Error(`Expected the ${resource} response to be a JSON array.`);
  }

  if (
    value.some(
      (record) =>
        record === null || Array.isArray(record) || typeof record !== 'object',
    )
  ) {
    throw new Error(`Expected every ${resource} record to be a JSON object.`);
  }

  return value;
}

/** @param {Record<string, unknown>[]} accounts */
export function selectAccount(accounts) {
  const configuredIndex = process.env.IBKR_CPGW_ACCOUNT_INDEX ?? '0';
  const index = Number(configuredIndex);

  if (!Number.isSafeInteger(index) || index < 0 || index >= accounts.length) {
    throw new Error(
      `IBKR_CPGW_ACCOUNT_INDEX must select one of the ${accounts.length} returned accounts.`,
    );
  }

  const account = accounts[index];
  const id = account?.id;
  const accountIdField = account?.accountId;

  if (
    typeof id === 'string' &&
    typeof accountIdField === 'string' &&
    id !== accountIdField
  ) {
    throw new Error(
      'The selected account returned conflicting id and accountId values.',
    );
  }

  const accountId = id ?? accountIdField;

  if (typeof accountId !== 'string' || accountId.length === 0) {
    throw new Error(
      'The selected account has no usable provider account identifier.',
    );
  }

  return { account, accountId, index };
}

/** @param {number} milliseconds */
const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * @param {URL} baseUrl
 * @param {string} accountId
 * @param {Map<string, string>} cookieJar
 * @param {typeof requestJson} request
 */
export async function requestPositions(
  baseUrl,
  accountId,
  cookieJar,
  request = requestJson,
) {
  try {
    const result = await request(
      baseUrl,
      `portfolio2/${encodeURIComponent(accountId)}/positions`,
      cookieJar,
    );

    return {
      body: requireArray(result.body, 'positions'),
      durationMs: result.durationMs,
      pageCount: 1,
      source: 'uncached',
      uncachedEndpointStatus: 200,
    };
  } catch (error) {
    if (
      !(error instanceof CpgwHttpError) ||
      (error.statusCode !== 403 && error.statusCode !== 404)
    ) {
      throw error;
    }

    /** @type {Record<string, unknown>[]} */
    const positions = [];
    let durationMs = 0;
    let page = 0;

    while (page < 100) {
      if (page > 0) await wait(150);

      let result;

      try {
        result = await request(
          baseUrl,
          `portfolio/${encodeURIComponent(accountId)}/positions/${page}`,
          cookieJar,
        );
      } catch (legacyError) {
        if (
          legacyError instanceof CpgwHttpError &&
          legacyError.statusCode === 403
        ) {
          throw new CpgwPositionsAccessError({ cause: legacyError });
        }

        throw legacyError;
      }
      const pagePositions = requireArray(result.body, 'positions');
      positions.push(...pagePositions);
      durationMs += result.durationMs;
      page += 1;

      if (pagePositions.length < 100) {
        return {
          body: positions,
          durationMs,
          pageCount: page,
          source: 'legacy-paginated',
          uncachedEndpointStatus: error.statusCode,
        };
      }
    }

    throw new Error('CPGW positions pagination exceeded the safety limit.', {
      cause: error,
    });
  }
}

class CpgwPositionsAccessError extends Error {
  /** @param {ErrorOptions} options */
  constructor(options) {
    super(
      'CPGW did not authorize this positions read. Do not copy browser cookies or IBKR credentials into the application.',
      options,
    );
    this.name = 'CpgwPositionsAccessError';
  }
}

export async function inspectPaperContract() {
  const baseUrl = resolveGatewayUrl(process.env.IBKR_CPGW_BASE_URL);
  const cookieJar = new Map();
  const accountsResult = await requestJson(
    baseUrl,
    'portfolio/accounts',
    cookieJar,
  );
  const accounts = requireArray(accountsResult.body, 'accounts');

  if (accounts.length === 0) {
    throw new Error('CPGW returned no viewable accounts.');
  }

  const { account, accountId, index } = selectAccount(accounts);
  const positionsResult = await requestPositions(baseUrl, accountId, cookieJar);
  const positions = positionsResult.body;

  const report = {
    generatedAt: new Date().toISOString(),
    gateway: {
      origin: baseUrl.origin,
      certificateVerification: 'disabled-for-loopback-cpgw-only',
    },
    accounts: {
      count: accounts.length,
      selectedIndex: index,
      selectedEnvironment:
        typeof account.type === 'string' ? account.type : 'not-reported',
      durationMs: accountsResult.durationMs,
      fields: describeObjects(accounts),
    },
    positions: {
      count: positions.length,
      durationMs: positionsResult.durationMs,
      pageCount: positionsResult.pageCount,
      source: positionsResult.source,
      uncachedEndpointStatus: positionsResult.uncachedEndpointStatus,
      fields: describeObjects(positions),
    },
  };

  await mkdir('.local/ibkr', { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    mode: 0o600,
  });

  console.log('IBKR paper-account contract inspection completed.');
  console.log(
    `Viewable accounts: ${accounts.length}; selected index: ${index}.`,
  );
  console.log(`Positions observed: ${positions.length}.`);
  console.log(`Sanitized structural report: ${reportPath}`);
  console.log(
    'No credentials, account identifiers, or position values were recorded.',
  );
}

/**
 * Probe-only sample of the empirically observed stock-like shape. These
 * JavaScript numbers are compared, never normalized or persisted as exact
 * financial values.
 * @typedef {{ conid: string, timestamp: number, marketPrice: number, marketValue: number, position: number }} PaperPositionSample
 */

/**
 * @param {unknown} value
 * @returns {PaperPositionSample[]}
 */
export function requirePositionSamples(value) {
  const records = requireArray(value, 'uncached positions');

  return records.map((record) => {
    if (
      typeof record.conid !== 'string' ||
      typeof record.timestamp !== 'number' ||
      !Number.isSafeInteger(record.timestamp) ||
      record.timestamp <= 0 ||
      typeof record.marketPrice !== 'number' ||
      !Number.isFinite(record.marketPrice) ||
      typeof record.marketValue !== 'number' ||
      !Number.isFinite(record.marketValue) ||
      typeof record.position !== 'number' ||
      !Number.isFinite(record.position)
    ) {
      throw new Error('CPGW returned an unsupported position sample shape.');
    }

    return {
      conid: record.conid,
      timestamp: record.timestamp,
      marketPrice: record.marketPrice,
      marketValue: record.marketValue,
      position: record.position,
    };
  });
}

/** @param {PaperPositionSample[]} positions */
function timestampAgeSeconds(positions) {
  const ages = positions
    .map((position) => position.timestamp)
    .filter((timestamp) => Number.isSafeInteger(timestamp))
    .map((timestamp) => Math.round(Date.now() / 1000 - timestamp));

  return ages.length === positions.length && ages.length > 0
    ? { youngest: Math.min(...ages), oldest: Math.max(...ages) }
    : null;
}

/**
 * @param {PaperPositionSample[]} before
 * @param {PaperPositionSample[]} after
 * @returns {{ comparable: false } | { comparable: true, timestampAdvanced: number, priceChanged: number, valueChanged: number, quantityChanged: number }}
 */
export function comparePositionSamples(before, after) {
  const previous = new Map(
    before.map((position) => [position.conid, position]),
  );
  const nextIds = new Set(after.map((position) => position.conid));

  if (previous.size !== before.length || nextIds.size !== after.length) {
    return { comparable: false };
  }

  const changes = {
    timestampAdvanced: 0,
    priceChanged: 0,
    valueChanged: 0,
    quantityChanged: 0,
  };

  for (const position of after) {
    const earlier = previous.get(position.conid);
    if (!earlier) return { comparable: false };

    if (position.timestamp > earlier.timestamp) changes.timestampAdvanced += 1;
    if (!Object.is(position.marketPrice, earlier.marketPrice))
      changes.priceChanged += 1;
    if (!Object.is(position.marketValue, earlier.marketValue))
      changes.valueChanged += 1;
    if (!Object.is(position.position, earlier.position))
      changes.quantityChanged += 1;
  }

  return { comparable: true, ...changes };
}

async function inspectPaperFreshness() {
  const baseUrl = resolveGatewayUrl(process.env.IBKR_CPGW_BASE_URL);
  const cookieJar = new Map();
  const accounts = requireArray(
    (await requestJson(baseUrl, 'portfolio/accounts', cookieJar)).body,
    'accounts',
  );
  const { accountId } = selectAccount(accounts);
  const readUncachedPositions = async () => {
    const result = await requestJson(
      baseUrl,
      `portfolio2/${encodeURIComponent(accountId)}/positions`,
      cookieJar,
    );
    return requirePositionSamples(result.body);
  };

  const before = await readUncachedPositions();
  const beforeAge = timestampAgeSeconds(before);
  await wait(freshnessSampleIntervalMs);
  const after = await readUncachedPositions();
  const afterAge = timestampAgeSeconds(after);
  const comparison = comparePositionSamples(before, after);

  console.log(`Uncached position samples: ${before.length}, ${after.length}.`);
  console.log('Sample interval: 20 seconds.');
  if (beforeAge && afterAge) {
    console.log(
      `Request timestamp age (seconds, youngest..oldest): ${beforeAge.youngest}..${beforeAge.oldest}, ${afterAge.youngest}..${afterAge.oldest}.`,
    );
  } else {
    console.log(
      'Request timestamp age: unavailable or not a Unix-second integer.',
    );
  }
  if (comparison.comparable && before.length === after.length) {
    console.log(
      `Matching positions with advanced timestamp: ${comparison.timestampAdvanced}.`,
    );
    console.log(
      `Matching positions with changed price: ${comparison.priceChanged}.`,
    );
    console.log(
      `Matching positions with changed value: ${comparison.valueChanged}.`,
    );
    console.log(
      `Matching positions with changed quantity: ${comparison.quantityChanged}.`,
    );
  } else {
    console.log('Position sets differ; field changes were not compared.');
  }
  console.log('No account identifiers or financial values were recorded.');
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  const inspection = process.argv.includes('--freshness')
    ? inspectPaperFreshness()
    : inspectPaperContract();
  inspection.catch((error) => {
    console.error(
      error instanceof Error ? error.message : 'IBKR inspection failed.',
    );
    process.exitCode = 1;
  });
}
