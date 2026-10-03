export interface IbkrFlexCredentials {
  readonly token: string;
  readonly queryId: string;
}

export interface IbkrFlexCredentialVault {
  replace(userId: string, credentials: IbkrFlexCredentials): Promise<void>;
  load(userId: string): Promise<IbkrFlexCredentials | null>;
}
