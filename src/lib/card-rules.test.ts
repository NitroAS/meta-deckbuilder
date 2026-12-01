import test from "node:test";
import assert from "node:assert/strict";
import { validateDeck, exportDeck } from "./decks";
import { deckCacheControl, getCardRules, rulesMaxAge } from "./card-catalog";
import { enrichCards, parseCardRules, parseRuleNames } from "./card-catalog-server";
import { buildRulesCatalog, prepareSnapshot } from "./rules-snapshot";
import type { Card, CardRules } from "./types";

const checkedAt = "2026-11-30T12:00:00.000Z", now = Date.parse(checkedAt);
function card(name: string, quantity: number, overrides: Partial<CardRules> = {}): Card {
  const rules: CardRules = { name, category: "pokemon", basicPokemon: true, basicEnergy: false, standard: true, aceSpec: false, radiant: false, prismStar: false, checkedAt, ...overrides };
  return { id: name, name, quantity, category: rules.category, set: "TEST", number: "1", basicEnergy: false, image: "", rules };
}
const energy = (quantity: number) => card("Psychic Energy", quantity, { category: "energy", basicPokemon: false, basicEnergy: true });
test("ACE SPEC limits count copies, different names and special Energy together", () => {
  const stamp = card("Unfair Stamp", 2, { category: "trainer", basicPokemon: false, aceSpec: true });
  const neo = card("Neo Upper Energy", 1, { category: "energy", basicPokemon: false, aceSpec: true });
  assert.match(validateDeck([card("Basic", 1), stamp, energy(57)], now).join(), /ACE SPEC/);
  assert.match(validateDeck([card("Basic", 1), { ...stamp, quantity: 1 }, neo, energy(57)], now).join(), /ACE SPEC/);
  assert.deepEqual(validateDeck([card("Basic", 1), { ...stamp, quantity: 1 }, { ...neo, quantity: 0 }, energy(58)], now), []);
});
test("evolutions alone cannot start a game; Basic Pokémon is required", () => {
  assert.match(validateDeck([card("Evolution", 4, { basicPokemon: false }), energy(56)], now).join(), /Pokémon Básico/);
});
test("special-rule families and per-name Prism Star limit are enforced", () => {
  assert.match(validateDeck([card("Radiant A", 1, { radiant: true }), card("Radiant B", 1, { radiant: true }), energy(58)], now).join(), /Radiante/);
  assert.match(validateDeck([card("Prism", 2, { prismStar: true }), energy(58)], now).join(), /máximo de 1/);
});
test("Standard is checked per printing, allows verified reprints, rejects unknown/stale/mismatched metadata", () => {
  assert.deepEqual(validateDeck([card("Reprint", 1), energy(59)], now), []);
  assert.match(validateDeck([card("Rotated", 1, { standard: false }), energy(59)], now).join(), /Standard atual/);
  assert.match(validateDeck([{ ...card("Unknown", 1), rules: undefined }, energy(59)], now).join(), /não verificados/);
  assert.match(validateDeck([card("Old", 1), energy(59)], now + rulesMaxAge + 1).join(), /não verificados/);
  assert.equal(getCardRules({ ...card("Known", 1), name: "Invented" }, now), undefined);
});
test("user-controlled basicEnergy flag cannot exempt trainers or special Energy from copy rules", () => {
  const special = { ...card("Special", 5, { category: "energy", basicPokemon: false }), basicEnergy: true };
  assert.match(validateDeck([card("Basic", 1), special, energy(54)], now).join(), /Special: máximo de 4/);
});
test("exports cannot claim 60 for invalid lists, even outside the UI", () => {
  assert.throws(() => exportDeck([]), /Ajuste para 60/);
});
test("generated responses cannot remain edge-cached past metadata expiry", () => {
  const cards = [card("Basic", 1), energy(59)];
  assert.equal(deckCacheControl(cards, now), "public, s-maxage=3600, must-revalidate");
  assert.equal(deckCacheControl(cards, now + rulesMaxAge - 20000), "public, s-maxage=20, must-revalidate");
  assert.equal(deckCacheControl(cards, now + rulesMaxAge + 1), "no-store");
  assert.equal(deckCacheControl([], now), "no-store");
});
test("empty or unverified refreshes cannot prepare a replacement snapshot", () => {
  assert.throws(() => buildRulesCatalog([]), /vazio/);
  assert.throws(() => buildRulesCatalog([{ ...card("Unknown", 1), rules: undefined }], now), /não verificadas/);
  assert.throws(() => prepareSnapshot({ archetypes: [], fetchedAt: checkedAt, source: "", period: "", stale: false }, []), /incompleta/);
});
test("expired catalog entries refresh from exact-printing metadata before generation", async t => {
  const requested: string[] = [];
  const signals = new Set<AbortSignal>();
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(options.cache, "no-store", "a stale Next.js cache entry cannot renew checkedAt");
    signals.add(options.signal!);
    const query = new URL(url).searchParams.get("q")!;
    requested.push(query);
    const html = query.startsWith("is:") ? '<table class="card-list"><tr><td>SET</td><td>1</td><td>Other</td></tr></table>' : '<div class="card-profile"><span class="card-text-name"><a href="/cards/en/TEST/1">Refreshed</a></span><p class="card-text-type">Pokémon - Basic</p><div class="card-legality-item"><div><a href="/cards/en?q=format:standard">Standard</a></div><div>legal</div></div></div>';
    return new Response(html);
  });
  const [refreshed] = await enrichCards([card("Refreshed", 1, { checkedAt: new Date(Date.now() - 2 * rulesMaxAge).toISOString() })]);
  assert.ok(requested.includes("set:TEST n:1"));
  assert.equal(refreshed.rules?.standard, true);
  assert.equal(refreshed.rules?.basicPokemon, true);
  assert.ok(getCardRules(refreshed));
  assert.equal(signals.size, requested.length, "each request has its own deadline, not the entire refresh");
});
test("card database parsing distinguishes Basic Energy, evolutions, and international Standard from JP", () => {
  const labels = { aceSpec: new Set(["Stamp"]), radiant: new Set<string>(), prismStar: new Set<string>() };
  const profile = (set: string, number: string, name: string, type: string, status: string) => `<div class="card-profile"><span class="card-text-name"><a href="/cards/en/${set}/${number}">${name}</a></span><p class="card-text-type">${type}</p><div class="card-legality-item"><div><a href="/cards/en?q=format:standard">Standard</a></div><div>${status}</div></div><div class="card-legality-item"><div><a href="/cards/jp?q=format:standard-jp">Standard (JP)</a></div><div>legal</div></div></div>`;
  const parsed = parseCardRules(profile("TEST", "1", "Stamp", "Trainer - Item", "legal") + profile("TEST", "2", "Energy", "Energy - Basic Energy", "legal") + profile("TEST", "3", "Evolution", "Pokémon - Stage 1 - Evolves from Basic", "not legal") + profile("TEST", "4", "Basic", "Pokémon - Basic", "legal"), labels, checkedAt);
  assert.equal(parsed.get("TEST-1")?.aceSpec, true);
  assert.equal(parsed.get("TEST-2")?.basicEnergy, true);
  assert.equal(parsed.get("TEST-3")?.basicPokemon, false);
  assert.equal(parsed.get("TEST-3")?.standard, false);
  assert.equal(parsed.get("TEST-4")?.basicPokemon, true);
  assert.equal(parseCardRules("HTML drift", labels, checkedAt).size, 0);
  assert.deepEqual([...parseRuleNames('<table class="card-list"><tr><td>A</td><td>1</td><td>Stamp</td></tr></table>')], ["Stamp"]);
});
test("an expired overall deadline aborts metadata refresh instead of renewing stale rules", async t => {
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    assert.equal(options.signal?.aborted, true);
    throw options.signal!.reason;
  });
  await assert.rejects(enrichCards([{ ...card("Expired", 1), rules: undefined }], AbortSignal.abort()), /abort/i);
});
