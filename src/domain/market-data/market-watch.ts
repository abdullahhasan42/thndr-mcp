import type { Quote } from './instrument';

/** One instrument's market watch row: a `Quote` plus the fields only the ThndrX market watch feed sends. */
export interface MarketWatchRow extends Quote {
  readonly reuters: string | null;
  readonly referencePrice: number | null;
  readonly totalBidQuantity: number | null;
  readonly totalAskQuantity: number | null;
  /** Thndr's `total_buy` and `total_sell`, as sent. */
  readonly totalBuy: number | null;
  readonly totalSell: number | null;
  readonly averageChange: number | null;
  readonly averageChangePercent: number | null;
  readonly averageVolume180d: number | null;
  /** Thndr's price anchors 1 week, 1 month, 6 months and 1 year back. */
  readonly priceAnchor1w: number | null;
  readonly priceAnchor1m: number | null;
  readonly priceAnchor6m: number | null;
  readonly priceAnchor1y: number | null;
  readonly dayTradeLimit: number | null;
  readonly sameDayTradable: boolean | null;
  readonly priceLimitEnabled: boolean | null;
  /** A subscription right, not a share. */
  readonly right: boolean | null;
}

/** Every `MarketWatchRow` field a caller can ask for; `instrumentId` and `ticker` are always sent. */
export const MARKET_WATCH_FIELDS = [
  'name',
  'sector',
  'board',
  'currency',
  'last',
  'previousClose',
  'open',
  'high',
  'low',
  'change',
  'changePercent',
  'bid',
  'bidSize',
  'ask',
  'askSize',
  'volume',
  'value',
  'trades',
  'lowerLimit',
  'upperLimit',
  'week52High',
  'week52Low',
  'peRatio',
  'eps',
  'dividendYieldPercent',
  'listedShares',
  'marketCap',
  'averageVolume30d',
  'averageVolume5d',
  'averageVolume90d',
  'lastTradePrice',
  'lastTradeVolume',
  'suspended',
  'lastTradeAt',
  'reuters',
  'referencePrice',
  'totalBidQuantity',
  'totalAskQuantity',
  'totalBuy',
  'totalSell',
  'averageChange',
  'averageChangePercent',
  'averageVolume180d',
  'priceAnchor1w',
  'priceAnchor1m',
  'priceAnchor6m',
  'priceAnchor1y',
  'dayTradeLimit',
  'sameDayTradable',
  'priceLimitEnabled',
  'right',
] as const satisfies ReadonlyArray<keyof MarketWatchRow>;

export type MarketWatchField = (typeof MARKET_WATCH_FIELDS)[number];
