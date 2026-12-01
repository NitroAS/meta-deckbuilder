import { writeFile } from "node:fs/promises";
import { fetchDecks, fetchMeta } from "../src/lib/limitless";
import { prepareSnapshot } from "../src/lib/rules-snapshot";
const meta = await fetchMeta();
const entries = [];
for (let i = 0; i < meta.archetypes.length; i += 3) {
  entries.push(...await Promise.all(meta.archetypes.slice(i, i + 3).map(async a => {
    const decks = await fetchDecks(a.id, AbortSignal.timeout(120000)).catch(() => []);
    console.log(a.name, decks.length, "listas");
    return [a.id, decks] as const;
  })));
}
// Complete both payloads before writing either file: a failed/empty lookup must
// never replace a working fallback with empty lists and an empty rules catalog.
const prepared = prepareSnapshot(meta, entries);
await writeFile(new URL("../src/data/card-rules.json", import.meta.url), JSON.stringify(prepared.rules, null, 2) + "\n");
await writeFile(new URL("../src/data/snapshot.json", import.meta.url), JSON.stringify(prepared.snapshot, null, 2) + "\n");
