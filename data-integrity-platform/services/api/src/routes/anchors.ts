import { Router, Request, Response, NextFunction } from "express";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { hashUtf8 } from "../shared/hash";
import { config } from "../config";
import {
  listAnchorsL2,
  getAnchorL2ById,
  listAnchorsL1,
  getAnchorL1ById,
  getProofFilePath,
} from "../services/anchor.service";
import { AppError } from "../middleware/error";
import { isValidUUID } from "../utils/validation";

const router = Router();

// All anchor routes require admin access
router.use((req: Request, _res: Response, next: NextFunction) => {
  if (!req.isAdmin) {
    return next(new AppError(403, "Admin access required"));
  }
  next();
});

/** Proof storage base directory (resolved once at startup). */
const PROOF_BASE_DIR = path.resolve(process.env.PROOF_DIR || "/data/proofs");

const listAnchorsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().optional(),
});

/**
 * Validates that a proof file path is within the allowed directory
 * and reads its content. Returns the content string.
 * Throws AppError if the file is outside the allowed directory or missing.
 */
async function readProofFileSafe(
  filePath: string,
  expectedHash: string,
): Promise<string> {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(PROOF_BASE_DIR)) {
    throw new AppError(403, "Access denied: proof file path outside allowed directory");
  }

  let content: string;
  try {
    content = await fs.readFile(resolved, "utf-8");
  } catch {
    throw new AppError(404, "Proof file missing from filesystem");
  }

  const actualHash = hashUtf8(content);
  if (actualHash !== expectedHash) {
    throw new AppError(500, "Proof file integrity check failed: hash mismatch");
  }

  return content;
}

// ── L2 Trigger ─────────────────────────────────────────────────

router.post(
  "/l2/trigger",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const response = await fetch(`${config.anchoringUrl}/trigger/l2`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      res.status(response.status).json(body);
    } catch (err) {
      if (err instanceof AppError) return next(err);
      if (
        err instanceof TypeError &&
        (err as Error).message.includes("fetch")
      ) {
        return next(new AppError(503, "Anchoring service unavailable"));
      }
      next(err);
    }
  },
);

// ── L1 Trigger ─────────────────────────────────────────────────

router.post(
  "/l1/trigger",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const response = await fetch(`${config.anchoringUrl}/trigger/l1`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      res.status(response.status).json(body);
    } catch (err) {
      if (err instanceof AppError) return next(err);
      if (
        err instanceof TypeError &&
        (err as Error).message.includes("fetch")
      ) {
        return next(new AppError(503, "Anchoring service unavailable"));
      }
      next(err);
    }
  },
);

// ── L2 List ────────────────────────────────────────────────────

router.get(
  "/l2",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = listAnchorsSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      const result = await listAnchorsL2(parsed.data);
      res.json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

// ── L2 Detail ──────────────────────────────────────────────────

router.get(
  "/l2/:id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id))
        throw new AppError(400, "Invalid anchor ID format");

      const anchor = await getAnchorL2ById(id);
      if (!anchor) throw new AppError(404, "L2 anchor not found");

      res.json({ data: anchor });
    } catch (err) {
      next(err);
    }
  },
);

// ── L2 Proof download ─────────────────────────────────────────

router.get(
  "/l2/:id/proof",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id))
        throw new AppError(400, "Invalid anchor ID format");

      const proofFile = await getProofFilePath("l2", id);
      if (!proofFile)
        throw new AppError(404, "Proof file not found for this L2 anchor");

      const content = await readProofFileSafe(proofFile.file_path, proofFile.file_hash);
      const fileName = `proof_l2_${id}.json`;

      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
      res.send(content);
    } catch (err) {
      next(err);
    }
  },
);

// ── L1 List ────────────────────────────────────────────────────

router.get(
  "/l1",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = listAnchorsSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      const result = await listAnchorsL1(parsed.data);
      res.json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

// ── L1 Detail ──────────────────────────────────────────────────

router.get(
  "/l1/:id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id))
        throw new AppError(400, "Invalid anchor ID format");

      const anchor = await getAnchorL1ById(id);
      if (!anchor) throw new AppError(404, "L1 anchor not found");

      res.json({ data: anchor });
    } catch (err) {
      next(err);
    }
  },
);

// ── L1 Proof download ─────────────────────────────────────────

router.get(
  "/l1/:id/proof",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id))
        throw new AppError(400, "Invalid anchor ID format");

      const proofFile = await getProofFilePath("l1", id);
      if (!proofFile)
        throw new AppError(404, "Proof file not found for this L1 anchor");

      const content = await readProofFileSafe(proofFile.file_path, proofFile.file_hash);
      const fileName = `proof_l1_${id}.json`;

      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
      res.send(content);
    } catch (err) {
      next(err);
    }
  },
);

// ── Blockchain Status ─────────────────────────────────────────

router.get(
  "/blockchain/status",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const response = await fetch(`${config.anchoringUrl}/blockchain/status`);
      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      res.json(body);
    } catch (err) {
      if (err instanceof AppError) return next(err);
      if (err instanceof TypeError && (err as Error).message.includes("fetch")) {
        return next(new AppError(503, "Anchoring service unavailable"));
      }
      next(err);
    }
  },
);

// ── Blockchain Retry ──────────────────────────────────────────

router.post(
  "/blockchain/retry",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const layer = req.query.layer ? `?layer=${req.query.layer}` : "";
      const response = await fetch(`${config.anchoringUrl}/trigger/retry${layer}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      res.json(body);
    } catch (err) {
      if (err instanceof AppError) return next(err);
      if (err instanceof TypeError && (err as Error).message.includes("fetch")) {
        return next(new AppError(503, "Anchoring service unavailable"));
      }
      next(err);
    }
  },
);

export default router;

