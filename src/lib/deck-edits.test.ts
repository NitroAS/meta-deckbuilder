import assert from "node:assert/strict";
import { test } from "node:test";
import fixture from "../data/adaptation-fixture.json";
import { hasDeckEdits } from "./deck-edits";
import type { Card } from "./types";

test("an untouched or restored adapted list reopens without false edited attribution", () => {
  const original = fixture.donor.cards as Card[];
  const reopened = JSON.parse(JSON.stringify(original)) as Card[];
  assert.equal(hasDeckEdits(reopened, original), false);
  assert.equal(hasDeckEdits([...reopened].reverse(), original), false);
  reopened[0].quantity--;
  assert.equal(hasDeckEdits(reopened, original), true);
  assert.equal(hasDeckEdits(original.map(c => ({ ...c })), original), false);
});
