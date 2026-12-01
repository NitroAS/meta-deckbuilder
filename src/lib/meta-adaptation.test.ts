import { after, mock, test } from "node:test";
import rulesCatalog from "../data/card-rules.json";
import assert from "node:assert/strict";
import snapshot from "../data/snapshot.json";
import matchupSnapshot from "../data/matchups-snapshot.json";
import adaptationFixture from "../data/adaptation-fixture.json";

// Exercise the archived published lists as of their verified legality catalog,
// not the wall clock on a future CI run after its 24-hour lifetime expires.
mock.timers.enable({ apis: ["Date"], now: Date.parse(rulesCatalog.checkedAt) + 1000 });
after(() => mock.timers.reset());
import { adaptDeck, normalizeField, recommendArchetypes, supportedRecommendations } from "./meta-adaptation";
import { countCards, validateDeck } from "./decks";
import { parseMatchups, parseTournaments } from "./matchups";
import type { Archetype, Deck } from "./types";
import type { MatchupData } from "./adaptation-types";

const archetypes = snapshot.meta.archetypes as Archetype[];
const decks = snapshot.decks as Record<string, Deck[]>;
const data = matchupSnapshot as MatchupData;

test("relative field weights normalize, reject unknown/nonfinite/zero-only scenarios", () => {
  const field = normalizeField(archetypes, { "339": 100, "284": 50 });
  assert.ok(Math.abs(field.reduce((n, r) => n + r.weight, 0) - 100) < 1e-10);
  assert.ok(Math.abs(field.find(r => r.id === "339")!.weight - 100 * 2 / 3) < 1e-10);
  const invalids: Record<string, number>[] = [{}, { "339": -1 }, { "339": NaN }, { "339": Infinity }, { "unknown": 1 }, { "339": 101 }];
  for (const invalid of invalids) assert.throws(() => normalizeField(archetypes, invalid));
});

test("the whole expected field changes the recommendation, not just the first opponent", () => {
  const versusBox = recommendArchetypes(archetypes, normalizeField(archetypes, { "339": 100 }), data);
  const versusPult = recommendArchetypes(archetypes, normalizeField(archetypes, { "284": 100 }), data);
  assert.notEqual(versusBox[0].id, versusPult[0].id);
  assert.ok(versusBox[0].coverage >= 70);
});

test("missing matchup data is visible and neutral, never fabricated as a win", () => {
  const result = recommendArchetypes(archetypes, normalizeField(archetypes), { ...data, records: [] });
  assert.ok(result.every(r => Math.abs(r.score - 50) < 1e-8 && r.coverage === 0));
  assert.ok(result[0].matchups.every(r => r.historical === null && r.matches === 0));
});

test("unsupported high scores never appear in the top recommendations", () => {
  const ranking = recommendArchetypes(archetypes, normalizeField(archetypes), data);
  const unsupported = { ...ranking[0], id: "unsupported", score: 99, coverage: 69 };
  const result = supportedRecommendations([unsupported, ...ranking]);
  assert.ok(!result.some(r => r.id === "unsupported"));
  assert.ok(result.every(r => r.coverage >= 70));
});

test("matchups validate W/L/T and exclude unknown/no-show rows", () => {
  const rows = parseMatchups({ ok: true, message: { decks: [
    { id: "basic-box-m", wins: 3, losses: 2, ties: 1 },
    { id: "unknown", wins: 100, losses: 0, ties: 0 },
    { id: "n-zoroark", wins: -1, losses: 2, ties: 0 },
  ] } }, "284", "https://labs.limitlesstcg.com/source");
  assert.equal(rows.length, 1); assert.equal(rows[0].to, "339"); assert.equal(rows[0].wins, 3);
  assert.deepEqual(parseMatchups({ ok: false }, "284", "source"), []);
});

