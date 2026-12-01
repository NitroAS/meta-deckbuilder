import type { Card } from "./types";

// Order, zero-count remnants and refreshed rule metadata are not player edits.
export function hasDeckEdits(cards: Card[], original: Card[]) {
  const fingerprint = (list: Card[]) => JSON.stringify(list.filter(c => c.quantity > 0).map(c => [c.id, c.quantity]).sort(([a], [b]) => String(a).localeCompare(String(b))));
  return fingerprint(cards) !== fingerprint(original);
}
