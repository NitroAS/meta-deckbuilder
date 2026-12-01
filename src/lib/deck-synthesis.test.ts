import { after, mock, test } from "node:test";
import assert from "node:assert/strict";
import snapshot from "../data/snapshot.json";
import rulesCatalog from "../data/card-rules.json";
import matchupData from "../data/matchups-snapshot.json";
import { cardDifference, composition, synthesizeDeck } from "./deck-synthesis";
import { normalizeField, recommendArchetypes } from "./meta-adaptation";
import { presetWeights } from "./field-presets";
import { countCards, exportDeck, validateDeck } from "./decks";
import { isGenerated } from "./client-data";
import type { Card, Deck } from "./types";

mock.timers.enable({ apis: ["Date"], now: Date.parse(rulesCatalog.checkedAt) + 1000 });
after(() => mock.timers.reset());
const decks = snapshot.decks as Record<string, Deck[]>;
const fieldFor = (id: string) => normalizeField(snapshot.meta.archetypes, { [id]: 100 });
const signature = (cards: Card[]) => cards.map(c => [c.id, c.quantity]).sort();

test("heavy Basic Box builds a novel complete Dunsparce package, not just the published donor", () => {
  const original = structuredClone(decks["284"]);
  const result = synthesizeDeck(decks["284"], fieldFor("339"));
  assert.equal(result.synthesis.outcome, "restructured");
  assert.equal(result.synthesis.novel, true);
  assert.ok(result.synthesis.changedCopies >= 3);
  assert.ok(result.cards.some(c => c.name === "Dudunsparce ex"));
  assert.ok(result.synthesis.structure?.reasons.some(r => r.name === "Dudunsparce ex"));
  assert.ok(!decks["284"].some(d => composition(d.cards) === composition(result.cards)));
  assert.equal(countCards(result.cards), 60);
  assert.deepEqual(validateDeck(result.cards), []);
  // Both cited sources run three Boss's Orders; balancing a smaller flexible
  // budget must not invent a two-copy count outside their observed interval.
  assert.equal(countCards(result.cards.filter(c => c.name === "Boss's Orders")), 3);
  assert.deepEqual(decks["284"], original);
  assert.match(exportDeck(result.cards), /Total Cards: 60/);
});

test("changing the field changes the structural package, not only the report text", () => {
  const box = synthesizeDeck(decks["284"], fieldFor("339"));
  const pult = synthesizeDeck(decks["284"], fieldFor("284"));
  assert.equal(pult.synthesis.outcome, "restructured");
  assert.notEqual(box.synthesis.structure?.source.id, pult.synthesis.structure?.source.id);
  assert.notEqual(composition(box.cards), composition(pult.cards));
  assert.ok(pult.cards.some(c => c.name === "Dusknoir"));
  assert.ok(pult.cards.some(c => c.name === "Duskull"));
  assert.ok(pult.cards.some(c => c.name === "Dusclops"));
});

test("real 60-percent UI presets differ even when the live sample omits the Dusknoir variant", () => {
  const lists = decks["284"].filter(d => !d.cards.some(c => c.name === "Dusknoir"));
  const boxWeights = presetWeights(snapshot.meta.archetypes, "339");
  const pultWeights = presetWeights(snapshot.meta.archetypes, "284");
  assert.equal(boxWeights["339"], 60);
  assert.equal(pultWeights["284"], 60);
  const box = synthesizeDeck(lists, normalizeField(snapshot.meta.archetypes, boxWeights));
  const pult = synthesizeDeck(lists, normalizeField(snapshot.meta.archetypes, pultWeights));
  assert.notEqual(composition(box.cards), composition(pult.cards));
  assert.equal(box.synthesis.outcome, "restructured");
  assert.equal(pult.synthesis.outcome, "refined");
  assert.equal(pult.synthesis.novel, true);
  assert.equal(pult.synthesis.structure?.source.id, pult.base.id);
  assert.ok(pult.synthesis.structure?.reasons.some(r => r.name === "Munkidori"));
  assert.equal(pult.cards.some(c => c.name === "Dudunsparce ex"), false);
  assert.deepEqual(signature(pult.cards.filter(c => c.category !== "trainer")), signature(pult.base.cards.filter(c => c.category !== "trainer")));
});

