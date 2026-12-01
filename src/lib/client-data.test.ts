import test from "node:test";
import assert from "node:assert/strict";
import snapshot from "../data/snapshot.json";
import { isGenerated, isMeta, normalizeSearch, requestJson } from "./client-data";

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
