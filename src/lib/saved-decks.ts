import type { Card, Generated } from "./types";

export type Saved = { key: string; name: string; generated: Generated; cards: Card[]; savedAt: string };
export const savedDecksKey = "metalab-decks";
type DeckStorage = Pick<Storage, "getItem" | "setItem">;

export function readSaved(storage: Pick<Storage, "getItem">): Saved[] {
  const value: unknown = JSON.parse(storage.getItem(savedDecksKey) ?? "[]");
  if (!Array.isArray(value)) throw new Error("Coleção salva inválida.");
  return value.filter((d: Saved) => d && typeof d.key === "string" && typeof d.name === "string" && Array.isArray(d.cards) && d.generated?.deck);
}

export function updateSaved(storage: DeckStorage, update: (latest: Saved[]) => Saved[]): Saved[] {
  // Read at mutation time, not from a tab's potentially stale React state.
  const next = update(readSaved(storage));
  storage.setItem(savedDecksKey, JSON.stringify(next));
  return next;
}

export function addSaved(storage: DeckStorage, item: Saved): Saved[] {
  return updateSaved(storage, latest => {
    if (latest.length >= 50) throw new Error("Você já tem 50 decks salvos. Exclua uma lista antes de salvar outra.");
    return [item, ...latest];
  });
}
