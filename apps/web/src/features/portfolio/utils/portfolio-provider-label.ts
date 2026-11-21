export function portfolioProviderLabel(provider: string): string {
  if (provider === 'alpaca-paper') return 'Alpaca';
  if (provider.startsWith('ibkr-')) return 'IBKR';
  return provider.replaceAll('-', ' ');
}