test("event discovery excludes unfinished, future and old tournaments", () => {
  const message = [
    { id: 1, completed: 1, city: "Recent", utc_start: "2026-11-20 12:00:00" },
    { id: 2, completed: 0, city: "Unfinished", utc_start: "2026-11-25 12:00:00" },
    { id: 3, completed: 1, city: "Old", utc_start: "2026-08-25 12:00:00" },
    { id: 4, completed: 1, city: "Future", utc_start: "2026-12-25 12:00:00" },
  ];
  const html = `<script data-sveltekit-fetched data-url="https://mew.limitlesstcg.com/labs/data/tcg/tournaments">${JSON.stringify({ body: JSON.stringify({ ok: true, message }) })}</script>`;
  assert.deepEqual(parseTournaments(html, Date.parse("2026-12-01T00:00:00Z")).map(e => e.name), ["Recent"]);
});

test("exact mirrors count paired games once, but same-family different variants do not", () => {
  const rows = parseMatchups({ ok: true, message: { decks: [
    { id: "dragapult-ex", wins: 5, losses: 5, ties: 0 },
    { id: "dragapult-dudunsparce", wins: 6, losses: 4, ties: 2 },
  ] } }, "284", "source");
  assert.equal(rows[0].wins + rows[0].losses + rows[0].ties, 10);
  assert.equal(rows[0].games, 5);
  assert.equal(rows[1].games, 12);
  const result = recommendArchetypes(archetypes, normalizeField(archetypes, { "284": 100 }), { ...data, records: [rows[0]] }).find(r => r.id === "284")!;
  assert.equal(result.coverage, 0); assert.equal(result.matchups[0].matches, 5);
  const mixed = recommendArchetypes(archetypes, normalizeField(archetypes, { "284": 100 }), { ...data, records: rows }).find(r => r.id === "284")!;
  assert.equal(mixed.matchups[0].matches, 17);
  assert.ok(Math.abs(mixed.matchups[0].historical! - (11 + 2 / 3) / 22 * 100) < 1e-10);
});

test("a heavy Basic Box field can introduce the full Dunsparce line into a base without it", () => {
  // Real published Dragapult sources, not synthetic cards. Repetition makes the
  // no-line source the consensus seed while preserving a documented donor.
  const noLine = adaptationFixture.base as Deck;
  assert.ok(noLine && !noLine.cards.some(c => c.name === "Dunsparce"));
  const donor = adaptationFixture.donor as Deck;
  const original = structuredClone(noLine.cards);
  const result = adaptDeck([noLine, noLine, noLine, noLine, donor], normalizeField(archetypes, { "339": 100 }));
  assert.equal(result.base.id, noLine.id);
  assert.deepEqual(result.changes[0]?.added.map(c => c.name), ["Dunsparce", "Dudunsparce ex"]);
  assert.equal(countCards(result.cards), 60); assert.deepEqual(validateDeck(result.cards), []);
  assert.equal(result.changes[0].source.id, donor.id);
  assert.deepEqual(noLine.cards, original);
});

test("without a same-archetype donor, a counter is not invented", () => {
  const source = decks["284"].find(d => !d.cards.some(c => c.name === "Dudunsparce ex"))!;
  const result = adaptDeck([source], normalizeField(archetypes, { "339": 100 }));
  assert.deepEqual(result.cards, source.cards); assert.equal(result.changes.length, 0);
  assert.ok(result.warnings.some(w => w.includes("sem doadora")));
});

test("adaptations stay at 60 with valid copy limits for every supported archetype and scenario", () => {
  const profiles = [undefined, ...archetypes.map(a => ({ [a.id]: 100 }))];
  for (const list of Object.values(decks)) for (const profile of profiles) {
    const result = adaptDeck(list, normalizeField(archetypes, profile));
    assert.equal(countCards(result.cards), 60); assert.deepEqual(validateDeck(result.cards), []);
    assert.ok(result.changes.length <= 2);
    for (const change of result.changes) {
      assert.equal(countCards(change.added), countCards(change.removed));
      assert.ok(list.some(d => d.id === change.source.id));
    }
  }
});
