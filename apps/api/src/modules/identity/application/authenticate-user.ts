import type { TokenVerifier } from '#modules/identity/application/ports/token-verifier';
import type { UserIdentityRepository } from '#modules/identity/application/ports/user-identity-repository';
import type { AuthenticatedUser } from '#modules/identity/domain/authenticated-user';

export class AuthenticationError extends Error {
  constructor() {
    super('Authentication required');
    this.name = 'AuthenticationError';
  }
}

export class IdentityProviderUnavailableError extends Error {
  constructor() {
    super('Identity provider unavailable');
    this.name = 'IdentityProviderUnavailableError';
  }
}

export class AuthenticateUser {
  constructor(
    private readonly tokenVerifier: TokenVerifier,
    private readonly userIdentityRepository: UserIdentityRepository,
  ) {}

  async execute(
    authorizationHeader: string | undefined,
  ): Promise<AuthenticatedUser> {
    const identity = await this.tokenVerifier.verify(authorizationHeader);
    return this.userIdentityRepository.resolve(identity);
  }
}
