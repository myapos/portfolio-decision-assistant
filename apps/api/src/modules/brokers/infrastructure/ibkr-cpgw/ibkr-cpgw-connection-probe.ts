import https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import type { RequestOptions } from 'node:https';

import type {
  BrokerConnectionProbe,
  BrokerConnectionStatus,
} from '#modules/brokers/application/ports/broker-connection-probe';

const defaultBaseUrl = 'https://127.0.0.1:5000/v1/api/';
const allowedHosts = new Set(['127.0.0.1', '[::1]']);
const maximumResponseBytes = 64 * 1024;

interface StatusResponse {
  readonly statusCode: number | undefined;
  readonly body: unknown;
}

export type RequestFactory = (
  url: URL,
  options: RequestOptions,
  onResponse: (response: IncomingMessage) => void,
) => ClientRequest;

export interface IbkrCpgwConnectionProbeOptions {
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly now?: () => Date;
  readonly request?: (url: URL, timeoutMs: number) => Promise<StatusResponse>;
}

export class IbkrCpgwConnectionProbe implements BrokerConnectionProbe {
  readonly #statusUrl: URL;
  readonly #timeoutMs: number;
  readonly #now: () => Date;
  readonly #request: (url: URL, timeoutMs: number) => Promise<StatusResponse>;

  constructor(options: IbkrCpgwConnectionProbeOptions = {}) {
    this.#statusUrl = new URL(
      'iserver/auth/status',
      resolveLocalGatewayUrl(options.baseUrl ?? defaultBaseUrl),
    );
    this.#timeoutMs = options.timeoutMs ?? 5_000;
    this.#now = options.now ?? (() => new Date());
    this.#request = options.request ?? requestStatus;
  }

  async check(): Promise<BrokerConnectionStatus> {
    try {
      const response = await this.#request(this.#statusUrl, this.#timeoutMs);
      const checkedAt = this.#now().toISOString();

      if (response.statusCode === 401) {
        return { state: 'authentication-required', checkedAt };
      }
      if (response.statusCode !== 200 || !isStatusBody(response.body)) {
        return { state: 'unavailable', checkedAt };
      }
      if (response.body.competing) {
        return { state: 'session-conflict', checkedAt };
      }
      if (!response.body.connected) {
        return { state: 'session-disconnected', checkedAt };
      }
      if (!response.body.authenticated) {
        return { state: 'reauthentication-required', checkedAt };
      }
      if (response.body.established === false) {
        return { state: 'unavailable', checkedAt };
      }
      return { state: 'ready', checkedAt };
    } catch {
      return { state: 'unavailable', checkedAt: this.#now().toISOString() };
    }
  }
}

export function resolveLocalGatewayUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname)) {
    throw new Error(
      'IBKR_CPGW_BASE_URL must use HTTPS with a literal loopback address.',
    );
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

export function requestStatus(
  url: URL,
  timeoutMs: number,
  requestFactory: RequestFactory = (requestUrl, options, onResponse) =>
    https.request(requestUrl, options, onResponse),
): Promise<StatusResponse> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      callback();
    };
    const request = requestFactory(
      url,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Content-Length': '2',
          'User-Agent': 'portfolio-decision-assistant/1.0',
        },
        // CPGW's self-signed certificate exception is constrained to loopback.
        rejectUnauthorized: false,
      },
      (response) => {
        const chunks: Buffer[] = [];
        let receivedBytes = 0;
        response.on('data', (chunk: Buffer) => {
          receivedBytes += chunk.length;
          if (receivedBytes > maximumResponseBytes) {
            response.destroy(
              new Error('CPGW status response exceeded the size limit.'),
            );
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          finish(() => {
            try {
              resolve({
                statusCode: response.statusCode,
                body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
              });
            } catch {
              resolve({ statusCode: response.statusCode, body: undefined });
            }
          });
        });
        response.on('error', (error) => finish(() => reject(error)));
      },
    );
    const deadline = setTimeout(
      () => request.destroy(new Error('CPGW status request timed out.')),
      timeoutMs,
    );
    request.on('error', (error) => finish(() => reject(error)));
    request.end('{}');
  });
}

interface StatusBody {
  readonly authenticated: boolean;
  readonly connected: boolean;
  readonly competing?: boolean;
  readonly established?: boolean;
}

function isStatusBody(value: unknown): value is StatusBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'authenticated' in value &&
    typeof value.authenticated === 'boolean' &&
    'connected' in value &&
    typeof value.connected === 'boolean' &&
    (!('competing' in value) || typeof value.competing === 'boolean') &&
    (!('established' in value) || typeof value.established === 'boolean')
  );
}
