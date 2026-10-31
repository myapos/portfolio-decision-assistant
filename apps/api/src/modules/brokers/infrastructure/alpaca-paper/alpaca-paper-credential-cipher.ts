import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import type { AlpacaPaperCredentials } from '#modules/brokers/application/ports/alpaca-paper-credential-vault';

const algorithm = 'aes-256-gcm';

export interface EncryptedAlpacaPaperCredentials {
  readonly ciphertext: Uint8Array<ArrayBuffer>;
  readonly nonce: Uint8Array<ArrayBuffer>;
  readonly authenticationTag: Uint8Array<ArrayBuffer>;
  readonly keyVersion: string;
}

export class AlpacaPaperCredentialCipher {
  readonly #key: Buffer;
  readonly #keyVersion: string;

  constructor(options: Readonly<{ keyBase64: string; keyVersion: string }>) {
    this.#key = decodeKey(options.keyBase64);
    if (!/^[A-Za-z0-9._-]{1,64}$/u.test(options.keyVersion)) {
      throw new TypeError('Broker credential key version is invalid.');
    }
    this.#keyVersion = options.keyVersion;
  }

  encrypt(
    userId: string,
    credentials: AlpacaPaperCredentials,
  ): EncryptedAlpacaPaperCredentials {
    const validatedCredentials = requireCredentials(
      credentials,
      'Alpaca paper credentials are invalid.',
    );
    const nonce = randomBytes(12);
    const cipher = createCipheriv(algorithm, this.#key, nonce);
    cipher.setAAD(additionalData(userId));
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(validatedCredentials), 'utf8'),
      cipher.final(),
    ]);
    return {
      ciphertext: Uint8Array.from(ciphertext),
      nonce: Uint8Array.from(nonce),
      authenticationTag: Uint8Array.from(cipher.getAuthTag()),
      keyVersion: this.#keyVersion,
    };
  }

  decrypt(
    userId: string,
    encrypted: EncryptedAlpacaPaperCredentials,
  ): AlpacaPaperCredentials {
    if (encrypted.keyVersion !== this.#keyVersion) {
      throw new Error('Broker credential key version is unavailable.');
    }
    const decipher = createDecipheriv(
      algorithm,
      this.#key,
      Buffer.from(encrypted.nonce),
    );
    decipher.setAAD(additionalData(userId));
    decipher.setAuthTag(Buffer.from(encrypted.authenticationTag));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encrypted.ciphertext)),
      decipher.final(),
    ]).toString('utf8');
    return parseCredentials(plaintext);
  }
}

function additionalData(userId: string): Buffer {
  return Buffer.from(`alpaca-paper:${userId}`, 'utf8');
}

function decodeKey(value: string): Buffer {
  if (!/^[A-Za-z0-9+/]+={0,2}$/u.test(value)) {
    throw new TypeError('Broker credential encryption key must be base64.');
  }
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32) {
    throw new TypeError('Broker credential encryption key must be 32 bytes.');
  }
  return key;
}

function parseCredentials(value: string): AlpacaPaperCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    throw new Error('Stored broker credentials are invalid.');
  }
  return requireCredentials(parsed);
}

function requireCredentials(
  value: unknown,
  message = 'Stored broker credentials are invalid.',
): AlpacaPaperCredentials {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('keyId' in value) ||
    !validSecret(value.keyId) ||
    !('secretKey' in value) ||
    !validSecret(value.secretKey)
  ) {
    throw new TypeError(message);
  }
  return { keyId: value.keyId, secretKey: value.secretKey };
}

function validSecret(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 8 &&
    value.length <= 256 &&
    !/\s/u.test(value)
  );
}
