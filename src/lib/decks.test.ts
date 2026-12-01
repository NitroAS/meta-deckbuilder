import test from "node:test";
import assert from "node:assert/strict";
import { parseCards, parseMeta, parseResults } from "./limitless";
import { countCards, exportDeck, rankDecks, validateDeck } from "./decks";
import type { Card, Deck } from "./types";
import snapshot from "../data/snapshot.json";
import catalog from "../data/card-rules.json";
import { importName } from "./card-catalog";

const verifiedAt = Date.parse(catalog.checkedAt);

test("every bundled list has exactly 60 cards, source attribution and valid copy counts", () => {
  assert.equal(snapshot.meta.archetypes.length, 16);
  for (const lists of Object.values(snapshot.decks)) {
    assert.ok(lists.length > 0);
    for (const deck of lists) {
      assert.equal(countCards(deck.cards as Card[]), 60, deck.url);
      assert.deepEqual(validateDeck(deck.cards as Card[], verifiedAt), [], deck.url);
      assert.match(deck.url, /^https:\/\/limitlesstcg.com\/decks\/list\/\d+$/);
      assert.ok(deck.player && deck.event && deck.date);
    }
  }
});
test("results parser excludes Japanese Standard and missing decklists", () => {
  const heading = '<tr><th class="sub-heading">20th November 2026 - LAIC São Paulo</th></tr>';
  const row = (format: string, id: string) => `<tr><td><img class="format" alt="${format}"></td><td>3rd</td><td></td><td><a href="/players/1">A &amp; B</a></td><td><a href="/decks/list/${id}"></a></td></tr>`;
  const data = parseResults(`<table class="data-table">${heading}${row("standard-jp", "1")}${row("standard", "2")}</table>`);
  assert.equal(data.length, 1);
  assert.equal(data[0].id, "2"); assert.equal(data[0].date, "2026-11-20"); assert.equal(data[0].player, "A & B");
});
test("HTML drift cannot silently become a fake ranking or a valid deck", () => {
  assert.deepEqual(parseMeta("<html>temporarily unavailable</html>"), []);
  assert.deepEqual(parseCards("<html>temporarily unavailable</html>"), []);
  assert.ok(validateDeck(parseCards("<html>temporarily unavailable</html>")).length > 0);
});
test("copy rule applies by name across different printings; basic energy is exempt", () => {
  const allCards = Object.values(snapshot.decks).flat().flatMap(d => d.cards) as Card[];
  const applins = [...new Map(allCards.filter(c => c.name === "Applin").map(c => [c.id, c])).values()];
  const energy = allCards.find(c => c.basicEnergy)!;
  const cards = [{ ...applins[0], quantity: 3 }, { ...applins[1], quantity: 2 }, { ...energy, quantity: 55 }];
  assert.match(validateDeck(cards, verifiedAt).join(), /Applin: máximo de 4/);
  assert.ok(!validateDeck(cards, verifiedAt).some(i => i.includes(energy.name)));
});
test("generation always selects an unchanged proven list and competitive mode respects placement", () => {
  for (const lists of Object.values(snapshot.decks)) {
    for (const mode of ["consensus", "competitive", "explore"] as const) {
      const ranked = rankDecks(lists as Deck[], mode, verifiedAt);
      assert.ok(ranked.length > 0);
      assert.ok(lists.some(d => JSON.stringify(d) === JSON.stringify(ranked[0])));
      if (mode === "competitive") assert.equal(ranked[0].place, Math.min(...lists.map(d => d.place)));
    }
  }
});
test("export groups every card with English import headers and set/number", () => {
  const deck = Object.values(snapshot.decks)[0][0];
  const text = exportDeck(deck.cards as Card[], verifiedAt);
  assert.match(text, /^Pokémon: \d+/); assert.match(text, /\nTrainer: \d+/); assert.match(text, /\nEnergy: \d+/);
  assert.equal(text.split("\n").filter(line => /^\d+ /.test(line)).reduce((n, line) => n + parseInt(line), 0), 60);
  for (const card of deck.cards) assert.ok(text.includes(`${card.quantity} ${importName(card.name, card.basicEnergy)} ${card.set === "SVP" ? "PR-SV" : card.set} ${card.number}`));
});

test("Scarlet and Violet promo printings export with the TCG Live promo code", () => {
  const deck = Object.values(snapshot.decks).flat().find(d => d.cards.some(c => c.set === "SVP"))!;
  const card = deck.cards.find(c => c.set === "SVP")!;
  assert.ok(exportDeck(deck.cards as Card[], verifiedAt).includes(`${card.quantity} ${card.name} PR-SV ${card.number}`));
  assert.equal(card.set, "SVP");
});
