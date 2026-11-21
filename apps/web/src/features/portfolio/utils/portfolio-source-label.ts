export function portfolioSourceLabel(provider: string): string {
  if (provider === 'ibkr-cpgw') return 'Client Portal Gateway';
  if (provider === 'ibkr-flex') return 'Flex';
  return provider.replaceAll('-', ' ');
}
