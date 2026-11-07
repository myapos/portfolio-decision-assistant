import { describe, expect, it, vi } from 'vitest';

import { EcbReferenceExchangeRates } from '#modules/portfolio/infrastructure/ecb/ecb-reference-exchange-rates';

const response = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <Cube><Cube time="2026-11-06"><Cube currency="USD" rate="1.1165"/><Cube currency="GBP" rate="0.83415"/></Cube></Cube>
</gesmes:Envelope>`;

describe('EcbReferenceExchangeRates', () => {
  it('validates and caches the official daily reference-rate document', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(response, { status: 200 }));
    const source = new EcbReferenceExchangeRates({
      fetch,
      now: () => new Date('2026-11-07T12:00:00.000Z'),
    });

    const first = await source.getLatest();
    const second = await source.getLatest();

    expect(first).toMatchObject({
      observedOn: '2026-11-06',
      source: 'ecb-reference-rates',
    });
    expect(first.rates.get('USD')?.toString()).toBe('1.1165');
    expect(second).toBe(first);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('rejects malformed provider data', async () => {
    const source = new EcbReferenceExchangeRates({
      fetch: vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(new Response('<not-rates/>', { status: 200 })),
    });

    await expect(source.getLatest()).rejects.toThrow(/invalid/i);
  });

  it.each(['0', '-1.1165'])(
    'rejects a non-positive provider rate of %s',
    async (rate) => {
      const source = new EcbReferenceExchangeRates({
        fetch: vi
          .fn<typeof globalThis.fetch>()
          .mockResolvedValue(
            new Response(response.replace('1.1165', rate), { status: 200 }),
          ),
      });

      await expect(source.getLatest()).rejects.toThrow(/non-positive/i);
    },
  );

  it('rejects an impossible observation date', async () => {
    const source = new EcbReferenceExchangeRates({
      fetch: vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        new Response(response.replace('2026-11-06', '2026-99-99'), {
          status: 200,
        }),
      ),
    });

    await expect(source.getLatest()).rejects.toThrow(/observation date/i);
  });
});
