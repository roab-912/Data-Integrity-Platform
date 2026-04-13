import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { hashPair, getAlgorithmDescriptor, getHashAlgorithm } from "../shared/hash";
import { createEntry, getEntryById, listEntries } from "../services/entry.service";
import { getEntryL2ProofData, getEntryL1ProofData } from "../services/anchor.service";
import { AppError } from "../middleware/error";
import { isValidUUID } from "../utils/validation";
import { config } from "../config";
import type { VerificationStep, SingleEntryProof } from "../shared/types";

interface TimestampBlock {
  tsa_url: string;
  hash_algorithm: string;
  hashed_message: string;
  tsa_timestamp: string;
  token_base64: string;
  verification: { instructions: string };
}

async function fetchTimestamp(layer: "l2" | "l1", anchorId: string): Promise<TimestampBlock | null> {
  try {
    const resp = await fetch(`${config.anchoringUrl}/timestamp/${layer}/${anchorId}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!resp.ok) return null;
    const body = await resp.json() as { data: { tsa_url: string; hash_algorithm: string; hashed_message: string; tsa_timestamp: string; token_base64: string } };
    const t = body.data;
    return {
      tsa_url: t.tsa_url,
      hash_algorithm: t.hash_algorithm,
      hashed_message: t.hashed_message,
      tsa_timestamp: t.tsa_timestamp,
      token_base64: t.token_base64,
      verification: {
        instructions:
          "1. Décoder le token base64 (format DER TimeStampResp). " +
          "2. Vérifier la signature CMS avec le certificat de la TSA. " +
          "3. Vérifier que hashed_message == SHA-256(merkle_root_bytes). " +
          "4. Vérifier que la date du token correspond à tsa_timestamp.",
      },
    };
  } catch {
    return null;
  }
}

const router = Router();

const createEntrySchema = z.object({
  client_id: z.string().min(1, "client_id is required"),
  payload: z.record(z.unknown()).refine((val) => val !== null, {
    message: "payload must be a non-null object",
  }),
  tags: z
    .array(z.string().trim().min(1).max(50))
    .max(20)
    .default([])
    .transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]),
});

const listEntriesSchema = z.object({
  client_id: z.string().optional(),
  status: z
    .enum(["pending", "anchored_l2", "anchored_l1"])
    .optional(),
  tags: z
    .string()
    .optional()
    .transform((val) =>
      val
        ? val.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
        : undefined,
    ),
  tags_mode: z.enum(["and", "or"]).default("and"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.coerce.number().int().positive().optional(),
});

router.post(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = createEntrySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      // Non-admin clients can only create entries for their own client_id
      if (!req.isAdmin && parsed.data.client_id !== req.clientId) {
        throw new AppError(403, "You can only create entries for your own client_id");
      }

      const entry = await createEntry(parsed.data.client_id, parsed.data.payload, parsed.data.tags);
      res.status(201).json({ data: entry });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = listEntriesSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      const filters = parsed.data;
      if (!req.isAdmin) {
        filters.client_id = req.clientId!;
      }
      const result = await listEntries(filters);
      res.json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/v1/entries/proofs/by-client/:client_id
router.get(
  "/proofs/by-client/:client_id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const clientId = req.params.client_id as string;
      if (!clientId || clientId.trim().length === 0) {
        throw new AppError(400, "client_id is required");
      }

      if (!req.isAdmin && clientId !== req.clientId) {
        throw new AppError(403, "Access denied");
      }

      // Parse optional tag filters
      const tagsParam = req.query.tags as string | undefined;
      const parsedTags = tagsParam
        ? tagsParam.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
        : undefined;
      const tagsMode = (req.query.tags_mode as string) === "or" ? "or" as const : "and" as const;

      // Get all anchored entries for this client
      const result = await listEntries({
        client_id: clientId,
        limit: 200,
        tags: parsedTags,
        tags_mode: tagsMode,
      });

      const anchoredEntries = result.entries.filter(
        (e) => e.status === "anchored_l2" || e.status === "anchored_l1",
      );

      if (anchoredEntries.length === 0) {
        throw new AppError(
          404,
          "No anchored entries found for this client_id",
        );
      }

      const proofs = [];

      for (const entry of anchoredEntries) {
        const l2Data = await getEntryL2ProofData(entry.id);
        if (!l2Data) continue;

        const treeConfig = l2Data.anchor.tree_config as Record<string, unknown>;
        const paddedSize = (treeConfig.paddedSize as number) || 0;
        const treeSize =
          (treeConfig.treeSize as number) || Number(l2Data.anchor.tree_size);

        const siblings = l2Data.merkle_path as Array<{
          hash: string;
          position: "left" | "right";
        }>;
        const dataHash = (l2Data.entry.data_hash as string).trim();

        const l2VerificationSteps = buildVerificationSteps(dataHash, siblings);

        const l2AnchorId = l2Data.anchor.id as string;
        const l2Timestamp = await fetchTimestamp("l2", l2AnchorId);

        const proof: SingleEntryProof = {
          version: l2Timestamp ? "1.1" : "1.0",
          type: "single_entry_proof",
          generated_at: new Date().toISOString(),
          hash_algorithm: getAlgorithmDescriptor(),
          l2: {
            anchor: {
              id: l2AnchorId,
              chain: l2Data.anchor.chain as string,
              tx_hash: l2Data.anchor.tx_hash as string | null,
              merkle_root: l2Data.anchor.merkle_root as string,
              anchored_at: l2Data.anchor.anchored_at as string,
            },
            rfc3161_timestamp: l2Timestamp,
            tree: {
              config: {
                hash_function: getHashAlgorithm(),
                leaf_encoding: "raw-hash",
                padding_strategy: "duplicate-last",
                sort_leaves: false,
              },
              total_leaves: treeSize,
              padded_size: paddedSize,
            },
            merkle_proof: { siblings },
            verification_steps: l2VerificationSteps,
          },
          l1: null,
          entry: {
            leaf_index: l2Data.leaf_index,
            entry_id: l2Data.entry.id as string,
            client_id: l2Data.entry.client_id as string,
            tags: (l2Data.entry.tags as string[]) || [],
            payload: l2Data.entry.payload,
            data_hash: dataHash,
            created_at: l2Data.entry.created_at as string,
            sequence_number: l2Data.entry.sequence_number as number,
          },
          verification: {
            instructions:
              `Pour vérifier : 1) hash le payload avec ${getHashAlgorithm()} pour obtenir data_hash. 2) Remonte l'arbre L2 en appliquant les siblings. 3) Si ancré L1, remonte l'arbre L1 avec la merkle_root L2 comme feuille.`,
            expected_l2_root: l2Data.anchor.merkle_root as string,
            expected_l1_root: null,
          },
        };

        // Add L1 proof if anchored
        if (entry.status === "anchored_l1") {
          const l1Data = await getEntryL1ProofData(entry.id);
          if (l1Data) {
            const l1Config = l1Data.anchor_l1.tree_config as Record<string, unknown>;
            const l1PaddedSize = (l1Config.paddedSize as number) || 0;
            const l1TreeSize =
              (l1Config.treeSize as number) || Number(l1Data.anchor_l1.tree_size);

            const l1Siblings = l1Data.merkle_path as Array<{
              hash: string;
              position: "left" | "right";
            }>;
            const l1VerificationSteps = buildVerificationSteps(
              l1Data.l2_merkle_root,
              l1Siblings,
            );

            const l1AnchorId = l1Data.anchor_l1.id as string;
            const l1Timestamp = await fetchTimestamp("l1", l1AnchorId);

            proof.l1 = {
              anchor: {
                id: l1AnchorId,
                chain: l1Data.anchor_l1.chain as string,
                tx_hash: l1Data.anchor_l1.tx_hash as string | null,
                merkle_root: l1Data.anchor_l1.merkle_root as string,
                anchored_at: l1Data.anchor_l1.anchored_at as string,
              },
              rfc3161_timestamp: l1Timestamp,
              tree: {
                config: {
                  hash_function: getHashAlgorithm(),
                  leaf_encoding: "raw-hash",
                  padding_strategy: "duplicate-last",
                  sort_leaves: false,
                },
                total_leaves: l1TreeSize,
                padded_size: l1PaddedSize,
              },
              l2_merkle_root: l1Data.l2_merkle_root,
              leaf_index: l1Data.leaf_index,
              merkle_proof: { siblings: l1Siblings },
              verification_steps: l1VerificationSteps,
            };

            proof.verification.expected_l1_root = l1Data.anchor_l1.merkle_root as string;
          }
        }

        proofs.push(proof);
      }

      // Download mode
      const download = req.query.download === "true";
      if (download) {
        const fileName = `proofs_client_${clientId}.json`;
        res.setHeader("Content-Type", "application/json");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${fileName}"`,
        );
        res.send(JSON.stringify({ data: { client_id: clientId, total: proofs.length, proofs } }, null, 2));
        return;
      }

      res.json({ data: { client_id: clientId, total: proofs.length, proofs } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/:id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id)) {
        throw new AppError(400, "Invalid entry ID format");
      }

      const entry = await getEntryById(id);
      if (!entry) {
        throw new AppError(404, "Entry not found");
      }

      if (!req.isAdmin && entry.client_id !== req.clientId) {
        throw new AppError(403, "Access denied");
      }

      res.json({ data: entry });
    } catch (err) {
      next(err);
    }
  },
);

