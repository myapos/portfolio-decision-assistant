import type { BrokerAdapter } from '#modules/brokers/application/ports/broker-adapter';
import type {
  IbkrFlexCredentials,
  IbkrFlexCredentialVault,
} from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import { IbkrFlexAdapter } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-adapter';
import { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';

type CreateBroker = (credentials: IbkrFlexCredentials) => BrokerAdapter;

export class IbkrFlexBrokerFactory {
  constructor(
    private readonly vault: IbkrFlexCredentialVault,
    private readonly createBroker: CreateBroker = (credentials) =>
      new IbkrFlexAdapter(new IbkrFlexClient(credentials)),
  ) {}

  async forUser(userId: string): Promise<BrokerAdapter> {
    const credentials = await this.vault.load(userId);
    if (credentials === null) {
      throw new Error(
        'No IBKR Flex credential is registered for this user. Run npm run ibkr:flex:register first.',
      );
    }
    return this.createBroker(credentials);
  }
}
