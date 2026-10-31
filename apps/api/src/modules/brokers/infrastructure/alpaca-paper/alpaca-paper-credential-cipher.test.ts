import { describe, expect, it } from 'vitest';

import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';

describe('AlpacaPaperCredentialCipher', () => {
  it('round-trips credentials with provider and owner-bound encryption', () => {
    const cipher = new AlpacaPaperCredentialCipher({
      keyBase64: Buffer.alloc(32, 7).toString('base64'),
      keyVersion: 'test-v1',
    });
    const credentials = {
      keyId: 'paper-key-id',
      secretKey: 'paper-secret-key',
    };
    const encrypted = cipher.encrypt('user-1', credentials);

    expect(cipher.decrypt('user-1', encrypted)).toEqual(credentials);
    expect(Buffer.from(encrypted.ciphertext).toString('utf8')).not.toContain(
      credentials.secretKey,
    );
    expect(() => cipher.decrypt('user-2', encrypted)).toThrow();
  });

  it('rejects malformed credentials before storing ciphertext', () => {
    const cipher = new AlpacaPaperCredentialCipher({
      keyBase64: Buffer.alloc(32, 7).toString('base64'),
      keyVersion: 'test-v1',
    });

    expect(() =>
      cipher.encrypt('user-1', { keyId: 'short', secretKey: 'also-short' }),
    ).toThrow('Alpaca paper credentials are invalid.');
  });
});
