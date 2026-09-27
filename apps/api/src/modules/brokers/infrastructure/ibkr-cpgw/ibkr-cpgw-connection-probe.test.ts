import { EventEmitter } from 'node:events';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { PassThrough } from 'node:stream';

import { describe, expect, it, vi } from 'vitest';

import {
  IbkrCpgwConnectionProbe,
  type RequestFactory,
  requestStatus,
  resolveLocalGatewayUrl,
} from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-connection-probe';

const checkedAt = '2026-09-27T10:00:00.000Z';

describe('IbkrCpgwConnectionProbe', () => {
  it('should allow only literal loopback HTTPS gateway URLs', () => {
    expect(resolveLocalGatewayUrl('https://127.0.0.1:5000/v1/api').href).toBe(
      'https://127.0.0.1:5000/v1/api/',
    );
    expect(resolveLocalGatewayUrl('https://[::1]:5000/v1/api').href).toBe(
      'https://[::1]:5000/v1/api/',
    );
    expect(() =>
      resolveLocalGatewayUrl('https://localhost:5000/v1/api'),
    ).toThrow();
    expect(() =>
      resolveLocalGatewayUrl('http://127.0.0.1:5000/v1/api'),
    ).toThrow();
    expect(() =>
      resolveLocalGatewayUrl('https://example.com/v1/api'),
    ).toThrow();
  });

  it('should report a ready authenticated brokerage session', async () => {
    await expect(createProbe(200, statusBody()).check()).resolves.toEqual({
      state: 'ready',
      checkedAt,
    });
  });

  it('should accept a valid status when optional provider fields are absent', async () => {
    await expect(
      createProbe(200, { authenticated: true, connected: true }).check(),
    ).resolves.toEqual({ state: 'ready', checkedAt });
  });

  it('should request reauthentication when the connected session expires', async () => {
    await expect(
      createProbe(200, statusBody({ authenticated: false })).check(),
    ).resolves.toEqual({ state: 'reauthentication-required', checkedAt });
  });

  it('should distinguish a disconnected brokerage session', async () => {
    await expect(
      createProbe(200, statusBody({ connected: false })).check(),
    ).resolves.toEqual({ state: 'session-disconnected', checkedAt });
  });

  it('should prioritize a disconnected session over its unauthenticated flag', async () => {
    await expect(
      createProbe(
        200,
        statusBody({ authenticated: false, connected: false }),
      ).check(),
    ).resolves.toEqual({ state: 'session-disconnected', checkedAt });
  });

  it('should distinguish a competing brokerage session', async () => {
    await expect(
      createProbe(200, statusBody({ competing: true })).check(),
    ).resolves.toEqual({ state: 'session-conflict', checkedAt });
  });

  it('should not report ready before the brokerage session is established', async () => {
    await expect(
      createProbe(200, statusBody({ established: false })).check(),
    ).resolves.toEqual({ state: 'unavailable', checkedAt });
  });

  it('should reject status objects without authentication evidence', async () => {
    await expect(
      createProbe(200, { competing: false }).check(),
    ).resolves.toEqual({ state: 'unavailable', checkedAt });
  });

  it('should not misclassify a forbidden request as a login requirement', async () => {
    await expect(createProbe(403, {}).check()).resolves.toEqual({
      state: 'unavailable',
      checkedAt,
    });
  });

  it('should report an unavailable gateway without leaking its failure', async () => {
    const probe = new IbkrCpgwConnectionProbe({
      now: () => new Date(checkedAt),
      request: () => Promise.reject(new Error('sensitive upstream failure')),
    });
    await expect(probe.check()).resolves.toEqual({
      state: 'unavailable',
      checkedAt,
    });
  });

  it('should reject an oversized provider response', async () => {
    await expect(
      requestStatus(
        new URL('https://127.0.0.1:5000/v1/api/iserver/auth/status'),
        1_000,
        respondingRequestFactory(Buffer.alloc(64 * 1024 + 1)),
      ),
    ).rejects.toThrow('size limit');
  });

  it('should terminate a provider request at the total deadline', async () => {
    await expect(
      requestStatus(
        new URL('https://127.0.0.1:5000/v1/api/iserver/auth/status'),
        1,
        hangingRequestFactory(),
      ),
    ).rejects.toThrow('timed out');
  });
});

function createProbe(statusCode: number, body: unknown) {
  return new IbkrCpgwConnectionProbe({
    now: () => new Date(checkedAt),
    request: () => Promise.resolve({ statusCode, body }),
  });
}

function statusBody(overrides: Partial<Record<string, boolean>> = {}) {
  return {
    authenticated: true,
    connected: true,
    competing: false,
    ...overrides,
  };
}

function respondingRequestFactory(body: Buffer): RequestFactory {
  return (_url, _options, onResponse) => {
    const request = createRequest();
    const stream = new PassThrough();
    const response = stream as unknown as IncomingMessage;
    response.statusCode = 200;
    queueMicrotask(() => {
      onResponse(response);
      stream.end(body);
    });
    return request;
  };
}

function hangingRequestFactory(): RequestFactory {
  return () => createRequest();
}

function createRequest(): ClientRequest {
  const request = new EventEmitter() as ClientRequest;
  request.end = vi.fn() as ClientRequest['end'];
  request.destroy = ((error?: Error) => {
    queueMicrotask(() => request.emit('error', error));
    return request;
  }) as ClientRequest['destroy'];
  return request;
}
