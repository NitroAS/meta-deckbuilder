import { writeFile } from "node:fs/promises";
import { fetchDecks, fetchMeta } from "../src/lib/limitless";
const meta = await fetchMeta();
const entries = [];
for (let i = 0; i < meta.archetypes.length; i += 3) {
  entries.push(...await Promise.all(meta.archetypes.slice(i, i + 3).map(async a => {
    const decks = await fetchDecks(a.id).catch(() => []);
    console.log(a.name, decks.length, "listas");
    return [a.id, decks] as const;
  })));
}
await writeFile(new URL("../src/data/snapshot.json", import.meta.url), JSON.stringify({ meta, decks: Object.fromEntries(entries) }, null, 2) + "\n");
