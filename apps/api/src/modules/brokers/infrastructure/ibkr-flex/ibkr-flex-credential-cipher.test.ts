import { describe, expect, it } from 'vitest';

import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';

const keyBase64 = Buffer.alloc(32, 7).toString('base64');

describe('IbkrFlexCredentialCipher', () => {
  it('round-trips credentials with fresh authenticated encryption', () => {
    const cipher = new IbkrFlexCredentialCipher({
      keyBase64,
      keyVersion: 'v1',
    });
    const credentials = { token: '123456', queryId: '7890' };
    const first = cipher.encrypt('user-1', credentials);
    const second = cipher.encrypt('user-1', credentials);

    expect(cipher.decrypt('user-1', first)).toEqual(credentials);
    expect(
      Buffer.from(first.ciphertext).equals(Buffer.from(second.ciphertext)),
    ).toBe(false);
    expect(Buffer.from(first.nonce).equals(Buffer.from(second.nonce))).toBe(
      false,
    );
    expect(Buffer.from(first.ciphertext).toString('utf8')).not.toContain(
      credentials.token,
    );
  });

  it('rejects ciphertext moved to another owner', () => {
    const cipher = new IbkrFlexCredentialCipher({
      keyBase64,
      keyVersion: 'v1',
    });
    const encrypted = cipher.encrypt('user-1', {
      token: '123456',
      queryId: '7890',
    });

    expect(() => cipher.decrypt('user-2', encrypted)).toThrow();
  });

  it('rejects tampering and unavailable key versions', () => {
    const cipher = new IbkrFlexCredentialCipher({
      keyBase64,
      keyVersion: 'v1',
    });
    const encrypted = cipher.encrypt('user-1', {
      token: '123456',
      queryId: '7890',
    });
    const tampered = {
      ...encrypted,
      ciphertext: Uint8Array.from(encrypted.ciphertext),
    };
    tampered.ciphertext[0] = (tampered.ciphertext[0] ?? 0) ^ 1;

    expect(() => cipher.decrypt('user-1', tampered)).toThrow();
    expect(() =>
      cipher.decrypt('user-1', { ...encrypted, keyVersion: 'v2' }),
    ).toThrow('key version');
  });
});
