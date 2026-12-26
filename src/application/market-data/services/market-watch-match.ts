import type { MarketWatchRow } from '../../../domain/market-data/market-watch';

/** Whether a market watch row is the instrument `symbol` names: its asset id, ticker or Reuters code (any case). */
export function matchesMarketWatchRow(row: MarketWatchRow, symbol: string): boolean {
  const wanted = symbol.trim().toUpperCase();
  return [row.instrumentId.value, row.ticker.value, row.reuters].some(
    (value) => value?.toUpperCase() === wanted,
  );
}

/**
 * The rows `symbols` names, in the asked order and each once, plus the symbols with no row. With no symbols, every
 * row, sorted by ticker.
 */
export function selectMarketWatchRows(
  rows: readonly MarketWatchRow[],
  symbols?: readonly string[],
): { rows: MarketWatchRow[]; missing: string[] } {
  if (!symbols || symbols.length === 0) {
    return { rows: [...rows].sort((a, b) => a.ticker.value.localeCompare(b.ticker.value)), missing: [] };
  }
  const picked = new Set<MarketWatchRow>();
  const missing: string[] = [];
  for (const symbol of symbols) {
    const row = rows.find((r) => matchesMarketWatchRow(r, symbol));
    if (row) picked.add(row);
    else missing.push(symbol);
  }
  return { rows: [...picked], missing };
}
