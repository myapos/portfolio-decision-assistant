import { createRemoteJWKSet, errors, jwtVerify } from 'jose';

import {
  AuthenticationError,
  IdentityProviderUnavailableError,
} from '#modules/identity/application/authenticate-user';
import type { TokenVerifier } from '#modules/identity/application/ports/token-verifier';

export interface Auth0TokenVerifierOptions {
  readonly domain: string;
  readonly audience: string;
}

export class Auth0TokenVerifier implements TokenVerifier {
  readonly #audience: string;
  readonly #issuer: string;
  readonly #keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(options: Auth0TokenVerifierOptions) {
    const domain = options.domain
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '');
    if (!domain || !options.audience.trim()) {
      throw new Error('AUTH0_DOMAIN and AUTH0_AUDIENCE are required');
    }

    this.#issuer = `https://${domain}/`;
    this.#audience = options.audience;
    this.#keys = createRemoteJWKSet(
      new URL(`${this.#issuer}.well-known/jwks.json`),
    );
  }

  async verify(authorizationHeader: string | undefined) {
    const match = authorizationHeader?.match(/^Bearer ([^\s]+)$/i);
    if (!match?.[1]) throw new AuthenticationError();

    try {
      const { payload } = await jwtVerify(match[1], this.#keys, {
        algorithms: ['RS256'],
        audience: this.#audience,
        issuer: this.#issuer,
      });
      if (!payload.sub) throw new AuthenticationError();

      return { provider: 'auth0', providerSubject: payload.sub };
    } catch (error) {
      if (error instanceof errors.JWKSTimeout || error instanceof TypeError) {
        throw new IdentityProviderUnavailableError();
      }
      throw new AuthenticationError();
    }
  }
}
