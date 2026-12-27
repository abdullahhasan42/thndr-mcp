import { z } from 'zod';
import {
  type ListingDetails,
  RESTRICTION_FLAGS,
  type RestrictionFlag,
  restrictionsOf,
  unknownRestrictionsOf,
} from '../../../domain/market-data/listing';
import { symbolInput } from '../../inputs';
import { type InputOf, Query } from '../../use-case';
import type { MarketDataDependencies } from '../dependencies';
import { selectMarketWatchRows } from '../services/market-watch-match';
import { pickFields } from '../services/pick-fields';

export type ListingFlagsRow = Omit<ListingDetails, 'instrumentId' | 'ticker'> & {
  instrumentId: string;
  /** The details' ticker, or the market watch ticker when they have none. */
  ticker: string;
  /** Restriction flags raised, e.g. ["volatile", "closeOnly"]. */
  restrictions: RestrictionFlag[];
  /** Restriction flags Thndr leaves empty, so an empty `restrictions` does not prove the stock is unrestricted. */
  unknownFlags: RestrictionFlag[];
};

/** The `ListingFlagsRow` fields a caller can ask for; `instrumentId` and `ticker` are always sent. */
const LISTING_FIELDS = [
  'isin',
  'reuters',
  'board',
  'industry',
  'tradable',
  'shariahCompliant',
  'volatile',
  'illiquid',
  'closeOnly',
  'markedForDelisting',
  'delistingDate',
  'foreignersAllowed',
  'marginable',
  'otc',
  'right',
  'ipo',
  'realtimePrice',
  'marketBuyEnabled',
  'excludedFromMovers',
  'riskLevel',
  'ceo',
  'headquarters',
  'establishedAt',
  'restrictions',
  'unknownFlags',
] as const satisfies ReadonlyArray<keyof ListingFlagsRow>;

/** Fields of a row when the caller names none. */
const DEFAULT_FIELDS: readonly (typeof LISTING_FIELDS)[number][] = [
  'restrictions',
  'unknownFlags',
  'shariahCompliant',
];
const DEFAULT_LIMIT = 20;

const input = {
  symbols: z
    .array(symbolInput)
    .max(500)
    .optional()
    .describe('Only these EGX instruments (ticker, Reuters code or asset id); omit for the whole market'),
  restrictedOnly: z
    .boolean()
    .default(false)
    .describe('Only instruments that raise a restriction flag (volatile, illiquid, close-only and others)'),
  fields: z
    .array(z.enum(LISTING_FIELDS))
    .optional()
    .describe(
      'Fields of each row besides instrumentId and ticker; omit for restrictions, unknownFlags and shariahCompliant',
    ),
  limit: z.number().int().min(1).max(100).default(DEFAULT_LIMIT).describe('Rows per page, from 1 to 100'),
  offset: z.number().int().min(0).default(0).describe('Rows to skip before the page starts'),
};

export interface ListingFlagsView {
  market: 'egypt';
  /** Number of rows before paging. */
  total: number;
  offset: number;
  /** Instruments per raised restriction flag, plus shariah-compliant ones, over every selected stock. */
  summary: Record<RestrictionFlag | 'shariahCompliant', number>;
  rows: Array<Pick<ListingFlagsRow, 'instrumentId' | 'ticker'> & Partial<ListingFlagsRow>>;
  /** Requested symbols the market watch does not list as a stock, indices included. */
  missing: string[];
  /** Selected stocks Thndr sent no listing details for. */
  notReturned: Array<{ instrumentId: string; ticker: string }>;
  /** With `restrictedOnly`: stocks with no raised flag and at least one unknown one. */
  unknownFlags?: Array<{ ticker: string; flags: RestrictionFlag[] }>;
}

export class GetListingFlags extends Query<typeof input, ListingFlagsView> {
  readonly name = 'get_listing_flags';
  readonly title = 'Listing flags';
  readonly description =
    'Egypt only: trading restrictions and shariah status per stock, 20 per page by default. Restrictions are ' +
    'volatile, illiquid, close-only, marked for delisting, OTC, rights, not tradable and closed to foreigners. ' +
    '`summary` counts them over every selected stock. `unknownFlags` on a row names the flags Thndr leaves empty, ' +
    'and with `restrictedOnly` the same name at the top lists the stocks left out because of them. `notReturned` ' +
    'lists stocks Thndr sent no flags for. Do not read any of these as unrestricted. Name more details in `fields`, such as ISIN, board or delisting date. The whole market takes ' +
    'about 30 requests, so pass `symbols` when you can.';
  readonly context = 'market-data';
  readonly input = input;

  constructor(private readonly deps: MarketDataDependencies) {
    super();
  }

  async execute(params: InputOf<typeof input>): Promise<ListingFlagsView> {
    // The market watch lists every EGX instrument with its asset id, so no per-symbol search is needed. Its index
    // rows (board `INDX`) are not stocks and have no restrictions.
    const board = await this.deps.repository.getMarketWatchRows('egypt');
    const { rows: selected, missing } = selectMarketWatchRows(
      board.filter((row) => row.board !== 'INDX'),
      params.symbols,
    );
    const details = await this.deps.repository.getListingDetails(selected.map((r) => r.instrumentId));
    // Thndr leaves `is_right` empty in most details, but the market watch always has it.
    const byId = new Map(details.map((d) => [d.instrumentId.value, d]));

    const found: ListingFlagsRow[] = [];
    const notReturned: ListingFlagsView['notReturned'] = [];
    for (const watch of selected) {
      const item = byId.get(watch.instrumentId.value);
      if (item) found.push(toRow({ ...item, right: item.right ?? watch.right }, watch.ticker.value));
      else notReturned.push({ instrumentId: watch.instrumentId.value, ticker: watch.ticker.value });
    }
    const summary = summarise(found);

    let rows = found;
    let unknownFlags: ListingFlagsView['unknownFlags'];
    if (params.restrictedOnly) {
      unknownFlags = found
        .filter((r) => r.restrictions.length === 0 && r.unknownFlags.length > 0)
        .map((r) => ({ ticker: r.ticker, flags: r.unknownFlags }));
      rows = rows.filter((r) => r.restrictions.length > 0);
    }

    const fields = params.fields?.length ? params.fields : DEFAULT_FIELDS;
    const keys = ['instrumentId', 'ticker', ...fields] as const;
    const offset = params.offset ?? 0;
    const page = rows.slice(offset, offset + (params.limit ?? DEFAULT_LIMIT));
    return {
      market: 'egypt',
      total: rows.length,
      offset,
      summary,
      rows: page.map((row) => pickFields<ListingFlagsRow, keyof ListingFlagsRow>(row, keys)),
      missing,
      notReturned,
      ...(unknownFlags ? { unknownFlags } : {}),
    };
  }
}

function toRow(details: ListingDetails, watchTicker: string): ListingFlagsRow {
  return {
    ...details,
    instrumentId: details.instrumentId.value,
    ticker: details.ticker ?? watchTicker,
    restrictions: restrictionsOf(details),
    unknownFlags: unknownRestrictionsOf(details),
  };
}

function summarise(rows: readonly ListingFlagsRow[]): ListingFlagsView['summary'] {
  const summary = Object.fromEntries(
    RESTRICTION_FLAGS.map(([flag]) => [flag, 0]),
  ) as ListingFlagsView['summary'];
  summary.shariahCompliant = 0;
  for (const row of rows) {
    for (const flag of row.restrictions) summary[flag] += 1;
    if (row.shariahCompliant) summary.shariahCompliant += 1;
  }
  return summary;
}
