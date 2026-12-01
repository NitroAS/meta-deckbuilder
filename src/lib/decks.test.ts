import test from "node:test";
import assert from "node:assert/strict";
import { parseCards, parseMeta, parseResults } from "./limitless";
import { countCards, exportDeck, rankDecks, validateDeck } from "./decks";
import type { Card, Deck } from "./types";
import snapshot from "../data/snapshot.json";

test("every bundled list has exactly 60 cards, source attribution and valid copy counts", () => {
  assert.equal(snapshot.meta.archetypes.length, 16);
  for (const lists of Object.values(snapshot.decks)) {
    assert.ok(lists.length > 0);
    for (const deck of lists) {
      assert.equal(countCards(deck.cards as Card[]), 60, deck.url);
      assert.deepEqual(validateDeck(deck.cards as Card[]), [], deck.url);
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
  const template = Object.values(snapshot.decks)[0][0].cards[0] as Card;
  const cards: Card[] = [{ ...template, name: "Example", quantity: 3 }, { ...template, id: "other", name: "Example", quantity: 2 }, { ...template, name: "Basic Psychic Energy", category: "energy", quantity: 55, basicEnergy: true }];
  assert.match(validateDeck(cards).join(), /Example: máximo de 4/);
  assert.ok(!validateDeck(cards).some(i => i.includes("Basic Psychic")));
});
test("generation always selects an unchanged proven list and competitive mode respects placement", () => {
  for (const lists of Object.values(snapshot.decks)) {
    for (const mode of ["consensus", "competitive", "explore"] as const) {
      const ranked = rankDecks(lists as Deck[], mode);
      assert.ok(ranked.length > 0);
      assert.ok(lists.some(d => JSON.stringify(d) === JSON.stringify(ranked[0])));
      if (mode === "competitive") assert.equal(ranked[0].place, Math.min(...lists.map(d => d.place)));
    }
  }
});
test("export groups every card with English import headers and set/number", () => {
  const deck = Object.values(snapshot.decks)[0][0];
  const text = exportDeck(deck.cards as Card[]);
  assert.match(text, /^Pokémon: \d+/); assert.match(text, /\nTrainer: \d+/); assert.match(text, /\nEnergy: \d+/);
  assert.equal(text.split("\n").filter(line => /^\d+ /.test(line)).reduce((n, line) => n + parseInt(line), 0), 60);
  for (const card of deck.cards) assert.ok(text.includes(`${card.quantity} ${card.name} ${card.set === "SVP" ? "PR-SV" : card.set} ${card.number}`));
});

test("Scarlet and Violet promo printings export with the TCG Live promo code", () => {
  const card = { ...Object.values(snapshot.decks)[0][0].cards[0], set: "SVP", number: "85", quantity: 1 } as Card;
  assert.ok(exportDeck([card]).includes(`1 ${card.name} PR-SV 85`));
  assert.equal(card.set, "SVP");
});
