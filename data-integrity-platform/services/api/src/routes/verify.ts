import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { keccak256, toUtf8Bytes, concat } from "ethers";
import { deterministicStringify } from "../utils/hash";
import { config } from "../config";
import { AppError } from "../middleware/error";
import { createHash } from "crypto";
import multer from "multer";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const router = Router();

// ── Multer setup — disk storage, JSON only, 500MB max ──────

const storage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `proof-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
): void {
  if (
    file.mimetype === "application/json" ||
    file.originalname.endsWith(".json")
  ) {
    cb(null, true);
  } else {
    cb(new AppError(400, "Only JSON files are accepted"));
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB
});

// ── Zod schemas ─────────────────────────────────────────────

const hashRegex = /^0x[0-9a-fA-F]{64}$/;

const siblingSchema = z.object({
  hash: z.string().regex(hashRegex, "Invalid hash format"),
  position: z.enum(["left", "right"]),
});

const merkleProofSchema = z.object({
  siblings: z.array(siblingSchema),
});

const clientProofSchema = z.object({
  type: z.literal("client_proof"),
  client_id: z.string().min(1),
  entries: z
    .array(
      z
        .object({
          entry_id: z.string().uuid(),
          client_id: z.string().min(1),
          payload: z.unknown(),
          data_hash: z.string().regex(hashRegex, "Invalid data_hash format"),
          tags: z.array(z.string()).optional(),
          created_at: z.string(),
          sequence_number: z.number().int(),
          l2_anchor_id: z.string().uuid(),
          l2_merkle_proof: merkleProofSchema,
          l1_anchor_id: z.string().uuid().nullable(),
          l1_merkle_proof: merkleProofSchema.nullable(),
        })
        .passthrough(),
    )
    .min(1),
  anchors: z.object({
    l2: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            merkle_root: z.string().regex(hashRegex, "Invalid merkle_root"),
          })
          .passthrough(),
      )
      .min(1),
    l1: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            merkle_root: z.string().regex(hashRegex, "Invalid merkle_root"),
            l2_anchor_ids: z.array(z.string().uuid()),
            l2_merkle_proofs: z.record(
              z.string(),
              z.object({ siblings: z.array(siblingSchema) }),
            ),
          })
          .passthrough(),
      )
      .default([]),
  }),
});

// ── Helpers (kept from previous version) ────────────────────

function hashPairWithAlgo(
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

function detectAlgoFromProof(
  proof: Record<string, unknown>,
): "keccak-256" | "sha-256" {
  const hashAlgo = proof.hash_algorithm as
    | { data_hash?: string }
    | undefined;
  if (hashAlgo?.data_hash?.includes("sha256")) return "sha-256";

  const tree = proof.tree as
    | { config?: { hash_function?: string } }
    | undefined;
  if (tree?.config?.hash_function === "sha-256") return "sha-256";

  return "keccak-256";
}

function recalculateDataHash(
  entryId: string,
  payload: unknown,
  algo: "keccak-256" | "sha-256",
): string {
  const canonical = deterministicStringify(payload);
  const input = entryId + canonical;
  if (algo === "sha-256") {
    return (
      "0x" + createHash("sha256").update(input, "utf-8").digest("hex")
    );
  }
  return keccak256(toUtf8Bytes(input));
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

// ── Blockchain verification ─────────────────────────────────

interface BlockchainVerification {
  verified: boolean;
  chain: string;
  chain_id: number | null;
  contract_address: string;
  on_chain_timestamp: number;
  error?: string;
}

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
        error:
          (body as { error?: string }).error ||
          `Anchoring service returned ${response.status}`,
      };
    }

    const { data } = (await response.json()) as {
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

// ── Temp file cleanup helper ────────────────────────────────

function cleanupTempFile(filePath: string | undefined): void {
  if (!filePath) return;
  fs.unlink(filePath, () => {
    /* ignore errors — best-effort cleanup */
  });
}

// ── Deprecation message ─────────────────────────────────────

const DEPRECATED_TYPES = [
  "single_entry_proof",
  "l2_anchor_proof",
  "l1_anchor_proof",
];

// ── Route: POST /api/v1/verify ──────────────────────────────

router.post(
  "/",
  upload.single("file"),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const tempFilePath = req.file?.path;

    try {
      // ── Parse input: multipart file or JSON body ────────
      let rawBody: unknown;

      if (req.file) {
        // Multipart upload — read JSON from temp file
        const fileContent = fs.readFileSync(req.file.path, "utf-8");
        try {
          rawBody = JSON.parse(fileContent);
        } catch {
          throw new AppError(400, "Uploaded file is not valid JSON");
        }
      } else {
        // JSON body — accept direct or wrapped in { data: ... }
        rawBody = req.body?.data ?? req.body;
      }

      // ── Type deprecation check ──────────────────────────
      const bodyObj = rawBody as Record<string, unknown> | undefined;
      const proofType = bodyObj?.type as string | undefined;

      if (proofType && DEPRECATED_TYPES.includes(proofType)) {
        throw new AppError(
          400,
          `Unsupported proof type "${proofType}". Only "client_proof" is accepted. The types "single_entry_proof", "l2_anchor_proof", and "l1_anchor_proof" have been deprecated. Use POST /api/v1/proofs/generate to create a client_proof file.`,
        );
      }

      if (proofType && proofType !== "client_proof") {
        throw new AppError(
          400,
          `Unsupported proof type "${proofType}". Only "client_proof" is accepted. The types "single_entry_proof", "l2_anchor_proof", and "l1_anchor_proof" have been deprecated. Use POST /api/v1/proofs/generate to create a client_proof file.`,
        );
      }

      // ── Validate with Zod ───────────────────────────────
      const parsed = clientProofSchema.safeParse(rawBody);
      if (!parsed.success) {
        throw new AppError(
          400,
          `Invalid client_proof format: ${parsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
        );
      }

      const proof = parsed.data;
      const algo = detectAlgoFromProof(
        proof as unknown as Record<string, unknown>,
      );

      // Build lookup maps for anchors
      const l2AnchorMap = new Map(
        proof.anchors.l2.map((a) => [a.id, a]),
      );
      const l1AnchorMap = new Map(
        proof.anchors.l1.map((a) => [a.id, a]),
      );

      const integrityErrors: Array<{ entry_id?: string; error: string }> = [];
      let entriesVerified = 0;
      const verifiedL2AnchorIds = new Set<string>();

      // ── Step 1: Data integrity — recalculate data_hash ──
      for (const entry of proof.entries) {
        const recalculated = recalculateDataHash(
          entry.entry_id,
          entry.payload,
          algo,
        );
        if (recalculated !== entry.data_hash) {
          integrityErrors.push({
            entry_id: entry.entry_id,
            error: `data_hash mismatch: expected ${entry.data_hash}, computed ${recalculated}`,
          });
          continue;
        }

        // ── Step 2: L2 Merkle proof ─────────────────────
        const l2Anchor = l2AnchorMap.get(entry.l2_anchor_id);
        if (!l2Anchor) {
          integrityErrors.push({
            entry_id: entry.entry_id,
            error: `l2_anchor_id ${entry.l2_anchor_id} not found in anchors.l2`,
          });
          continue;
        }

        const computedL2Root = rebuildRootFromProof(
          entry.data_hash,
          entry.l2_merkle_proof.siblings,
          algo,
        );
        if (computedL2Root !== l2Anchor.merkle_root) {
          integrityErrors.push({
            entry_id: entry.entry_id,
            error: `l2 merkle proof invalid: computed root ${computedL2Root} does not match anchor root ${l2Anchor.merkle_root}`,
          });
          continue;
        }

        verifiedL2AnchorIds.add(entry.l2_anchor_id);
        entriesVerified++;
      }

      // ── Step 3: L1 Merkle proofs ────────────────────────
      let l1AnchorsVerified = 0;
      for (const l1Anchor of proof.anchors.l1) {
        let l1Valid = true;

        for (const l2Id of l1Anchor.l2_anchor_ids) {
          const l2MerkleProof = l1Anchor.l2_merkle_proofs[l2Id];
          if (!l2MerkleProof) {
            integrityErrors.push({
              entry_id: l2Id,
              error: `l1 merkle proof missing for l2_anchor_id ${l2Id} in l1 anchor ${l1Anchor.id}`,
            });
            l1Valid = false;
            continue;
          }

          const l2Anchor = l2AnchorMap.get(l2Id);
          if (!l2Anchor) {
            integrityErrors.push({
              entry_id: l2Id,
              error: `l2_anchor_id ${l2Id} referenced in l1 anchor ${l1Anchor.id} not found in anchors.l2`,
            });
            l1Valid = false;
            continue;
          }

          const computedL1Root = rebuildRootFromProof(
            l2Anchor.merkle_root,
            l2MerkleProof.siblings,
            algo,
          );
          if (computedL1Root !== l1Anchor.merkle_root) {
            integrityErrors.push({
              entry_id: l2Id,
              error: `l1 merkle proof invalid for l2_anchor ${l2Id}: computed root ${computedL1Root} does not match l1 anchor root ${l1Anchor.merkle_root}`,
            });
            l1Valid = false;
          }
        }

        if (l1Valid) l1AnchorsVerified++;
      }

      // ── Step 4: Blockchain verification (optional) ──────
      let blockchainVerified: boolean | null = true;
      const uniqueL2Roots = [
        ...new Set(proof.anchors.l2.map((a) => a.merkle_root)),
      ];
      const uniqueL1Roots = [
        ...new Set(proof.anchors.l1.map((a) => a.merkle_root)),
      ];
      const allRoots = [
        ...uniqueL2Roots.map((r) => ({ layer: "l2" as const, root: r })),
        ...uniqueL1Roots.map((r) => ({ layer: "l1" as const, root: r })),
      ];

      for (const { layer, root } of allRoots) {
        const check = await verifyRootOnChain(layer, root);
        if (check === null) {
          // Anchoring service unavailable — skip
          blockchainVerified = null;
          break;
        }
        if (!check.verified) {
          blockchainVerified = false;
          integrityErrors.push({
            entry_id: `${layer}_anchor`,
            error: `blockchain verification failed: merkle_root ${root} not found on-chain`,
          });
        }
      }

      // ── Build response ──────────────────────────────────
      const isValid =
        integrityErrors.length === 0 && blockchainVerified !== false;

      res.json({
        data: {
          valid: isValid,
          type: "client_proof",
          client_id: proof.client_id,
          entries_total: proof.entries.length,
          entries_verified: entriesVerified,
          l2_anchors_verified: verifiedL2AnchorIds.size,
          l1_anchors_verified: l1AnchorsVerified,
          blockchain_verified: blockchainVerified,
          integrity_errors: integrityErrors,
        },
      });
    } catch (err) {
      next(err);
    } finally {
      cleanupTempFile(tempFilePath);
    }
  },
);

export default router;
