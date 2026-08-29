export {
  AuthenticateUser,
  AuthenticationError,
  IdentityProviderUnavailableError,
} from '#modules/identity/application/authenticate-user';
export type { TokenVerifier } from '#modules/identity/application/ports/token-verifier';
export type { UserIdentityRepository } from '#modules/identity/application/ports/user-identity-repository';
export type {
  AuthenticatedUser,
  ExternalIdentity,
} from '#modules/identity/domain/authenticated-user';
