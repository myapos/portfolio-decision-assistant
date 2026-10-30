export interface IbkrFlexCredentials {
  readonly token: string;
  readonly queryId: string;
}

export interface IbkrFlexCredentialVault {
  replace(userId: string, credentials: IbkrFlexCredentials): Promise<void>;
  load(userId: string): Promise<IbkrFlexCredentials | null>;
  has(userId: string): Promise<boolean>;
  disconnect(userId: string): Promise<boolean>;
  listOwnerUserIds(): Promise<readonly string[]>;
  recordAuthenticationFailure(userId: string): Promise<void>;
}
