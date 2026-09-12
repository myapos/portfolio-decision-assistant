import { mkdir, writeFile } from 'node:fs/promises';
import https from 'node:https';
import { pathToFileURL } from 'node:url';

const defaultBaseUrl = 'https://localhost:5000/v1/api/';
const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const reportPath = '.local/ibkr/paper-contract-report.json';

class CpgwHttpError extends Error {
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
          ...(cookie.length > 0 ? { Cookie: cookie } : {}),
        },
        rejectUnauthorized: false,
      },
      (response) => {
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

function jsonType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

export function describeObjects(records) {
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

function requireArray(value, resource) {
  if (!Array.isArray(value)) {
    throw new Error(`Expected the ${resource} response to be a JSON array.`);
  }

  return value;
}

function selectAccount(accounts) {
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

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function requestPositions(baseUrl, accountId, cookieJar) {
  try {
    const result = await requestJson(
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
      ![403, 404].includes(error.statusCode)
    ) {
      throw error;
    }

    const positions = [];
    let durationMs = 0;
    let page = 0;

    while (page < 100) {
      if (page > 0) await wait(150);

      let result;

      try {
        result = await requestJson(
          baseUrl,
          `portfolio/${encodeURIComponent(accountId)}/positions/${page}`,
          cookieJar,
        );
      } catch (legacyError) {
        if (
          legacyError instanceof CpgwHttpError &&
          legacyError.statusCode === 403
        ) {
          throw new BrokerSessionIsolationError({ cause: legacyError });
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

class BrokerSessionIsolationError extends Error {
  constructor(options) {
    super(
      'The browser-authenticated CPGW session did not authorize this independent backend process. Do not copy browser cookies or IBKR credentials into the application.',
      options,
    );
    this.name = 'BrokerSessionIsolationError';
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

const isEntryPoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  inspectPaperContract().catch((error) => {
    console.error(
      error instanceof Error ? error.message : 'IBKR inspection failed.',
    );
    process.exitCode = 1;
  });
}
