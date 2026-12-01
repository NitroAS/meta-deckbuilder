import { writeFile } from "node:fs/promises";
import snapshot from "../src/data/snapshot.json";
import { enrichCards } from "../src/lib/card-catalog-server";
import { cardKey } from "../src/lib/card-catalog";
import type { Card } from "../src/lib/types";

const unique = new Map(Object.values(snapshot.decks).flat().flatMap(deck => deck.cards).map(card => [cardKey(card), card as Card]));
const cards = await enrichCards([...unique.values()]);
if (cards.some(card => !card.rules)) throw new Error("Snapshot de regras incompleto; nenhuma alteração foi gravada.");
const checkedAt = cards.map(card => card.rules!.checkedAt).sort()[0];
const rules = Object.fromEntries(cards.map(card => {
  const { checkedAt: _checkedAt, ...value } = card.rules!;
  return [cardKey(card), value];
}));
await writeFile(new URL("../src/data/card-rules.json", import.meta.url), JSON.stringify({ checkedAt, cards: rules }, null, 2) + "\n");
console.log(`${cards.length} printings verified at ${checkedAt}`);
