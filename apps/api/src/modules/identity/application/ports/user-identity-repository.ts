import type {
  AuthenticatedUser,
  ExternalIdentity,
} from '#modules/identity/domain/authenticated-user';

export interface UserIdentityRepository {
  resolve(identity: ExternalIdentity): Promise<AuthenticatedUser>;
}
