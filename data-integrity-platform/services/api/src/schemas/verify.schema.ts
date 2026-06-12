import { z } from "zod";

const hashRegex = /^0x[0-9a-fA-F]{64}$/;

const siblingSchema = z.object({
  hash: z.string().regex(hashRegex, "Invalid hash format"),
  position: z.enum(["left", "right"]),
});

const merkleProofSchema = z.object({
  siblings: z.array(siblingSchema),
});

export const clientProofSchema = z.object({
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

export type ClientProof = z.infer<typeof clientProofSchema>;
