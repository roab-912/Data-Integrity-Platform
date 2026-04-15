import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { deterministicStringify, computeHash } from "../shared/hash";

describe("deterministicStringify", () => {
  it("should sort top-level keys", () => {
    const a = deterministicStringify({ b: 1, a: 2 });
    const b = deterministicStringify({ a: 2, b: 1 });
    assert.equal(a, b);
    assert.equal(a, '{"a":2,"b":1}');
  });

  it("should sort nested object keys recursively", () => {
    const result = deterministicStringify({
      z: { b: 1, a: 2 },
      a: { d: 3, c: 4 },
    });
    assert.equal(result, '{"a":{"c":4,"d":3},"z":{"a":2,"b":1}}');
  });

  it("should preserve array order", () => {
    const result = deterministicStringify({ arr: [3, 1, 2] });
    assert.equal(result, '{"arr":[3,1,2]}');
  });

  it("should sort keys inside array objects", () => {
    const result = deterministicStringify({ arr: [{ b: 1, a: 2 }] });
    assert.equal(result, '{"arr":[{"a":2,"b":1}]}');
  });

  it("should handle null values", () => {
    const result = deterministicStringify({ a: null, b: 1 });
    assert.equal(result, '{"a":null,"b":1}');
  });

  it("should handle empty objects", () => {
    assert.equal(deterministicStringify({}), "{}");
  });

  it("should handle primitive values", () => {
    assert.equal(deterministicStringify("hello"), '"hello"');
    assert.equal(deterministicStringify(42), "42");
    assert.equal(deterministicStringify(null), "null");
    assert.equal(deterministicStringify(true), "true");
  });
});

describe("computeHash", () => {
  it("should return a 0x-prefixed 66-char hex string", () => {
    const hash = computeHash("entry-1", { test: "data" });
    assert.match(hash, /^0x[0-9a-f]{64}$/);
    assert.equal(hash.length, 66);
  });

  it("should produce the same hash regardless of key order", () => {
    const hash1 = computeHash("entry-1", { a: 1, b: 2, c: 3 });
    const hash2 = computeHash("entry-1", { c: 3, a: 1, b: 2 });
    assert.equal(hash1, hash2);
  });

  it("should produce different hashes for different payloads", () => {
    const hash1 = computeHash("entry-1", { a: 1 });
    const hash2 = computeHash("entry-1", { a: 2 });
    assert.notEqual(hash1, hash2);
  });

  it("should produce different hashes for same payload with different entry IDs", () => {
    const hash1 = computeHash("entry-1", { a: 1 });
    const hash2 = computeHash("entry-2", { a: 1 });
    assert.notEqual(hash1, hash2);
  });
});
