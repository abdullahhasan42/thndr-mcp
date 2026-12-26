import { describe, expect, it } from 'vitest';
import {
  aMarketWatchRow,
  COMI_ID,
  FakeMarketDataRepository,
  idFor,
} from '../../../../__tests__/support/fake-market-data';
import type { ListingDetails } from '../../../../domain/market-data/listing';
import { AssetId } from '../../../../domain/shared-kernel/asset-id';
import type { MarketDataDependencies } from '../../dependencies';
import { GetListingFlags } from '../get-listing-flags';

const UTOP_ID = 'b0a4c53e-b12f-4e93-b94b-759b8eeaef14';

function details(id: string, ticker: string, overrides: Partial<ListingDetails> = {}): ListingDetails {
  return {
    instrumentId: AssetId.of(id),
    ticker,
    isin: null,
    reuters: null,
    board: 'NOPL',
    industry: null,
    tradable: true,
    shariahCompliant: false,
    volatile: false,
    illiquid: false,
    closeOnly: false,
    markedForDelisting: false,
    delistingDate: null,
    foreignersAllowed: true,
    marginable: false,
    otc: false,
    right: false,
    ipo: false,
    realtimePrice: false,
    marketBuyEnabled: true,
    excludedFromMovers: false,
    riskLevel: null,
    ceo: null,
    headquarters: null,
    establishedAt: null,
    ...overrides,
  };
}

function build() {
  const repository = new FakeMarketDataRepository();
  repository.marketWatch = {
    egypt: [
      aMarketWatchRow({ id: UTOP_ID, ticker: 'UTOP', reuters: null }),
      aMarketWatchRow({ id: COMI_ID, ticker: 'COMI', reuters: 'COMI.CA' }),
    ],
  };
  repository.listing = [
    details(COMI_ID, 'COMI', { shariahCompliant: true }),
    details(UTOP_ID, 'UTOP', { board: 'SME', volatile: true, tradable: false, foreignersAllowed: false }),
  ];
  const deps = { repository } as unknown as MarketDataDependencies;
  return { useCase: new GetListingFlags(deps), repository };
}

