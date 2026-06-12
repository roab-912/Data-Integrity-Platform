import { Router, Request, Response, NextFunction } from "express";
import { AppError } from "../middleware/error";
import { getAdminStats } from "../services/stats.service";

const router = Router();

// All admin routes require admin access
router.use((req: Request, _res: Response, next: NextFunction) => {
  if (!req.isAdmin) {
    return next(new AppError(403, "Admin access required"));
  }
  next();
});

// ── Platform-wide aggregates for the admin dashboard ───────────
router.get(
  "/stats",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await getAdminStats();
      res.json({ data: stats });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
