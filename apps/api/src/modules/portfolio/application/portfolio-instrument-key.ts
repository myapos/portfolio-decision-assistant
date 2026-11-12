interface PortfolioInstrumentIdentity {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly providerInstrumentId: string;
}

export function portfolioInstrumentKey(
  instrument: PortfolioInstrumentIdentity,
): string {
  return JSON.stringify([
    instrument.provider,
    instrument.providerAccountId,
    instrument.providerInstrumentId,
  ]);
}
