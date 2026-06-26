import { keccak256 as ethersKeccak256, toUtf8Bytes, concat as ethersConcat } from "ethers";
import { createHash } from "crypto";

export type SupportedHashAlgorithm = "keccak-256" | "sha-256";

let currentAlgorithm: SupportedHashAlgorithm = "keccak-256";

export function setHashAlgorithm(algo: SupportedHashAlgorithm): void {
  currentAlgorithm = algo;
}

export function getHashAlgorithm(): SupportedHashAlgorithm {
  return currentAlgorithm;
}

function sortKeys(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }

  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    sorted[key] = sortKeys((value as Record<string, unknown>)[key]);
  }
  return sorted;
}

export function deterministicStringify(payload: unknown): string {
  return JSON.stringify(sortKeys(payload));
}

/**
 * Hash a UTF-8 string with the configured algorithm.
 */
export function hashUtf8(text: string): string {
  if (currentAlgorithm === "sha-256") {
    return "0x" + createHash("sha256").update(text, "utf-8").digest("hex");
  }
  return ethersKeccak256(toUtf8Bytes(text));
}

/**
 * Hash the concatenation of two hex hashes (Merkle tree nodes).
 */
export function hashPair(left: string, right: string): string {
  if (currentAlgorithm === "sha-256") {
    const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
    const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
    return "0x" + createHash("sha256").update(Buffer.concat([leftBuf, rightBuf])).digest("hex");
  }
  return ethersKeccak256(ethersConcat([left, right]));
}

/**
 * Compute data_hash = hash(entry_id + deterministicStringify(payload)).
 * The entry_id acts as a nonce, ensuring two entries with the same payload
 * produce different hashes (and therefore different Merkle roots).
 */
export function computeHash(entryId: string, payload: unknown): string {
  const canonical = deterministicStringify(payload);
  return hashUtf8(entryId + canonical);
}

/** Hash raw bytes with a specific algorithm. */
export function hashBytesWithAlgo(data: Uint8Array, algo: SupportedHashAlgorithm): string {
  if (algo === "sha-256") {
    return "0x" + createHash("sha256").update(data).digest("hex");
  }
  return ethersKeccak256(data);
}

/** Hash raw bytes (e.g. a proof file's content) with the active algorithm. */
export function hashBytes(data: Uint8Array): string {
  return hashBytesWithAlgo(data, currentAlgorithm);
}

/**
 * Descriptor for proof files — describes which hash formulas were used.
 */
export function getAlgorithmDescriptor() {
  const fn = currentAlgorithm === "sha-256" ? "sha256" : "keccak256";
  return {
    data_hash: `${fn}(UTF8(entry_id + deterministicStringify(payload)))`,
    deterministicStringify: "JSON.stringify with recursive alphabetical key sorting",
    tree_nodes: `${fn}(concat(left_bytes, right_bytes))`,
  };
}
