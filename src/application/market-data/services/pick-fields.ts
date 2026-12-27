/** A new frozen object with only `keys` of `row`, in that order. */
export function pickFields<T extends object, K extends keyof T>(
  row: T,
  keys: readonly K[],
): Readonly<Pick<T, K>> {
  return Object.freeze(Object.fromEntries(keys.map((key) => [key, row[key]]))) as Readonly<Pick<T, K>>;
}
