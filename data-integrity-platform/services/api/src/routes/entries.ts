import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import multer from "multer";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { createEntry, getEntryById, listEntries } from "../services/entry.service";
import { checkAndIncrementQuota } from "../services/quota.service";
import { AppError } from "../middleware/error";
import { isValidUUID } from "../utils/validation";
import { hashBytes, getHashAlgorithm } from "../shared/hash";

const router = Router();

// ── Multer for file anchoring (hash-only; the file is never stored) ──────
const fileUploadStorage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (_req, file, cb) => {
    cb(null, `anchor-${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`);
  },
});
const maxAnchorUploadBytes = parseInt(process.env.MAX_UPLOAD_SIZE_MB || "50", 10) * 1024 * 1024;
const fileUpload = multer({ storage: fileUploadStorage, limits: { fileSize: maxAnchorUploadBytes } });

function cleanupTempFile(filePath: string | undefined): void {
  if (!filePath) return;
  fs.unlink(filePath).catch(() => { /* best-effort */ });
}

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
  order: z.enum(["asc", "desc"]).default("asc"),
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

      // Check and increment monthly write quota (admin writes are exempt)
      if (!req.isAdmin) {
        const quota = await checkAndIncrementQuota(parsed.data.client_id);
        if (!quota.allowed) {
          throw new AppError(
            402,
            `Quota mensuel d'ecritures depasse : ${quota.used}/${quota.limit} ecritures utilisees ce mois-ci.`,
          );
        }
      }

      const entry = await createEntry(parsed.data.client_id, parsed.data.payload, parsed.data.tags);
      res.status(201).json({ data: entry });
    } catch (err) {
      next(err);
    }
  },
);

// ── Anchor a file (hash-only) ───────────────────────────────────────────
// Computes the file's content hash and stores it as a normal entry whose
// payload is a file descriptor. The file itself is NOT persisted.
router.post(
  "/file",
  fileUpload.single("file"),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const tempPath = req.file?.path;
    try {
      if (!req.file) {
        throw new AppError(400, "No file provided (multipart field 'file' is required)");
      }

      const clientId = (req.body?.client_id ?? "").toString();
      if (!clientId) {
        throw new AppError(400, "client_id is required");
      }
      if (!req.isAdmin && clientId !== req.clientId) {
        throw new AppError(403, "You can only create entries for your own client_id");
      }

      let tags: string[] = [];
      const rawTags = req.body?.tags;
      if (typeof rawTags === "string" && rawTags.trim()) {
        tags = rawTags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
      } else if (Array.isArray(rawTags)) {
        tags = rawTags.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
      }
      tags = [...new Set(tags)].slice(0, 20);

      if (!req.isAdmin) {
        const quota = await checkAndIncrementQuota(clientId);
        if (!quota.allowed) {
          throw new AppError(
            402,
            `Quota mensuel d'ecritures depasse : ${quota.used}/${quota.limit} ecritures utilisees ce mois-ci.`,
          );
        }
      }

      const buffer = await fs.readFile(req.file.path);
      const payload = {
        type: "file",
        filename: req.file.originalname,
        content_hash: hashBytes(buffer),
        content_algo: getHashAlgorithm(),
        size: req.file.size,
        mime: req.file.mimetype || null,
      };

      const entry = await createEntry(clientId, payload, tags);
      res.status(201).json({ data: entry });
    } catch (err) {
      next(err);
    } finally {
      cleanupTempFile(tempPath);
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

export default router;
