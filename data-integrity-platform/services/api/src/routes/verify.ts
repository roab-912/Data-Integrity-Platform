import { Router, Request, Response, NextFunction } from "express";
import { config } from "../config";
import { AppError } from "../middleware/error";
import multer from "multer";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { clientProofSchema } from "../schemas/verify.schema";
import {
  detectAlgoFromProof,
  recalculateDataHash,
  rebuildRootFromProof,
} from "../utils/verification";
import { hashBytesWithAlgo } from "../shared/hash";
import type { SupportedHashAlgorithm } from "../shared/hash";
import { anchoringHeaders } from "../utils/anchoring-fetch";
import { isPdf, extractJsonFromPdf } from "../utils/pdf-extract";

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
  // The "original" field is the file to confront with the proof — any type.
  if (file.fieldname === "original") {
    cb(null, true);
    return;
  }
  if (
    file.mimetype === "application/json" ||
    file.originalname.endsWith(".json") ||
    file.mimetype === "application/pdf" ||
    file.originalname.endsWith(".pdf")
  ) {
    cb(null, true);
  } else {
    cb(new AppError(400, "Only JSON or PDF proof files are accepted"));
  }
}

const maxUploadBytes = parseInt(process.env.MAX_UPLOAD_SIZE_MB || "50", 10) * 1024 * 1024;

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: maxUploadBytes },
});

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
      headers: anchoringHeaders(),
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
  fs.unlink(filePath).catch(() => { /* ignore errors — best-effort cleanup */ });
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
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "original", maxCount: 1 },
  ]),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const proofFile = files?.file?.[0];
    const originalFile = files?.original?.[0];
    const tempFilePath = proofFile?.path;
    const originalTempPath = originalFile?.path;

    try {
      // ── Parse input: multipart file or JSON body ────────
      let rawBody: unknown;

      if (proofFile) {
        // Multipart upload — read raw bytes. A proof file may be either the
        // JSON proof directly, or a PDF with the JSON embedded as an attachment.
        const fileBuffer = await fs.readFile(proofFile.path);

        let jsonText: string;
        if (isPdf(fileBuffer)) {
          const extracted = await extractJsonFromPdf(fileBuffer).catch(() => null);
          if (!extracted) {
            throw new AppError(
              400,
              "Le PDF ne contient aucune preuve JSON embarquee (proof.json)",
            );
          }
          jsonText = extracted;
        } else {
          jsonText = fileBuffer.toString("utf-8");
        }

        try {
          rawBody = JSON.parse(jsonText);
        } catch {
          throw new AppError(400, "Uploaded file is not a valid proof (invalid JSON)");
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

      // ── Step 5: optional original-file match ────────────
      let fileMatch:
        | { provided: boolean; matched: boolean; entry_id?: string; filename?: string; computed_hash?: string; reason?: string }
        | null = null;

      // The original can be provided two ways:
      //  - as an uploaded file (legacy; we hash it server-side), or
      //  - as a browser-computed empreinte (`original_hash` [+ `original_algo`]),
      //    so large files never leave the client.
      const providedHash =
        typeof req.body?.original_hash === "string"
          ? req.body.original_hash.trim().toLowerCase()
          : "";
      const providedAlgo: SupportedHashAlgorithm =
        req.body?.original_algo === "sha-256" || req.body?.original_algo === "keccak-256"
          ? req.body.original_algo
          : algo;

      if (originalFile || providedHash) {
        const fileEntries = proof.entries.filter(
          (e) =>
            e.payload !== null &&
            typeof e.payload === "object" &&
            (e.payload as Record<string, unknown>).type === "file",
        );
        if (fileEntries.length === 0) {
          fileMatch = { provided: true, matched: false, reason: "La preuve ne contient aucune écriture de type fichier" };
        } else {
          const buf = originalFile ? await fs.readFile(originalFile.path) : null;
          // Returns the original's empreinte under a given algorithm, or null
          // when only a precomputed hash (of a different algorithm) is available.
          const originalHashFor = (a: SupportedHashAlgorithm): string | null =>
            buf ? hashBytesWithAlgo(buf, a) : a === providedAlgo ? providedHash : null;

          let matched: { entry_id: string; filename?: string } | null = null;
          for (const e of fileEntries) {
            const p = e.payload as Record<string, unknown>;
            const fileAlgo = (p.content_algo as SupportedHashAlgorithm) || algo;
            const oh = originalHashFor(fileAlgo);
            if (oh && oh === p.content_hash) {
              matched = { entry_id: e.entry_id, filename: p.filename as string | undefined };
              break;
            }
          }
          fileMatch = matched
            ? { provided: true, matched: true, ...matched }
            : { provided: true, matched: false, computed_hash: originalHashFor(algo) ?? providedHash };
        }
      }

      // ── Build response ──────────────────────────────────
      const isValid =
        integrityErrors.length === 0 &&
        blockchainVerified !== false &&
        (fileMatch === null || fileMatch.matched);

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
          file_match: fileMatch,
        },
      });
    } catch (err) {
      next(err);
    } finally {
      cleanupTempFile(tempFilePath);
      cleanupTempFile(originalTempPath);
    }
  },
);

export default router;
