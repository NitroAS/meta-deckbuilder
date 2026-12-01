import type { Card, Generated, Meta, Source } from "./types";
import type { Adaptation } from "./adaptation-types";

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object";
const date = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
const strings = (value: Record<string, unknown>, keys: string[]) => keys.every(key => typeof value[key] === "string");
const integer = (value: unknown): value is number => Number.isSafeInteger(value);

export function isCard(value: unknown): value is Card {
  return record(value) && strings(value, ["id", "name", "set", "number", "image"]) &&
    ["pokemon", "trainer", "energy"].includes(String(value.category)) &&
    integer(value.quantity) && value.quantity >= 0 && value.quantity <= 60 && typeof value.basicEnergy === "boolean";
}
function isSource(value: unknown): value is Source {
  return record(value) && strings(value, ["id", "player", "event", "url"]) && date(value.date) && integer(value.place) && value.place > 0;
}
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const stringArray = (value: unknown) => Array.isArray(value) && value.every(v => typeof v === "string");
const field = (value: unknown) => record(value) && strings(value, ["id", "name"]) && finite(value.weight) && value.weight >= 0;
const recommendation = (value: unknown) => record(value) && strings(value, ["id", "name"]) && finite(value.score) && finite(value.coverage) && Array.isArray(value.matchups) && value.matchups.every(m => record(m) && field(m) && finite(m.matches) && m.matches >= 0 && (m.historical === null || finite(m.historical)) && finite(m.adjusted) && stringArray(m.sources));
const cards = (value: unknown) => Array.isArray(value) && value.every(isCard);
const synthesis = (value: unknown) => record(value) && ["tech", "rebuild"].includes(String(value.strategy)) && ["restructured", "refined", "teched", "unchanged"].includes(String(value.outcome)) && typeof value.novel === "boolean" && integer(value.changedCopies) && value.changedCopies >= 0 && value.changedCopies <= 60 && cards(value.preserved) &&
  (value.structure === undefined || (record(value.structure) && isSource(value.structure.source) && cards(value.structure.pokemon) && cards(value.structure.energy) && Array.isArray(value.structure.reasons) && value.structure.reasons.every(r => record(r) && strings(r, ["name", "reason", "cardSource"]))));
export function isAdaptation(value: unknown): value is Adaptation {
  return record(value) && strings(value, ["archetypeId", "archetypeName"]) && typeof value.automatic === "boolean" &&
    Array.isArray(value.field) && value.field.every(field) && Array.isArray(value.recommendations) && value.recommendations.every(recommendation) && recommendation(value.assessment) &&
    (value.synthesis === undefined || synthesis(value.synthesis)) &&
    Array.isArray(value.changes) && value.changes.every(c => record(c) && strings(c, ["name", "reason", "cardSource"]) && (c.kind === undefined || ["tech", "structure", "consistency"].includes(String(c.kind))) && stringArray(c.targets) && Array.isArray(c.added) && c.added.every(isCard) && Array.isArray(c.removed) && c.removed.every(isCard) && isSource(c.source)) &&
    Array.isArray(value.retained) && value.retained.every(c => record(c) && strings(c, ["name", "reason"])) && stringArray(value.warnings) &&
    isSource(value.base) && Array.isArray(value.baseCards) && value.baseCards.every(isCard) && date(value.matchupsFetchedAt) && typeof value.matchupsStale === "boolean" &&
    Array.isArray(value.events) && value.events.every(e => record(e) && strings(e, ["id", "name"]) && date(e.date));
}
export function isGenerated(value: unknown): value is Generated {
  return record(value) && record(value.deck) && Array.isArray(value.deck.cards) && value.deck.cards.length > 0 && value.deck.cards.every(isCard) && isSource(value.deck) &&
    ["consensus", "competitive", "explore"].includes(String(value.mode)) && date(value.fetchedAt) && typeof value.stale === "boolean" &&
    integer(value.sampleSize) && value.sampleSize > 0 && integer(value.uniqueLists) && value.uniqueLists > 0 && Array.isArray(value.alternatives) && value.alternatives.every(isSource) && (value.adaptation === undefined || isAdaptation(value.adaptation));
}
export function isMeta(value: unknown): value is Meta {
  return record(value) && date(value.fetchedAt) && strings(value, ["source", "period"]) && typeof value.stale === "boolean" &&
    Array.isArray(value.archetypes) && value.archetypes.length > 0 && value.archetypes.every(a => record(a) && strings(a, ["id", "name"]) && integer(a.rank) &&
      typeof a.points === "number" && Number.isFinite(a.points) && typeof a.share === "number" && Number.isFinite(a.share) && Array.isArray(a.sprites) && a.sprites.every(s => typeof s === "string"));
}

export async function requestJson<T>(url: string, valid: (value: unknown) => value is T, { signal, timeout = 35000, ...init }: { signal?: AbortSignal; timeout?: number } & Omit<RequestInit, "signal"> = {}): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const value: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new Error(record(value) && typeof value.error === "string" ? value.error : "O serviço está indisponível. Tente novamente em instantes.");
    if (!valid(value)) throw new Error("O serviço retornou uma resposta incompleta. Tente novamente.");
    return value;
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Cancelado", "AbortError");
    if (timedOut) throw new Error("A consulta demorou demais. Tente novamente ou escolha outro arquétipo.");
    if (error instanceof TypeError) throw new Error("Não foi possível conectar. Verifique sua conexão e tente novamente.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
