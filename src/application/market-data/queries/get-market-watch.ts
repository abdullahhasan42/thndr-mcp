import { z } from 'zod';
import {
  MARKET_WATCH_FIELDS,
  type MarketWatchField,
  type MarketWatchRow,
} from '../../../domain/market-data/market-watch';
import { parseMarket } from '../../../domain/shared-kernel/market';
import { marketInput, symbolInput } from '../../inputs';
import { type InputOf, Query } from '../../use-case';
import type { MarketDataDependencies } from '../dependencies';
import { selectMarketWatchRows } from '../services/market-watch-match';
import { pickFields } from '../services/pick-fields';

/** Fields of a row when the caller names none. */
const DEFAULT_FIELDS: readonly MarketWatchField[] = [
  'last',
  'changePercent',
  'volume',
  'value',
  'bid',
  'ask',
];
const DEFAULT_LIMIT = 20;

const input = {
  market: marketInput,
  symbols: z
    .array(symbolInput)
    .max(500)
    .optional()
    .describe('Only these instruments (ticker, Reuters code or asset id); omit for the whole market'),
  fields: z
    .array(z.enum(MARKET_WATCH_FIELDS))
    .optional()
    .describe(
      'Fields of each row besides instrumentId and ticker; omit for last, changePercent, volume, value, bid and ask',
    ),
  limit: z.number().int().min(1).max(100).default(DEFAULT_LIMIT).describe('Rows per page, from 1 to 100'),
  offset: z.number().int().min(0).default(0).describe('Rows to skip before the page starts'),
};

export interface MarketWatchView {
  market: string;
  /** Number of selected rows, before paging. */
  total: number;
  offset: number;
  rows: Array<Pick<MarketWatchRow, 'instrumentId' | 'ticker'> & Partial<MarketWatchRow>>;
  /** Requested symbols the market watch does not list. */
  missing: string[];
}

export class GetMarketWatch extends Query<typeof input, MarketWatchView> {
  readonly name = 'get_market_watch';
  readonly title = 'Market watch';
  readonly description =
    'Market watch rows for the instruments of a market, 20 per page by default, sorted by ticker or in the order of ' +
    '`symbols`. Each row has the last price, change %, volume, value, bid and ask; name others in `fields`, such as ' +
    'price limits, averages, 52-week range, P/E, market cap or price anchors. Page with `limit` and `offset`. A ' +
    'stock with no trade today has no change. Checked against Egypt; other markets return whatever Thndr sends.';
  readonly context = 'market-data';
  readonly input = input;

  constructor(private readonly deps: MarketDataDependencies) {
    super();
  }

  async execute(params: InputOf<typeof input>): Promise<MarketWatchView> {
    const market = parseMarket(params.market);
    const { rows, missing } = selectMarketWatchRows(
      await this.deps.repository.getMarketWatchRows(market),
      params.symbols,
    );
    const fields = params.fields?.length ? params.fields : DEFAULT_FIELDS;
    const keys = ['instrumentId', 'ticker', ...fields] as const;
    const offset = params.offset ?? 0;
    const page = rows.slice(offset, offset + (params.limit ?? DEFAULT_LIMIT));
    return {
      market,
      total: rows.length,
      offset,
      rows: page.map((row) => pickFields<MarketWatchRow, keyof MarketWatchRow>(row, keys)),
      missing,
    };
  }
}