function buildVerificationSteps(
  dataHash: string,
  siblings: Array<{ hash: string; position: "left" | "right" }>,
): VerificationStep[] {
  const steps: VerificationStep[] = [];
  let current = dataHash;
  for (let i = 0; i < siblings.length; i++) {
    const s = siblings[i];
    const left = s.position === "right" ? current : s.hash;
    const right = s.position === "right" ? s.hash : current;
    const result = hashPair(left, right);
    const fn = getHashAlgorithm() === "sha-256" ? "sha256" : "keccak256";
    steps.push({
      step: i,
      current_hash: current,
      sibling_hash: s.hash,
      sibling_position: s.position,
      computation: `${fn}(${left} + ${right})`,
      result,
    });
    current = result;
  }
  return steps;
}

// GET /api/v1/entries/:id/proof
router.get(
  "/:id/proof",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id)) {
        throw new AppError(400, "Invalid entry ID format");
      }

      const entry = await getEntryById(id);
      if (!entry) throw new AppError(404, "Entry not found");

      if (!req.isAdmin && entry.client_id !== req.clientId) {
        throw new AppError(403, "Access denied");
      }

      if (entry.status === "pending") {
        throw new AppError(
          409,
          "Entry has not been anchored yet. Trigger an L2 anchoring first.",
        );
      }

      // Get L2 proof data
      const l2Data = await getEntryL2ProofData(id);
      if (!l2Data) {
        throw new AppError(404, "L2 proof data not found for this entry");
      }

      const treeConfig = l2Data.anchor.tree_config as Record<string, unknown>;
      const paddedSize = (treeConfig.paddedSize as number) || 0;
      const treeSize =
        (treeConfig.treeSize as number) || Number(l2Data.anchor.tree_size);

      const siblings = l2Data.merkle_path as Array<{
        hash: string;
        position: "left" | "right";
      }>;
      const dataHash = (l2Data.entry.data_hash as string).trim();

      const l2VerificationSteps = buildVerificationSteps(dataHash, siblings);

      const l2AnchorId = l2Data.anchor.id as string;
      const l2Timestamp = await fetchTimestamp("l2", l2AnchorId);

      const proof: SingleEntryProof = {
        version: l2Timestamp ? "1.1" : "1.0",
        type: "single_entry_proof",
        generated_at: new Date().toISOString(),
        hash_algorithm: getAlgorithmDescriptor(),
        l2: {
          anchor: {
            id: l2AnchorId,
            chain: l2Data.anchor.chain as string,
            tx_hash: l2Data.anchor.tx_hash as string | null,
            merkle_root: l2Data.anchor.merkle_root as string,
            anchored_at: l2Data.anchor.anchored_at as string,
          },
          rfc3161_timestamp: l2Timestamp,
          tree: {
            config: {
              hash_function: getHashAlgorithm(),
              leaf_encoding: "raw-hash",
              padding_strategy: "duplicate-last",
              sort_leaves: false,
            },
            total_leaves: treeSize,
            padded_size: paddedSize,
          },
          merkle_proof: { siblings },
          verification_steps: l2VerificationSteps,
        },
        l1: null,
        entry: {
          leaf_index: l2Data.leaf_index,
          entry_id: l2Data.entry.id as string,
          client_id: l2Data.entry.client_id as string,
          tags: (l2Data.entry.tags as string[]) || [],
          payload: l2Data.entry.payload,
          data_hash: dataHash,
          created_at: l2Data.entry.created_at as string,
          sequence_number: l2Data.entry.sequence_number as number,
        },
        verification: {
          instructions:
            `Pour vérifier : 1) hash le payload avec ${getHashAlgorithm()} pour obtenir data_hash. 2) Remonte l'arbre L2 en appliquant les siblings. 3) Si ancré L1, remonte l'arbre L1 avec la merkle_root L2 comme feuille.`,
          expected_l2_root: l2Data.anchor.merkle_root as string,
          expected_l1_root: null,
        },
      };

      // If anchored_l1, add L1 proof chain
      if (entry.status === "anchored_l1") {
        const l1Data = await getEntryL1ProofData(id);
        if (l1Data) {
          const l1Config = l1Data.anchor_l1.tree_config as Record<
            string,
            unknown
          >;
          const l1PaddedSize = (l1Config.paddedSize as number) || 0;
          const l1TreeSize =
            (l1Config.treeSize as number) ||
            Number(l1Data.anchor_l1.tree_size);

          const l1Siblings = l1Data.merkle_path as Array<{
            hash: string;
            position: "left" | "right";
          }>;
          const l1VerificationSteps = buildVerificationSteps(
            l1Data.l2_merkle_root,
            l1Siblings,
          );

          const l1AnchorId = l1Data.anchor_l1.id as string;
          const l1Timestamp = await fetchTimestamp("l1", l1AnchorId);

          proof.l1 = {
            anchor: {
              id: l1AnchorId,
              chain: l1Data.anchor_l1.chain as string,
              tx_hash: l1Data.anchor_l1.tx_hash as string | null,
              merkle_root: l1Data.anchor_l1.merkle_root as string,
              anchored_at: l1Data.anchor_l1.anchored_at as string,
            },
            rfc3161_timestamp: l1Timestamp,
            tree: {
              config: {
                hash_function: getHashAlgorithm(),
                leaf_encoding: "raw-hash",
                padding_strategy: "duplicate-last",
                sort_leaves: false,
              },
              total_leaves: l1TreeSize,
              padded_size: l1PaddedSize,
            },
            l2_merkle_root: l1Data.l2_merkle_root,
            leaf_index: l1Data.leaf_index,
            merkle_proof: { siblings: l1Siblings },
            verification_steps: l1VerificationSteps,
          };

          proof.verification.expected_l1_root = l1Data.anchor_l1
            .merkle_root as string;
        }
      }

      // Download mode
      const download = req.query.download === "true";
      if (download) {
        const fileName = `proof_entry_${id}.json`;
        res.setHeader("Content-Type", "application/json");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${fileName}"`,
        );
        res.send(JSON.stringify({ data: proof }, null, 2));
        return;
      }

      res.json({ data: proof });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
