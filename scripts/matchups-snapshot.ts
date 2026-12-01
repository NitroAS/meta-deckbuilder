import { writeFile } from "node:fs/promises";
import { fetchMatchups } from "../src/lib/matchups";
const data = await fetchMatchups();
await writeFile(new URL("../src/data/matchups-snapshot.json", import.meta.url), JSON.stringify(data, null, 2) + "\n");
console.log(`${data.events.length} eventos; ${data.records.length} confrontos; ${data.fetchedAt}; parcial=${data.stale}`);