describe('GetListingFlags', () => {
  it('reads the whole board by asset id, in ticker order, and counts restrictions', async () => {
    const { useCase, repository } = build();
    const out = await useCase.run({});
    expect(repository.calls.getMarketWatchRows).toEqual(['egypt']);
    expect(repository.calls.getListingDetails).toEqual([[COMI_ID, UTOP_ID]]);
    expect(out.total).toBe(2);
    expect(out.offset).toBe(0);
    expect(out.missing).toEqual([]);
    expect(out.notReturned).toEqual([]);
    expect(out).not.toHaveProperty('unknownFlags');
    expect(out.rows).toEqual([
      { instrumentId: COMI_ID, ticker: 'COMI', restrictions: [], unknownFlags: [], shariahCompliant: true },
      {
        instrumentId: UTOP_ID,
        ticker: 'UTOP',
        restrictions: ['volatile', 'notTradable', 'noForeigners'],
        unknownFlags: [],
        shariahCompliant: false,
      },
    ]);
    expect(out.summary).toEqual({
      volatile: 1,
      illiquid: 0,
      closeOnly: 0,
      markedForDelisting: 0,
      otc: 0,
      right: 0,
      notTradable: 1,
      noForeigners: 1,
      shariahCompliant: 1,
    });
  });

  it('picks symbols by ticker, Reuters code or id, reports missing ones and filters restricted rows', async () => {
    const { useCase, repository } = build();
    const out = await useCase.run({ symbols: ['utop', 'COMI.CA', 'NOPE'], restrictedOnly: true });
    expect(repository.calls.getListingDetails).toEqual([[UTOP_ID, COMI_ID]]);
    expect(out.missing).toEqual(['NOPE']);
    expect(out.rows.map((r) => r.ticker)).toEqual(['UTOP']);
    expect(out.total).toBe(1);
    expect(out.unknownFlags).toEqual([]);
    expect(out.summary.shariahCompliant).toBe(1);
  });

  it('passes repository failures through', async () => {
    const { useCase, repository } = build();
    repository.failures.getListingDetails = new Error('boom');
    await expect(useCase.run({})).rejects.toThrow();
  });

  it('keeps the default answer for a 282-row market small', async () => {
    const { useCase, repository } = build();
    const tickers = Array.from({ length: 282 }, (_, i) => `T${String(i).padStart(3, '0')}`);
    repository.marketWatch = { egypt: tickers.map((ticker) => aMarketWatchRow({ ticker })) };
    repository.listing = tickers.map((ticker) => details(idFor(ticker), ticker));
    const out = await useCase.run({});
    expect(out.total).toBe(282);
    expect(JSON.stringify(out).length).toBeLessThan(10_000);
  });

  it('lists a stock without details in notReturned and not in rows', async () => {
    const { useCase, repository } = build();
    repository.listing = [details(COMI_ID, 'COMI')];
    const out = await useCase.run({});
    expect(out.notReturned).toEqual([{ instrumentId: UTOP_ID, ticker: 'UTOP' }]);
    expect(out.rows.map((r) => r.ticker)).toEqual(['COMI']);
  });

  it('lists a stock with an unknown flag and nothing raised in unknownFlags, not in rows', async () => {
    const { useCase, repository } = build();
    repository.listing = [details(COMI_ID, 'COMI', { volatile: null })];
    const out = await useCase.run({ symbols: ['COMI'], restrictedOnly: true });
    expect(out.unknownFlags).toEqual([{ ticker: 'COMI', flags: ['volatile'] }]);
    expect(out.rows).toEqual([]);
  });

  it('leaves out indices, which are not stocks', async () => {
    const { useCase, repository } = build();
    repository.marketWatch.egypt?.push(aMarketWatchRow({ ticker: 'EGX30', board: 'INDX' }));
    const all = await useCase.run({});
    expect(repository.calls.getListingDetails).toEqual([[COMI_ID, UTOP_ID]]);
    expect(all.notReturned).toEqual([]);
    expect((await useCase.run({ symbols: ['EGX30'] })).missing).toEqual(['EGX30']);
  });

  it('reads the rights flag from the market watch when the details leave it empty', async () => {
    const { useCase, repository } = build();
    repository.marketWatch = {
      egypt: [
        aMarketWatchRow({ id: COMI_ID, ticker: 'COMI', right: false }),
        aMarketWatchRow({ id: UTOP_ID, ticker: 'UTOP_R1', right: true }),
      ],
    };
    repository.listing = [
      details(COMI_ID, 'COMI', { right: null }),
      details(UTOP_ID, 'UTOP_R1', { right: null }),
    ];
    const out = await useCase.run({ restrictedOnly: true });
    expect(out.rows).toMatchObject([{ ticker: 'UTOP_R1', restrictions: ['right'], unknownFlags: [] }]);
    expect(out.unknownFlags).toEqual([]);
  });

  it('names the unknown flags of a row by default', async () => {
    const { useCase, repository } = build();
    repository.listing = [details(COMI_ID, 'COMI', { volatile: null, foreignersAllowed: null })];
    const out = await useCase.run({ symbols: ['COMI'] });
    expect(out.rows[0]).toMatchObject({ restrictions: [], unknownFlags: ['volatile', 'noForeigners'] });
  });

  it('keeps the asked order and fields, and falls back to the market watch ticker', async () => {
    const { useCase, repository } = build();
    repository.listing = [
      details(COMI_ID, 'COMI'),
      { ...details(UTOP_ID, 'UTOP', { board: 'SME' }), ticker: null },
    ];
    const out = await useCase.run({ symbols: ['UTOP', 'COMI'], fields: ['board'] });
    expect(out.rows).toEqual([
      { instrumentId: UTOP_ID, ticker: 'UTOP', board: 'SME' },
      { instrumentId: COMI_ID, ticker: 'COMI', board: 'NOPL' },
    ]);
  });

  it('counts the whole selection when limit is 1 and when restrictedOnly is on', async () => {
    const { useCase } = build();
    const paged = await useCase.run({ limit: 1 });
    expect(paged.rows).toHaveLength(1);
    expect(paged.summary).toMatchObject({ volatile: 1, shariahCompliant: 1 });
    const restricted = await useCase.run({ restrictedOnly: true });
    expect(restricted.rows.map((r) => r.ticker)).toEqual(['UTOP']);
    expect(restricted.summary).toMatchObject({ volatile: 1, shariahCompliant: 1 });
  });
});
