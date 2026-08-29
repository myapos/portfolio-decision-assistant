import type { ExternalIdentity } from '#modules/identity/domain/authenticated-user';

export interface TokenVerifier {
  verify(authorizationHeader: string | undefined): Promise<ExternalIdentity>;
}
