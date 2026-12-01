import test from "node:test";
import assert from "node:assert/strict";
import { readSaved, updateSaved, type Saved } from "./saved-decks";
import snapshot from "../data/snapshot.json";
import type { Deck } from "./types";

const item = (key: string): Saved => ({ key, name: key, cards: [], generated: { deck: Object.values(snapshot.decks)[0][0] as Deck, sampleSize: 1, uniqueLists: 1, mode: "consensus", fetchedAt: "2026-12-01", stale: false, alternatives: [] }, savedAt: "2026-12-01" });
function memoryStorage() {
  let value: string | null = null;
  return { getItem: () => value, setItem: (_key: string, next: string) => { value = next; } };
}

test("a stale tab saves and deletes without losing decks written by another tab", () => {
  const storage = memoryStorage();
  const staleTab = readSaved(storage);
  updateSaved(storage, latest => [item("tab-a"), ...latest]);
  assert.equal(staleTab.length, 0);
  updateSaved(storage, latest => [item("tab-b"), ...latest]);
  assert.deepEqual(readSaved(storage).map(d => d.key), ["tab-b", "tab-a"]);
  updateSaved(storage, latest => latest.filter(d => d.key !== "tab-b"));
  assert.deepEqual(readSaved(storage).map(d => d.key), ["tab-a"]);
});

test("unreadable storage is not overwritten by a save", () => {
  const storage = memoryStorage();
  storage.setItem("metalab-decks", "invalid json");
  assert.throws(() => updateSaved(storage, latest => [item("new"), ...latest]));
  assert.equal(storage.getItem(), "invalid json");
});
