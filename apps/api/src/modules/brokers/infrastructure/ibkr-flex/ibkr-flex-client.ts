import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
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
}

export interface IbkrFlexEmptyPositionsReport {
  readonly providerAccountIds: readonly string[];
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

  async getEmptyPositionsReport(): Promise<IbkrFlexEmptyPositionsReport> {
    const report = await this.#retrieveReport();
    return parseEmptyPositionsReport(report.body);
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

function parseEmptyPositionsReport(xml: string): IbkrFlexEmptyPositionsReport {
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
    if (
      typeof openPositions === 'object' &&
      openPositions !== null &&
      'OpenPosition' in openPositions
    ) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'IBKR Flex non-empty position normalization is not yet validated.',
        { retryable: false },
      );
    }

    return providerAccountId;
  });

  if (new Set(providerAccountIds).size !== providerAccountIds.length) {
    throw invalidProviderData(
      'IBKR Flex returned duplicate account statements.',
    );
  }

  return { providerAccountIds, retrievedAt: new Date().toISOString() };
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

  return {
    contentType: contentType ?? 'not-reported',
    elementNames,
    hasOpenPositionsSection: elementNames.includes('OpenPositions'),
    openPositionCount: [...xml.matchAll(/<OpenPosition(?:\s|>|\/)/gu)].length,
  };
}
