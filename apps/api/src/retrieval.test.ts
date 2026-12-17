import assert from "node:assert/strict";
import test from "node:test";
import { chunkText, cosine, lexicalScore } from "./retrieval.js";

test("chunkText returns no empty chunks", () => {
  assert.deepEqual(chunkText("   "), []);
  assert.deepEqual(chunkText("one two three"), ["one two three"]);
});

test("chunkText applies the requested overlap", () => {
  const chunks = chunkText("one two three four five six seven eight nine", 5, 2);
  assert.deepEqual(chunks, ["one two three four five", "four five six seven eight", "seven eight nine"]);
});

test("cosine ranks identical vectors at one and rejects zero vectors", () => {
  assert.ok(Math.abs(cosine([1, 0, 1], [1, 0, 1]) - 1) < 1e-12);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([0, 0], [1, 1]), 0);
});

test("cosine rejects vectors with different embedding dimensions", () => {
  assert.equal(cosine([1, 0, 1], [1, 0]), 0);
});

test("lexicalScore normalizes distinct query terms and ignores short words", () => {
  assert.equal(lexicalScore("request mentor feedback", "Request mentor feedback before class."), 1);
  assert.equal(lexicalScore("request mentor feedback", "Request a mentor follow-up."), 2 / 3);
  assert.equal(lexicalScore("a to be", "ordinary text"), 0);
});
