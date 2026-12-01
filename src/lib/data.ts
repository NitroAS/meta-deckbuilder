import snapshot from "@/data/snapshot.json";
import { deckFetchBudget, fetchDecks, fetchMeta } from "./limitless";
import type { Deck, Meta } from "./types";
import { enrichDecks } from "./card-catalog-server";
export const initialMeta = snapshot.meta as Meta;
export async function getMeta(): Promise<Meta> {
  try { return await fetchMeta(); }
  catch { return { ...initialMeta, stale: true }; }
}
export async function getDecks(id: string) {
  const signal = AbortSignal.timeout(deckFetchBudget);
  try {
    const decks = await fetchDecks(id, signal);
    if (decks.length) return { decks, stale: false, fetchedAt: new Date().toISOString() };
  } catch { /* A dated snapshot is preferable to fabricated results. */ }
  let decks = (snapshot.decks as Record<string, Deck[]>)[id] ?? [];
  try { decks = await enrichDecks(decks, signal); }
  catch { /* Only still-fresh bundled rules can pass validation while offline. */ }
  return { decks, stale: true, fetchedAt: snapshot.meta.fetchedAt };
}
