import { keccak256, toUtf8Bytes } from "ethers";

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
 * Compute data_hash = keccak256(entry_id + deterministicStringify(payload)).
 * The entry_id acts as a nonce, ensuring two entries with the same payload
 * produce different hashes (and therefore different Merkle roots).
 */
export function computeHash(entryId: string, payload: unknown): string {
  const canonical = deterministicStringify(payload);
  return keccak256(toUtf8Bytes(entryId + canonical));
}
