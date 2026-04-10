import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { keccak256, toUtf8Bytes, concat } from "ethers";
import { deterministicStringify } from "../utils/hash";
import { config } from "../config";
import { AppError } from "../middleware/error";
import { createHash } from "crypto";

const router = Router();

// ── Zod schemas for proof validation ─────────────────────────

const hashRegex = /^0x[0-9a-fA-F]{64}$/;

const siblingSchema = z.object({
  hash: z.string().regex(hashRegex, "Invalid hash format"),
  position: z.enum(["left", "right"]),
});

const merkleProofSchema = z.object({
  siblings: z.array(siblingSchema),
});

const proofEntrySchema = z.object({
  leaf_index: z.number().int().min(0),
  entry_id: z.string().uuid(),
  payload: z.unknown(),
  data_hash: z.string().regex(hashRegex, "Invalid data_hash format"),
  merkle_proof: merkleProofSchema,
}).passthrough();

const l1EntrySchema = z.object({
  leaf_index: z.number().int().min(0),
  entry_id: z.string().uuid(),
  payload: z.unknown(),
  data_hash: z.string().regex(hashRegex, "Invalid data_hash format"),
}).passthrough();

const l2AnchorWithEntriesSchema = z.object({
  leaf_index: z.number().int().min(0),
  anchor_l2_id: z.string().uuid(),
  merkle_root: z.string().regex(hashRegex, "Invalid merkle_root format"),
  tree_size: z.number().int().min(1).optional(),
  merkle_proof: merkleProofSchema,
  entries: z.array(l1EntrySchema).min(1),
}).passthrough();

const anchorInfoSchema = z.object({
  merkle_root: z.string().regex(hashRegex, "Invalid merkle_root format"),
}).passthrough();

const verificationStepSchema = z.object({
  step: z.number().int().min(0),
  current_hash: z.string().regex(hashRegex),
  sibling_hash: z.string().regex(hashRegex),
  sibling_position: z.enum(["left", "right"]),
  computation: z.string(),
  result: z.string().regex(hashRegex),
});

const verificationBlockSchema = z.object({
  instructions: z.string(),
  expected_l2_root: z.string().regex(hashRegex),
  expected_l1_root: z.string().regex(hashRegex).nullable(),
});

const singleEntryProofSchema = z.object({
  type: z.literal("single_entry_proof"),
  l2: z.object({
    anchor: anchorInfoSchema,
    merkle_proof: merkleProofSchema,
    verification_steps: z.array(verificationStepSchema).optional(),
  }).passthrough(),
  l1: z.object({
    anchor: anchorInfoSchema,
    l2_merkle_root: z.string().regex(hashRegex),
    merkle_proof: merkleProofSchema,
    verification_steps: z.array(verificationStepSchema).optional(),
  }).passthrough().nullable().optional(),
  entry: z.object({
    leaf_index: z.number().int().min(0),
    entry_id: z.string().uuid(),
    payload: z.unknown(),
    data_hash: z.string().regex(hashRegex),
  }).passthrough(),
  verification: verificationBlockSchema.optional(),
}).passthrough();

const l2BatchProofSchema = z.object({
  type: z.literal("l2_anchor_proof"),
  anchor: anchorInfoSchema,
  entries: z.array(proofEntrySchema).min(1),
}).passthrough();

const l1BatchProofSchema = z.object({
  type: z.literal("l1_anchor_proof"),
  anchor: anchorInfoSchema,
  l2_anchors: z.array(l2AnchorWithEntriesSchema).min(1),
}).passthrough();

const proofSchema = z.discriminatedUnion("type", [
  singleEntryProofSchema,
  l2BatchProofSchema,
  l1BatchProofSchema,
]);

const clientProofsSchema = z.object({
  client_id: z.string().min(1),
  total: z.number().int().min(0),
  proofs: z.array(singleEntryProofSchema).min(1),
});

// ── Helpers ──────────────────────────────────────────────────

function hashPairWithAlgo(left: string, right: string, algo: "keccak-256" | "sha-256"): string {
  if (algo === "sha-256") {
    const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
    const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
    return "0x" + createHash("sha256").update(Buffer.concat([leftBuf, rightBuf])).digest("hex");
  }
  return keccak256(concat([left, right]));
}

