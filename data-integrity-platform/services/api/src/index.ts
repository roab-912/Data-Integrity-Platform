import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import { config } from "./config";
import { logger } from "./utils/logger";
import { pool } from "./db/client";
import entriesRouter from "./routes/entries";
import anchorsRouter from "./routes/anchors";
import verifyRouter from "./routes/verify";
import documentationRouter from "./routes/documentation";
import { errorHandler } from "./middleware/error";
import { openApiDocument } from "./openapi";
import { authMiddleware } from "./middleware/auth";
import apiKeysRouter from "./routes/api-keys";
import proofsRouter from "./routes/proofs";
import adminRouter from "./routes/admin";

const app = express();

// ── HTTP request logging ───────────────────────────────────────
app.use(pinoHttp({ logger }));

// ── Security headers ───────────────────────────────────────────
// CSP disabled only on /docs/* (Swagger UI needs inline scripts)
app.use("/docs", helmet({ contentSecurityPolicy: false }));
app.use(helmet());

// ── CORS ───────────────────────────────────────────────────────
if (config.corsAllowedOrigins) {
  const allowedOrigins = config.corsAllowedOrigins.split(",").map((o) => o.trim()).filter(Boolean);
  app.use(cors({ origin: allowedOrigins, methods: ["GET", "POST", "DELETE"], credentials: true }));
}

// ── Rate limiting ──────────────────────────────────────────────
const generalLimiter = rateLimit({
  windowMs: 60_000,
  max: config.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});

const verifyLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification requests, please try again later." },
});

app.use("/api/v1", generalLimiter);

// ── Body parsing ───────────────────────────────────────────────
app.use(express.json({ limit: "1mb" }));

// ── Documentation ──────────────────────────────────────────────
app.use("/docs/api", swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.get("/openapi.json", (_req, res) => res.json(openApiDocument));
app.use("/docs/algorithm", documentationRouter);

// ── Health check ───────────────────────────────────────────────
app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ data: { status: "ok", database: "connected" } });
  } catch {
    res.status(503).json({ error: "Database connection failed" });
  }
});

// ── Public routes (no auth) ────────────────────────────────────
const maxUploadMb = parseInt(process.env.MAX_UPLOAD_SIZE_MB || "50", 10);
app.use(
  "/api/v1/verify",
  verifyLimiter,
  express.json({ limit: `${maxUploadMb}mb` }),
  verifyRouter,
);

// ── Protected routes ───────────────────────────────────────────
app.use("/api/v1", authMiddleware);
app.use("/api/v1/entries", entriesRouter);
app.use("/api/v1/anchors", anchorsRouter);
app.use("/api/v1/api-keys", apiKeysRouter);
app.use("/api/v1/proofs", proofsRouter);
app.use("/api/v1/admin", adminRouter);

// ── Error handler ──────────────────────────────────────────────
app.use(errorHandler);

app.listen(config.port, () => {
  logger.info({ port: config.port }, "API server started");
});
