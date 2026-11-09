const mockPosition = {
  provider: 'mock',
  providerAccountId: 'MOCK-ACCOUNT-001',
  providerInstrumentId: 'MOCK-US-STOCK-001',
  symbol: 'ACME',
  securityType: 'stock',
  currency: 'USD',
  quantity: '12.625934',
  averageCost: {
    availability: 'unavailable',
    reason: 'not-reported',
  },
  currentPrice: {
    availability: 'available',
    value: '127.883741',
    provenance: 'broker-reported',
  },
  marketValue: {
    availability: 'available',
    value: '1614.651673539094',
    provenance: 'derived',
  },
  unrealizedPnl: {
    availability: 'unavailable',
    reason: 'not-reported',
  },
  realizedPnl: {
    availability: 'unavailable',
    reason: 'not-reported',
  },
  providerObservedAt: '2026-08-22T11:59:55.000Z',
  retrievedAt: '2026-08-22T12:01:00.000Z',
};

const mockFreshness = {
  status: 'current',
  lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
  providerObservedAt: '2026-08-22T11:59:55.000Z',
  asOfDate: null,
};

export const mockOwnedPortfolioResponse = {
  accounts: [
    {
      provider: 'mock',
      providerAccountId: 'MOCK-ACCOUNT-001',
      positions: [mockPosition],
      freshness: mockFreshness,
      cashBalances: [
        {
          currency: 'USD',
          cash: '1000',
          settledCash: '1000',
          providerObservedAt: '2026-08-22T11:59:55.000Z',
          retrievedAt: '2026-08-22T12:01:00.000Z',
        },
      ],
      cashFreshness: mockFreshness,
      cashProvider: 'mock',
    },
  ],
};

export const mockPortfolioValuationResponse = {
  reportingCurrency: 'EUR',
  positionSubtotal: {
    availability: 'available',
    value: '1445.11324781748913',
    currency: 'EUR',
    provenance: 'derived',
    calculatedAt: '2026-08-22T12:01:00.000Z',
    earliestInputAt: '2026-08-22T11:59:55.000Z',
    latestInputAt: '2026-08-22T11:59:55.000Z',
    warnings: [],
    exchangeRates: [
      {
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        rate: '0.895000000000000000',
        observedOn: '2026-08-21',
        source: 'ecb-reference-rates',
      },
    ],
  },
  cashSubtotal: {
    availability: 'available',
    value: '895',
    currency: 'EUR',
    provenance: 'derived',
    calculatedAt: '2026-08-22T12:01:00.000Z',
    earliestInputAt: '2026-08-22T11:59:55.000Z',
    latestInputAt: '2026-08-22T11:59:55.000Z',
    warnings: [],
    exchangeRates: [
      {
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        rate: '0.895000000000000000',
        observedOn: '2026-08-21',
        source: 'ecb-reference-rates',
      },
    ],
  },
  total: {
    availability: 'available',
    value: '2340.11324781748913',
    currency: 'EUR',
    provenance: 'derived',
    calculatedAt: '2026-08-22T12:01:00.000Z',
    earliestInputAt: '2026-08-22T11:59:55.000Z',
    latestInputAt: '2026-08-22T11:59:55.000Z',
    warnings: [],
    exchangeRates: [
      {
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        rate: '0.895000000000000000',
        observedOn: '2026-08-21',
        source: 'ecb-reference-rates',
      },
    ],
  },
};

export const mockPortfolioResponse = {
  positions: [mockPosition],
  freshness: mockFreshness,
};
