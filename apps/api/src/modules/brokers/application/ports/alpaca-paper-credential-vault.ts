export interface AlpacaPaperCredentials {
  readonly keyId: string;
  readonly secretKey: string;
}

export interface AlpacaPaperCredentialVault {
  replace(userId: string, credentials: AlpacaPaperCredentials): Promise<void>;
  load(userId: string): Promise<AlpacaPaperCredentials | null>;
  disconnect(userId: string): Promise<boolean>;
}
