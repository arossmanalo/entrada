/** A string hash (FNV-1a), enough to spread keys evenly. */
function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/**
 * The items in an order that looks random but stays put: each item's place depends only on
 * its own key, so adding one later slots it in without reshuffling the rest.
 */
export function scatter<T>(items: readonly T[], key: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, order: hash(key(item)) }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.item);
}
