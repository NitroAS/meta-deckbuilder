import test from "node:test";
import assert from "node:assert/strict";
import { addSaved, readSaved, updateSaved, type Saved } from "./saved-decks";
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

test("the 51st save is rejected without evicting any existing deck", () => {
  const storage = memoryStorage();
  for (let i = 0; i < 50; i++) addSaved(storage, item(String(i)));
  const before = storage.getItem();
  assert.throws(() => addSaved(storage, item("51st")), /50 decks/);
  assert.equal(storage.getItem(), before);
  assert.equal(readSaved(storage).length, 50);
});

test("rapid saves of an unchanged list do not create duplicate decks", () => {
  const storage = memoryStorage();
  const first = item("first");
  addSaved(storage, first);
  addSaved(storage, { ...first, key: "second-click" });
  assert.equal(readSaved(storage).length, 1);
  assert.equal(readSaved(storage)[0].key, "first");
});

test("malformed nested saved data is reported without dropping or overwriting it", () => {
  const storage = memoryStorage();
  const corrupt = JSON.stringify([item("valid"), { ...item("broken"), cards: [null] }]);
  storage.setItem("metalab-decks", corrupt);
  assert.throws(() => readSaved(storage), /inválida/);
  assert.throws(() => addSaved(storage, item("new")), /inválida/);
  assert.equal(storage.getItem(), corrupt);
});

test("the same list saved under another objective retains its generation metadata", () => {
  const storage = memoryStorage();
  const consensus = item("consensus");
  addSaved(storage, consensus);
  addSaved(storage, { ...consensus, key: "competitive", generated: { ...consensus.generated, mode: "competitive" } });
  assert.deepEqual(readSaved(storage).map(saved => saved.generated.mode), ["competitive", "consensus"]);
});
