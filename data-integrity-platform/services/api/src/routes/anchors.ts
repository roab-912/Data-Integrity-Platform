import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { config } from "../config";
import {
  listAnchorsL2,
  getAnchorL2ById,
  listAnchorsL1,
  getAnchorL1ById,
} from "../services/anchor.service";
import { AppError } from "../middleware/error";
import { isValidUUID } from "../utils/validation";
import { anchoringHeaders } from "../utils/anchoring-fetch";
import { logAuditEvent } from "../services/audit.service";

const router = Router();

// All anchor routes require admin access
router.use((req: Request, _res: Response, next: NextFunction) => {
  if (!req.isAdmin) {
    return next(new AppError(403, "Admin access required"));
  }
  next();
});

const listAnchorsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().optional(),
  order: z.enum(["asc", "desc"]).default("asc"),
});

// ── L2 Trigger ─────────────────────────────────────────────────

router.post(
  "/l2/trigger",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const response = await fetch(`${config.anchoringUrl}/trigger/l2`, {
        method: "POST",
        headers: anchoringHeaders(),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      logAuditEvent({ action: "anchor.trigger_l2" });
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
        headers: anchoringHeaders(),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      logAuditEvent({ action: "anchor.trigger_l1" });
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
        headers: anchoringHeaders(),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new AppError(
          response.status,
          (body as { error?: string }).error || "Anchoring service error",
        );
      }

      logAuditEvent({
        action: "anchor.retry_blockchain",
        metadata: { layer: req.query.layer ?? "all" },
      });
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