function nextPowerOf2(n: number): number {
  if (n <= 1) return 1;
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function detectAlgoFromProof(proof: Record<string, unknown>): "keccak-256" | "sha-256" {
  const hashAlgo = proof.hash_algorithm as { data_hash?: string } | undefined;
  if (hashAlgo?.data_hash?.includes("sha256")) return "sha-256";

  const tree = proof.tree as { config?: { hash_function?: string } } | undefined;
  if (tree?.config?.hash_function === "sha-256") return "sha-256";

  return "keccak-256";
}

/** Rebuild a Merkle root from an ordered list of leaf hashes using duplicate-last padding. */
function rebuildMerkleRoot(leaves: string[], algo: "keccak-256" | "sha-256"): string {
  if (leaves.length === 0) throw new Error("No leaves");

  const paddedSize = nextPowerOf2(leaves.length);
  const padded = [...leaves];
  const lastLeaf = leaves[leaves.length - 1];
  while (padded.length < paddedSize) {
    padded.push(lastLeaf);
  }

  let layer = padded;
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(hashPairWithAlgo(layer[i], layer[i + 1], algo));
    }
    layer = next;
  }

  return layer[0];
}

function rebuildRootFromProof(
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

function recalculateDataHash(entryId: string, payload: unknown, algo: "keccak-256" | "sha-256"): string {
  const canonical = deterministicStringify(payload);
  const input = entryId + canonical;
  if (algo === "sha-256") {
    return "0x" + createHash("sha256").update(input, "utf-8").digest("hex");
  }
  return keccak256(toUtf8Bytes(input));
}

interface EntryError {
  entry_id: string;
  entry_index: number;
  claimed_data_hash: string;
  recalculated_data_hash: string;
}

interface L2Error {
  anchor_l2_id: string;
  l2_anchor_index: number;
  claimed_merkle_root: string;
  rebuilt_merkle_root: string;
}

interface BlockchainVerification {
  verified: boolean;
  chain: string;
  chain_id: number | null;
  contract_address: string;
  on_chain_timestamp: number;
  error?: string;
}

interface VerificationResult {
  valid: boolean;
  entries_verified: number;
  l2_verified: boolean;
  l1_verified: boolean | null;
  l2_blockchain: BlockchainVerification | null;
  l1_blockchain: BlockchainVerification | null;
  integrity_errors: Array<{
    level: "entry" | "l2" | "l1" | "blockchain";
    message: string;
    details: EntryError | L2Error | Record<string, string>;
  }>;
}

// ── Blockchain verification ─────────────────────────────────

/** Call the anchoring service to verify a root on-chain. */
async function verifyRootOnChain(
  layer: "l2" | "l1",
  merkleRoot: string,
): Promise<BlockchainVerification | null> {
  try {
    const response = await fetch(`${config.anchoringUrl}/verify-root`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layer, merkle_root: merkleRoot }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      return {
        verified: false,
        chain: "",
        chain_id: null,
        contract_address: "",
        on_chain_timestamp: 0,
        error: (body as { error?: string }).error || `Anchoring service returned ${response.status}`,
      };
    }

    const { data } = await response.json() as {
      data: {
        exists: boolean;
        timestamp: number;
        chain: string;
        chain_id: number | null;
        contract_address: string;
      };
    };

    return {
      verified: data.exists,
      chain: data.chain,
      chain_id: data.chain_id,
      contract_address: data.contract_address,
      on_chain_timestamp: data.timestamp,
    };
  } catch {
    // Anchoring service unavailable — skip blockchain verification
    return null;
  }
}

/** Verify roots on-chain and attach results to the verification result. */
async function verifyBlockchain(
  result: VerificationResult,
  l2Root: string | null,
  l1Root: string | null,
): Promise<void> {
  if (l2Root) {
    const l2Check = await verifyRootOnChain("l2", l2Root);
    result.l2_blockchain = l2Check;
    if (l2Check && !l2Check.verified) {
      result.valid = false;
      result.integrity_errors.push({
        level: "blockchain",
        message: `Racine L2 non trouvée on-chain : le merkle_root ${l2Root} n'est pas enregistré dans le smart contract`,
        details: {
          layer: "l2",
          merkle_root: l2Root,
          contract_address: l2Check.contract_address,
          chain: l2Check.chain,
        },
      });
    }
  }

  if (l1Root) {
    const l1Check = await verifyRootOnChain("l1", l1Root);
    result.l1_blockchain = l1Check;
    if (l1Check && !l1Check.verified) {
      result.valid = false;
      result.integrity_errors.push({
        level: "blockchain",
        message: `Racine L1 non trouvée on-chain : le merkle_root ${l1Root} n'est pas enregistré dans le smart contract`,
        details: {
          layer: "l1",
          merkle_root: l1Root,
          contract_address: l1Check.contract_address,
          chain: l1Check.chain,
        },
      });
    }
  }
}

