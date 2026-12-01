import { writeFile } from "node:fs/promises";
import snapshot from "../src/data/snapshot.json";
import { enrichCards } from "../src/lib/card-catalog-server";
import { cardKey } from "../src/lib/card-catalog";
import { buildRulesCatalog } from "../src/lib/rules-snapshot";
import type { Card } from "../src/lib/types";

const unique = new Map(Object.values(snapshot.decks).flat().flatMap(deck => deck.cards).map(card => [cardKey(card), card as Card]));
const cards = await enrichCards([...unique.values()], AbortSignal.timeout(120000));
const rules = buildRulesCatalog(cards);
await writeFile(new URL("../src/data/card-rules.json", import.meta.url), JSON.stringify(rules, null, 2) + "\n");
console.log(`${cards.length} printings verified at ${rules.checkedAt}`);
