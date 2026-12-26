import { describe, expect, it } from 'vitest';
import { aMarketWatchRow, FakeMarketDataRepository } from '../../../../__tests__/support/fake-market-data';
import type { MarketWatchRow } from '../../../../domain/market-data/market-watch';
import { InvalidInputError } from '../../../use-case';
import type { MarketDataDependencies } from '../../dependencies';
import { GetMarketWatch } from '../get-market-watch';

const COMI = aMarketWatchRow({ ticker: 'COMI', reuters: 'COMI.CA', peRatio: 7.1 });
const HRHO = aMarketWatchRow({ ticker: 'HRHO', peRatio: null });
const DEFAULT_KEYS = ['instrumentId', 'ticker', 'last', 'changePercent', 'volume', 'value', 'bid', 'ask'];

function build(rows: MarketWatchRow[] = [HRHO, COMI]) {
  const repository = new FakeMarketDataRepository();
  repository.marketWatch = { egypt: rows };
  const deps = { repository } as unknown as MarketDataDependencies;
  return { useCase: new GetMarketWatch(deps), repository };
}

/** `count` rows with tickers T000, T001 and so on, listed last ticker first. */
function board(count: number): MarketWatchRow[] {
  return Array.from({ length: count }, (_, i) =>
    aMarketWatchRow({ ticker: `T${String(count - 1 - i).padStart(3, '0')}` }),
  );
}

describe('GetMarketWatch', () => {
  it('returns every row of the market with the default fields', async () => {
    const { useCase, repository } = build();
    const out = await useCase.run({});
    expect(repository.calls.getMarketWatchRows).toEqual(['egypt']);
    expect(out).toMatchObject({ market: 'egypt', total: 2, offset: 0, missing: [] });
    expect(out.rows[0]).toEqual({
      instrumentId: COMI.instrumentId,
      ticker: COMI.ticker,
      last: 100,
      changePercent: 2.04,
      volume: 1_000_000,
      value: 100_000_000,
      bid: 99.9,
      ask: 100.1,
    });
    expect(out.rows.map((r) => Object.keys(r))).toEqual([DEFAULT_KEYS, DEFAULT_KEYS]);
    expect(Object.isFrozen(out.rows[0])).toBe(true);
  });

  it('picks symbols by ticker, Reuters code or asset id and reports the missing ones', async () => {
    const { useCase } = build();
    const out = await useCase.run({ symbols: ['hrho', 'COMI.CA', HRHO.instrumentId.value, 'NOPE'] });
    expect(out.rows.map((r) => r.ticker.value)).toEqual(['HRHO', 'COMI']);
    expect(out.total).toBe(2);
    expect(out.missing).toEqual(['NOPE']);
  });

  it('keeps only the asked fields plus the key fields', async () => {
    const { useCase } = build();
    const out = await useCase.run({ symbols: ['COMI'], fields: ['peRatio'] });
    expect(out.rows).toEqual([{ instrumentId: COMI.instrumentId, ticker: COMI.ticker, peRatio: 7.1 }]);
  });

  it('treats empty filters as no filter and is a market-data query', async () => {
    const { useCase } = build();
    const out = await useCase.run({ symbols: [], fields: [] });
    expect(out.total).toBe(2);
    expect(Object.keys(out.rows[0] ?? {})).toEqual(DEFAULT_KEYS);
    expect(useCase.kind).toBe('query');
    expect(useCase.context).toBe('market-data');
  });

  it('pages 20 rows by default, sorted by ticker', async () => {
    const { useCase } = build(board(25));
    const first = await useCase.run({});
    expect(first.total).toBe(25);
    expect(first.rows).toHaveLength(20);
    expect(first.rows[0]?.ticker.value).toBe('T000');
    expect(first.rows[19]?.ticker.value).toBe('T019');
    const rest = await useCase.run({ offset: 20 });
    expect(rest.rows.map((r) => r.ticker.value)).toEqual(['T020', 'T021', 'T022', 'T023', 'T024']);
  });

  it('rejects an unknown field and a limit over 100', async () => {
    const { useCase } = build();
    await expect(useCase.run({ fields: ['nope'] })).rejects.toBeInstanceOf(InvalidInputError);
    await expect(useCase.run({ limit: 101 })).rejects.toBeInstanceOf(InvalidInputError);
  });

  it('keeps the default answer for a 282-row market small', async () => {
    const { useCase } = build(board(282));
    expect(JSON.stringify(await useCase.run({})).length).toBeLessThan(10_000);
  });
});