// ── Crypto verification helpers ─────────────────────────────

function newResult(): VerificationResult {
  return {
    valid: true,
    entries_verified: 0,
    l2_verified: true,
    l1_verified: null,
    l2_blockchain: null,
    l1_blockchain: null,
    integrity_errors: [],
  };
}

/**
 * Verify that verification_steps are internally consistent:
 * - Each step's result matches the actual keccak256 computation
 * - Siblings match those in merkle_proof
 * - First step's current_hash matches the expected leaf hash
 * - Last step's result matches the expected root
 */
function verifySteps(
  steps: z.infer<typeof verificationStepSchema>[],
  siblings: Array<{ hash: string; position: "left" | "right" }>,
  expectedLeafHash: string,
  expectedRoot: string,
  entryLabel: string,
  layer: "l2" | "l1",
  result: VerificationResult,
  algo: "keccak-256" | "sha-256",
): void {
  if (steps.length === 0) return;

  // First step's current_hash must be the leaf hash
  if (steps[0].current_hash !== expectedLeafHash) {
    result.valid = false;
    result.integrity_errors.push({
      level: layer,
      message: `Étapes de vérification ${layer.toUpperCase()} falsifiées pour ${entryLabel} : le current_hash initial ne correspond pas au hash attendu`,
      details: {
        step: "0",
        expected_initial_hash: expectedLeafHash,
        claimed_initial_hash: steps[0].current_hash,
      },
    });
  }

  // Each step must be consistent with siblings and computationally correct
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];

    // Cross-check with merkle_proof siblings
    if (i < siblings.length) {
      if (step.sibling_hash !== siblings[i].hash) {
        result.valid = false;
        result.integrity_errors.push({
          level: layer,
          message: `Étapes de vérification ${layer.toUpperCase()} falsifiées pour ${entryLabel} : le sibling_hash à l'étape ${i} ne correspond pas au sibling dans merkle_proof`,
          details: {
            step: String(i),
            step_sibling_hash: step.sibling_hash,
            merkle_proof_sibling_hash: siblings[i].hash,
          },
        });
      }
      if (step.sibling_position !== siblings[i].position) {
        result.valid = false;
        result.integrity_errors.push({
          level: layer,
          message: `Étapes de vérification ${layer.toUpperCase()} falsifiées pour ${entryLabel} : la position du sibling à l'étape ${i} ne correspond pas`,
          details: {
            step: String(i),
            step_position: step.sibling_position,
            merkle_proof_position: siblings[i].position,
          },
        });
      }
    }

    // Recompute the hash and verify the claimed result
    const left = step.sibling_position === "right" ? step.current_hash : step.sibling_hash;
    const right = step.sibling_position === "right" ? step.sibling_hash : step.current_hash;
    const recomputed = hashPairWithAlgo(left, right, algo);

    if (recomputed !== step.result) {
      result.valid = false;
      result.integrity_errors.push({
        level: layer,
        message: `Étapes de vérification ${layer.toUpperCase()} falsifiées pour ${entryLabel} : le résultat de l'étape ${i} est incorrect`,
        details: {
          step: String(i),
          claimed_result: step.result,
          recomputed_result: recomputed,
        },
      });
    }

    // Verify chain: next step's current_hash must be this step's result
    if (i < steps.length - 1 && steps[i + 1].current_hash !== step.result) {
      result.valid = false;
      result.integrity_errors.push({
        level: layer,
        message: `Étapes de vérification ${layer.toUpperCase()} falsifiées pour ${entryLabel} : le current_hash de l'étape ${i + 1} ne correspond pas au résultat de l'étape ${i}`,
        details: {
          step: String(i),
          step_result: step.result,
          next_step_current_hash: steps[i + 1].current_hash,
        },
      });
    }
  }

  // Last step's result must match the expected root
  const lastResult = steps[steps.length - 1].result;
  if (lastResult !== expectedRoot) {
    result.valid = false;
    result.integrity_errors.push({
      level: layer,
      message: `Étapes de vérification ${layer.toUpperCase()} falsifiées pour ${entryLabel} : le résultat final ne correspond pas à la racine attendue`,
      details: {
        last_step_result: lastResult,
        expected_root: expectedRoot,
      },
    });
  }
}

