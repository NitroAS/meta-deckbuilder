import test from "node:test";
import assert from "node:assert/strict";
import { selectSources } from "./limitless";
import type { Source } from "./types";

const now = Date.parse("2026-12-01T12:00:00Z");
const result = (id: string, place: number, date = "2026-11-20", player = "Player"): Source => ({
  id, place, date, player, event: "Regional", url: `https://limitlesstcg.com/decks/list/${id}`,
});

test("shared Dragapult list retains Calvin's winning result, not Makani's newer fourth place", () => {
  const selected = selectSources([
    result("31361", 3),
    result("29678", 4, "2026-11-20", "Makani Tran"),
    result("29678", 8),
    result("29678", 1, "2026-11-14", "Calvin Connor"),
  ], now);
  assert.equal(selected[0].id, "29678");
  assert.equal(selected[0].player, "Calvin Connor");
  assert.equal(selected[0].date, "2026-11-14");
  assert.equal(selected[0].place, 1);
  assert.equal(selected.length, 2);
});

test("eight-list cap cannot hide an older, stronger Basic Box result", () => {
  const recent = Array.from({ length: 12 }, (_, i) => result(String(i), 12 + i));
  const selected = selectSources([...recent, result("31282", 6, "2026-11-14", "Juan Jose Madrigal")], now);
  assert.equal(selected.length, 8);
  assert.equal(selected[0].id, "31282");
  assert.deepEqual(selected.map(s => s.place), [6, 12, 13, 14, 15, 16, 17, 18]);
});

test("ties use the newest result and sampling excludes invalid, future and out-of-window results", () => {
  const selected = selectSources([
    result("shared", 1, "2026-11-14", "Older"),
    result("shared", 1, "2026-11-20", "Newer"),
    result("boundary", 2, "2026-11-02"),
    result("old", 1, "2026-11-01"),
    result("future", 1, "2026-12-02"),
    result("invalid-date", 1, "unknown"),
    result("invalid-place", NaN),
    result("zero-place", 0),
  ], now);
  assert.deepEqual(selected.map(s => [s.id, s.player]), [["shared", "Newer"], ["boundary", "Player"]]);
});
