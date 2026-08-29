export interface AuthenticatedUser {
  readonly id: string;
}

export interface ExternalIdentity {
  readonly provider: string;
  readonly providerSubject: string;
}
