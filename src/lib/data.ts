import snapshot from "@/data/snapshot.json";
import { fetchDecks, fetchMeta } from "./limitless";
import type { Deck, Meta } from "./types";
export const initialMeta = snapshot.meta as Meta;
export async function getMeta(): Promise<Meta> {
  try { return await fetchMeta(); }
  catch { return { ...initialMeta, stale: true }; }
}
export async function getDecks(id: string) {
  try {
    const decks = await fetchDecks(id);
    if (decks.length) return { decks, stale: false, fetchedAt: new Date().toISOString() };
  } catch { /* A dated snapshot is preferable to fabricated results. */ }
  const decks = (snapshot.decks as Record<string, Deck[]>)[id] ?? [];
  return { decks, stale: true, fetchedAt: snapshot.meta.fetchedAt };
}