test("every restructure preserves the donor's exact Pokemon/energy package and non-flex Trainers", () => {
  let restructures = 0;
  const profiles: (Record<string, number> | undefined)[] = [undefined, { "339": 100 }, { "284": 100 }];
  for (const lists of Object.values(decks)) for (const profile of profiles) {
    const field = normalizeField(snapshot.meta.archetypes, profile);
    const result = synthesizeDeck(lists, field);
    assert.equal(countCards(result.cards), 60);
    assert.deepEqual(validateDeck(result.cards), []);
    assert.equal(result.synthesis.novel, !lists.some(d => composition(d.cards) === composition(result.cards)));
    for (const card of result.cards) assert.ok(lists.some(d => d.cards.some(c => c.id === card.id)), `Unattested ${card.id}`);
    for (const change of result.changes) assert.equal(countCards(change.added), countCards(change.removed));
    const structure = result.synthesis.structure;
    if (!structure) continue;
    restructures++;
    const donor = lists.find(d => d.id === structure.source.id)!;
    const anchor = lists.find(d => d.id === result.changes.at(-1)!.source.id)!;
    assert.deepEqual(signature(result.cards.filter(c => c.category !== "trainer")), signature(donor.cards.filter(c => c.category !== "trainer")));
    assert.deepEqual(signature([...structure.pokemon, ...structure.energy]), signature(donor.cards.filter(c => c.category !== "trainer")));
    const flexible = new Set(["Boss's Orders", "Counter Catcher", "Crushing Hammer", "Enhanced Hammer", "Special Red Card", "Switch", "Pokégear 3.0", "Pokémon Catcher", "Hand Trimmer"]);
    assert.deepEqual(signature(result.cards.filter(c => c.category === "trainer" && !flexible.has(c.name))), signature(donor.cards.filter(c => c.category === "trainer" && !flexible.has(c.name))));
    const qty = (cards: Card[], name: string) => countCards(cards.filter(c => c.name === name));
    for (const name of new Set([...donor.cards, ...anchor.cards].filter(c => c.category === "trainer").map(c => c.name))) {
      const actual = qty(result.cards, name);
      assert.ok(actual >= Math.min(qty(donor.cards, name), qty(anchor.cards, name)), `${name} below both sources`);
      assert.ok(actual <= Math.max(qty(donor.cards, name), qty(anchor.cards, name)), `${name} above both sources`);
    }
  }
  assert.ok(restructures >= 5, `Only ${restructures} restructures exercised`);
});

test("the two successive change panels reconcile exactly to the final 60-card composition", () => {
  const result = synthesizeDeck(decks["284"], fieldFor("339"));
  let cards = structuredClone(result.base.cards);
  for (const change of result.changes) {
    cards = cardDifference(change.removed, cards);
    cards.push(...change.added);
    assert.equal(countCards(cards), 60);
  }
  assert.equal(composition(cards), composition(result.cards));
});

test("reprints and duplicate printing rows cannot fabricate novelty", () => {
  const card = decks["284"][0].cards.find(c => c.quantity >= 2)!;
  const split = [{ ...card, quantity: 1 }, { ...card, id: "alternate-art", quantity: card.quantity - 1 }];
  assert.equal(composition([card]), composition(split));
  assert.deepEqual(cardDifference([card], split), []);
});

test("a single source cannot be passed off as a new deck, and conservative mode remains available", () => {
  const source = decks["284"].find(d => !d.cards.some(c => c.name === "Dudunsparce ex"))!;
  const unchanged = synthesizeDeck([source], fieldFor("339"));
  assert.equal(unchanged.synthesis.novel, false);
  assert.equal(unchanged.synthesis.outcome, "unchanged");
  assert.equal(composition(unchanged.cards), composition(source.cards));
  assert.ok(unchanged.warnings.some(w => w.includes("não é uma lista nova")));
  const tech = synthesizeDeck(decks["284"], fieldFor("339"), "tech");
  assert.equal(tech.synthesis.strategy, "tech");
  assert.equal(tech.synthesis.outcome, "teched");
  assert.ok(tech.synthesis.changedCopies <= 4);
  assert.equal(tech.synthesis.structure, undefined);
});

test("new synthesis metadata survives save/reopen guards; malformed structures fail closed", () => {
  const field = fieldFor("339");
  const result = synthesizeDeck(decks["284"], field);
  const recommendations = recommendArchetypes(snapshot.meta.archetypes, field, matchupData);
  const value = { deck: { ...result.base, cards: result.cards }, mode: "consensus", sampleSize: 8, uniqueLists: 8, fetchedAt: snapshot.meta.fetchedAt, stale: false, alternatives: [], adaptation: { archetypeId: "284", archetypeName: "Dragapult ex", automatic: false, field, recommendations, assessment: recommendations.find(r => r.id === "284"), changes: result.changes, retained: result.retained, warnings: result.warnings, synthesis: result.synthesis, base: result.base, baseCards: result.base.cards, matchupsFetchedAt: matchupData.fetchedAt, matchupsStale: false, events: matchupData.events } };
  assert.equal(isGenerated(JSON.parse(JSON.stringify(value))), true);
  assert.equal(isGenerated({ ...value, adaptation: { ...value.adaptation, synthesis: { ...result.synthesis, structure: { source: null } } } }), false);
  assert.equal(isGenerated({ ...value, adaptation: { ...value.adaptation, synthesis: { ...result.synthesis, changedCopies: -1 } } }), false);
});
