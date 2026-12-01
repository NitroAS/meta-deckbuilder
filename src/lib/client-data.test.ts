import test, { after, mock } from "node:test";
import rulesCatalog from "../data/card-rules.json";
import assert from "node:assert/strict";
import snapshot from "../data/snapshot.json";
import { isGenerated, isMeta, normalizeSearch, requestJson } from "./client-data";
import { adaptDeck, normalizeField, recommendArchetypes } from "./meta-adaptation";
import matchupData from "../data/matchups-snapshot.json";
import type { Deck } from "./types";

mock.timers.enable({ apis: ["Date"], now: Date.parse(rulesCatalog.checkedAt) + 1000 });
after(() => mock.timers.reset());

test("search tolerates surrounding whitespace, accents, and punctuation", () => {
  assert.equal(normalizeSearch("  Gárdevoir—EX  "), normalizeSearch("Gardevoir ex"));
  assert.equal(normalizeSearch("\t\n"), "");
  assert.equal(normalizeSearch("<script>alert(1)</script>"), "script alert 1 script");
});

test("runtime guards reject malformed data before React renders it", () => {
  assert.equal(isMeta(snapshot.meta), true);
  assert.equal(isMeta({ ...snapshot.meta, archetypes: [{ name: 42 }] }), false);
  assert.equal(isGenerated({ deck: { cards: [null] } }), false);
});

test("stored/generated adaptation metadata is validated before reopening its report", () => {
  const field = normalizeField(snapshot.meta.archetypes);
  const recommendations = recommendArchetypes(snapshot.meta.archetypes, field, matchupData);
  const adapted = adaptDeck(snapshot.decks["284"] as Deck[], field);
  const value = { deck: { ...adapted.base, cards: adapted.cards }, mode: "consensus", sampleSize: 8, uniqueLists: 8, fetchedAt: snapshot.meta.fetchedAt, stale: false, alternatives: [], adaptation: { archetypeId: "284", archetypeName: "Dragapult ex", automatic: false, field, recommendations, assessment: recommendations.find(r => r.id === "284"), changes: adapted.changes, retained: adapted.retained, warnings: adapted.warnings, base: adapted.base, baseCards: adapted.base.cards, matchupsFetchedAt: matchupData.fetchedAt, matchupsStale: false, events: matchupData.events } };
  assert.equal(isGenerated(value), true);
  assert.equal(isGenerated({ ...value, adaptation: { ...value.adaptation, changes: [{}] } }), false);
  assert.equal(isGenerated({ ...value, adaptation: { ...value.adaptation, assessment: { matchups: [] } } }), false);
});

test("bounded request helper forwards adaptation POST body and headers", async t => {
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    assert.equal(init.method, "POST"); assert.equal(init.body, '{"archetypeId":"284"}');
    return Response.json(snapshot.meta);
  });
  await requestJson("/api/adapt", isMeta, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"archetypeId":"284"}' });
});

test("requests provide useful errors for HTML outages and incomplete responses", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("<html>Gateway timeout</html>", { status: 504 }));
  await assert.rejects(requestJson("/api/generate", isGenerated), /indisponível/);
  t.mock.method(globalThis, "fetch", async () => Response.json({ deck: { cards: [null] } }));
  await assert.rejects(requestJson("/api/generate", isGenerated), /incompleta/);
});

test("hung requests time out and aborted requests stay distinguishable", async t => {
  t.mock.method(globalThis, "fetch", (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  }));
  await assert.rejects(requestJson("/api/generate", isGenerated, { timeout: 10 }), /demorou demais/);
  const controller = new AbortController();
  const pending = requestJson("/api/generate", isGenerated, { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
});