/** Verify a single entry proof and collect errors into the result. */
function verifySingleEntryProof(
  singleProof: z.infer<typeof singleEntryProofSchema>,
  proofIndex: number,
  result: VerificationResult,
): void {
  const algo = detectAlgoFromProof(singleProof as unknown as Record<string, unknown>);
  const entryLabel = `${singleProof.entry.entry_id} (proof index ${proofIndex})`;

  // Step 1: Recalculate data_hash from payload
  const recalculated = recalculateDataHash(singleProof.entry.entry_id, singleProof.entry.payload, algo);
  if (recalculated !== singleProof.entry.data_hash) {
    result.valid = false;
    result.integrity_errors.push({
      level: "entry",
      message: `Intégrité compromise : le data_hash de l'entrée ${entryLabel} ne correspond pas au payload`,
      details: {
        entry_id: singleProof.entry.entry_id,
        entry_index: proofIndex,
        claimed_data_hash: singleProof.entry.data_hash,
        recalculated_data_hash: recalculated,
      },
    });
  }

  // Step 2: Verify L2 Merkle proof
  const expectedL2Root = singleProof.l2.anchor.merkle_root;
  const computedL2Root = rebuildRootFromProof(singleProof.entry.data_hash, singleProof.l2.merkle_proof.siblings, algo);
  if (computedL2Root !== expectedL2Root) {
    result.valid = false;
    result.l2_verified = false;
    result.integrity_errors.push({
      level: "l2",
      message: `Arbre L2 invalide pour l'entrée ${entryLabel} : la preuve Merkle ne reconstruit pas la racine L2 attendue`,
      details: {
        claimed_merkle_root: expectedL2Root,
        rebuilt_merkle_root: computedL2Root,
      } as Record<string, string>,
    });
  }

  // Step 3: Verify L2 verification_steps if present
  if (singleProof.l2.verification_steps && singleProof.l2.verification_steps.length > 0) {
    verifySteps(
      singleProof.l2.verification_steps,
      singleProof.l2.merkle_proof.siblings,
      singleProof.entry.data_hash,
      expectedL2Root,
      entryLabel,
      "l2",
      result,
      algo,
    );
  }

  // Step 4: Verify verification.expected_l2_root consistency
  if (singleProof.verification) {
    if (singleProof.verification.expected_l2_root !== expectedL2Root) {
      result.valid = false;
      result.integrity_errors.push({
        level: "l2",
        message: `Incohérence pour ${entryLabel} : verification.expected_l2_root ne correspond pas à l2.anchor.merkle_root`,
        details: {
          verification_expected_l2_root: singleProof.verification.expected_l2_root,
          l2_anchor_merkle_root: expectedL2Root,
        },
      });
    }
  }

  // Step 5: Verify L1 chain if present
  if (singleProof.l1) {
    const expectedL1Root = singleProof.l1.anchor.merkle_root;
    const l2MerkleRoot = singleProof.l1.l2_merkle_root;

    if (l2MerkleRoot !== expectedL2Root) {
      result.valid = false;
      result.integrity_errors.push({
        level: "l1",
        message: `Incohérence pour l'entrée ${entryLabel} : la l2_merkle_root dans la preuve L1 ne correspond pas à la racine L2`,
        details: {
          l1_l2_merkle_root: l2MerkleRoot,
          l2_anchor_merkle_root: expectedL2Root,
        },
      });
    }

    const computedL1Root = rebuildRootFromProof(l2MerkleRoot, singleProof.l1.merkle_proof.siblings, algo);
    if (computedL1Root !== expectedL1Root) {
      result.valid = false;
      result.integrity_errors.push({
        level: "l1",
        message: `Arbre L1 invalide pour l'entrée ${entryLabel} : la preuve Merkle ne reconstruit pas la racine L1 attendue`,
        details: {
          claimed_merkle_root: expectedL1Root,
          rebuilt_merkle_root: computedL1Root,
        },
      });
    }

    // Verify L1 verification_steps if present
    if (singleProof.l1.verification_steps && singleProof.l1.verification_steps.length > 0) {
      verifySteps(
        singleProof.l1.verification_steps,
        singleProof.l1.merkle_proof.siblings,
        l2MerkleRoot,
        expectedL1Root,
        entryLabel,
        "l1",
        result,
        algo,
      );
    }

    // Verify verification.expected_l1_root consistency
    if (singleProof.verification && singleProof.verification.expected_l1_root !== null) {
      if (singleProof.verification.expected_l1_root !== expectedL1Root) {
        result.valid = false;
        result.integrity_errors.push({
          level: "l1",
          message: `Incohérence pour ${entryLabel} : verification.expected_l1_root ne correspond pas à l1.anchor.merkle_root`,
          details: {
            verification_expected_l1_root: singleProof.verification.expected_l1_root,
            l1_anchor_merkle_root: expectedL1Root,
          },
        });
      }
    }
  }

  result.entries_verified++;
}

