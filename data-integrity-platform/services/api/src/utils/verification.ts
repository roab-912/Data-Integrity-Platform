import { keccak256, toUtf8Bytes, concat } from "ethers";
import { createHash } from "crypto";
import { deterministicStringify } from "../shared/hash";

export function hashPairWithAlgo(
  left: string,
  right: string,
  algo: "keccak-256" | "sha-256",
): string {
  if (algo === "sha-256") {
    const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
    const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
    return (
      "0x" +
      createHash("sha256")
        .update(Buffer.concat([leftBuf, rightBuf]))
        .digest("hex")
    );
  }
  return keccak256(concat([left, right]));
}

export function detectAlgoFromProof(
  proof: Record<string, unknown>,
): "keccak-256" | "sha-256" {
  const hashAlgo = proof.hash_algorithm as { data_hash?: string } | undefined;
  if (hashAlgo?.data_hash?.includes("sha256")) return "sha-256";

  const tree = proof.tree as { config?: { hash_function?: string } } | undefined;
  if (tree?.config?.hash_function === "sha-256") return "sha-256";

  return "keccak-256";
}

export function recalculateDataHash(
  entryId: string,
  payload: unknown,
  algo: "keccak-256" | "sha-256",
): string {
  const canonical = deterministicStringify(payload);
  const input = entryId + canonical;
  if (algo === "sha-256") {
    return "0x" + createHash("sha256").update(input, "utf-8").digest("hex");
  }
  return keccak256(toUtf8Bytes(input));
}

export function rebuildRootFromProof(
  leaf: string,
  siblings: Array<{ hash: string; position: "left" | "right" }>,
  algo: "keccak-256" | "sha-256",
): string {
  let current = leaf;
  for (const sibling of siblings) {
    if (sibling.position === "right") {
      current = hashPairWithAlgo(current, sibling.hash, algo);
    } else {
      current = hashPairWithAlgo(sibling.hash, current, algo);
    }
  }
  return current;
}
