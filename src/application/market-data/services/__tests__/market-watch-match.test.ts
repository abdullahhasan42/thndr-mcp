import { describe, expect, it } from 'vitest';
import { aMarketWatchRow, COMI_ID } from '../../../../__tests__/support/fake-market-data';
import { matchesMarketWatchRow, selectMarketWatchRows } from '../market-watch-match';

const COMI = aMarketWatchRow({ ticker: 'COMI', reuters: 'COMI.CA' });
const HRHO = aMarketWatchRow({ ticker: 'HRHO', reuters: null });

describe('matchesMarketWatchRow', () => {
  it('matches the asset id, ticker or Reuters code in any case', () => {
    for (const symbol of [COMI_ID.toUpperCase(), ' comi ', 'comi.ca']) {
      expect(matchesMarketWatchRow(COMI, symbol)).toBe(true);
    }
    expect(matchesMarketWatchRow(HRHO, 'HRHO.CA')).toBe(false);
  });
});

describe('selectMarketWatchRows', () => {
  it('returns every row sorted by ticker without symbols or with an empty list', () => {
    expect(selectMarketWatchRows([HRHO, COMI])).toEqual({ rows: [COMI, HRHO], missing: [] });
    expect(selectMarketWatchRows([HRHO, COMI], [])).toEqual({ rows: [COMI, HRHO], missing: [] });
  });

  it('keeps the asked order, each row once, and reports the missing symbols', () => {
    expect(selectMarketWatchRows([COMI, HRHO], ['hrho', 'COMI', 'NOPE', 'COMI.CA'])).toEqual({
      rows: [HRHO, COMI],
      missing: ['NOPE'],
    });
  });
});