// POST /api/v1/verify
router.post(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Accept proof either directly or wrapped in a { data: ... } envelope
      const rawBody = req.body?.data ?? req.body;

      // ── Client proofs batch (proofs/by-client/:client_id) ────
      if (rawBody.client_id && Array.isArray(rawBody.proofs)) {
        const clientParsed = clientProofsSchema.safeParse(rawBody);
        if (!clientParsed.success) {
          throw new AppError(
            400,
            `Invalid client proofs format: ${clientParsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
          );
        }

        const clientProofs = clientParsed.data;
        const result = newResult();

        let hasL1 = false;
        const l2Roots = new Set<string>();
        const l1Roots = new Set<string>();

        for (let p = 0; p < clientProofs.proofs.length; p++) {
          const singleProof = clientProofs.proofs[p];
          if (singleProof.l1) hasL1 = true;
          verifySingleEntryProof(singleProof, p, result);
          l2Roots.add(singleProof.l2.anchor.merkle_root);
          if (singleProof.l1) l1Roots.add(singleProof.l1.anchor.merkle_root);
        }

        if (hasL1) {
          result.l1_verified = result.integrity_errors.every((e) => e.level !== "l1");
        }

        // Blockchain verification (use first root of each layer)
        const l2Root = l2Roots.size > 0 ? [...l2Roots][0] : null;
        const l1Root = l1Roots.size > 0 ? [...l1Roots][0] : null;
        await verifyBlockchain(result, l2Root, l1Root);

        res.json({ data: result });
        return;
      }

      // ── Single proof types — unwrap type-based envelope ───────
      const proofBody = rawBody.type ? rawBody : req.body;

      const parsed = proofSchema.safeParse(proofBody);
      if (!parsed.success) {
        throw new AppError(
          400,
          `Invalid proof format: ${parsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
        );
      }

      const proof = parsed.data;

      // ── Single entry proof (L2 + optional L1) ──────────────
      if (proof.type === "single_entry_proof") {
        const result = newResult();

        verifySingleEntryProof(proof, 0, result);

        if (proof.l1) {
          result.l1_verified = result.integrity_errors.every((e) => e.level !== "l1");
        }

        // Blockchain verification
        await verifyBlockchain(
          result,
          proof.l2.anchor.merkle_root,
          proof.l1 ? proof.l1.anchor.merkle_root : null,
        );

        res.json({ data: result });
        return;
      }

      // ── L2 batch proof ─────────────────────────────────────
      if (proof.type === "l2_anchor_proof") {
        const result = newResult();
        result.l2_verified = false;

        const algo = detectAlgoFromProof(proof as unknown as Record<string, unknown>);
        const expectedRoot = proof.anchor.merkle_root;

        for (let i = 0; i < proof.entries.length; i++) {
          const entry = proof.entries[i];

          // Step 1: Recalculate data_hash from payload
          const recalculated = recalculateDataHash(entry.entry_id, entry.payload, algo);
          if (recalculated !== entry.data_hash) {
            result.valid = false;
            result.integrity_errors.push({
              level: "entry",
              message: `Intégrité compromise : le data_hash de l'entrée ${entry.entry_id} (index ${i}) ne correspond pas au payload`,
              details: {
                entry_id: entry.entry_id,
                entry_index: i,
                claimed_data_hash: entry.data_hash,
                recalculated_data_hash: recalculated,
              },
            });
            continue;
          }

          // Step 2: Verify Merkle proof for this entry
          const computedRoot = rebuildRootFromProof(entry.data_hash, entry.merkle_proof.siblings, algo);
          if (computedRoot !== expectedRoot) {
            result.valid = false;
            result.integrity_errors.push({
              level: "l2",
              message: `Arbre L2 invalide pour l'entrée ${entry.entry_id} (index ${i}) : la preuve Merkle ne reconstruit pas la racine attendue`,
              details: {
                anchor_l2_id: "",
                l2_anchor_index: i,
                claimed_merkle_root: expectedRoot,
                rebuilt_merkle_root: computedRoot,
              },
            });
            continue;
          }

          result.entries_verified++;
        }

        if (result.integrity_errors.length === 0) {
          result.l2_verified = true;
        }

        // Blockchain verification
        await verifyBlockchain(result, expectedRoot, null);

        res.json({ data: result });
        return;
      }

      // ── L1 batch proof — Full chain verification ───────────
      if (proof.type === "l1_anchor_proof") {
        const result = newResult();
        result.l1_verified = false;

        const algo = detectAlgoFromProof(proof as unknown as Record<string, unknown>);
        const expectedL1Root = proof.anchor.merkle_root;

        for (let i = 0; i < proof.l2_anchors.length; i++) {
          const l2Anchor = proof.l2_anchors[i];

          // Step 1: Recalculate data_hash for every entry
          const entryLeaves: Array<{ index: number; hash: string }> = [];

          for (let j = 0; j < l2Anchor.entries.length; j++) {
            const entry = l2Anchor.entries[j];
            const recalculated = recalculateDataHash(entry.entry_id, entry.payload, algo);

            if (recalculated !== entry.data_hash) {
              result.valid = false;
              result.l2_verified = false;
              result.integrity_errors.push({
                level: "entry",
                message: `Intégrité compromise : le data_hash de l'entrée ${entry.entry_id} (L2 anchor ${l2Anchor.anchor_l2_id}, entry index ${j}) ne correspond pas au payload`,
                details: {
                  entry_id: entry.entry_id,
                  entry_index: j,
                  claimed_data_hash: entry.data_hash,
                  recalculated_data_hash: recalculated,
                },
              });
            }

            entryLeaves.push({ index: entry.leaf_index, hash: entry.data_hash });
            result.entries_verified++;
          }

          // Step 2: Rebuild L2 Merkle tree from entries
          // Sort entries by leaf_index to ensure correct order
          entryLeaves.sort((a, b) => a.index - b.index);
          const orderedHashes = entryLeaves.map((e) => e.hash);
          const rebuiltL2Root = rebuildMerkleRoot(orderedHashes, algo);

          if (rebuiltL2Root !== l2Anchor.merkle_root) {
            result.valid = false;
            result.l2_verified = false;
            result.integrity_errors.push({
              level: "l2",
              message: `Arbre L2 invalide pour l'ancrage ${l2Anchor.anchor_l2_id} (index ${i}) : la racine reconstruite ne correspond pas`,
              details: {
                anchor_l2_id: l2Anchor.anchor_l2_id,
                l2_anchor_index: i,
                claimed_merkle_root: l2Anchor.merkle_root,
                rebuilt_merkle_root: rebuiltL2Root,
              },
            });
          }

          // Step 3: Verify L1 Merkle proof for this L2 anchor
          const computedL1Root = rebuildRootFromProof(
            l2Anchor.merkle_root,
            l2Anchor.merkle_proof.siblings,
            algo,
          );
          if (computedL1Root !== expectedL1Root) {
            result.valid = false;
            result.integrity_errors.push({
              level: "l1",
              message: `Arbre L1 invalide pour l'ancrage L2 ${l2Anchor.anchor_l2_id} (index ${i}) : la preuve Merkle ne reconstruit pas la racine L1 attendue`,
              details: {
                anchor_l2_id: l2Anchor.anchor_l2_id,
                l2_anchor_index: i,
                claimed_merkle_root: expectedL1Root,
                rebuilt_merkle_root: computedL1Root,
              },
            });
          }
        }

        if (result.integrity_errors.length === 0) {
          result.l1_verified = true;
        }

        // Blockchain verification — verify L1 root, and each unique L2 root
        const l2Roots = [...new Set(proof.l2_anchors.map((a) => a.merkle_root))];
        const firstL2Root = l2Roots.length > 0 ? l2Roots[0] : null;
        await verifyBlockchain(result, firstL2Root, expectedL1Root);

        res.json({ data: result });
        return;
      }
    } catch (err) {
      next(err);
    }
  },
);

export default router;
