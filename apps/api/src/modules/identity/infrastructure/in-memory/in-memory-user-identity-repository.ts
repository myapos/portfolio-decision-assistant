import type { UserIdentityRepository } from '#modules/identity/application/ports/user-identity-repository';
import type { ExternalIdentity } from '#modules/identity/domain/authenticated-user';

export class InMemoryUserIdentityRepository implements UserIdentityRepository {
  readonly #users = new Map<string, string>();

  resolve(identity: ExternalIdentity) {
    const key = `${identity.provider}:${identity.providerSubject}`;
    const id = this.#users.get(key) ?? `user-${this.#users.size + 1}`;
    this.#users.set(key, id);
    return Promise.resolve({ id });
  }
}
