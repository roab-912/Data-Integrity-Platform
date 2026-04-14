import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { config } from "./config";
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

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));

// Documentation
app.use("/docs/api", swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.get("/openapi.json", (_req, res) => res.json(openApiDocument));
app.use("/docs/algorithm", documentationRouter);

// Health check
app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ data: { status: "ok", database: "connected" } });
  } catch {
    res.status(503).json({ error: "Database connection failed" });
  }
});

// Public API routes (no auth required)
app.use("/api/v1/verify", express.json({ limit: "50mb" }), verifyRouter);

// Auth middleware for protected API routes
app.use("/api/v1", authMiddleware);

// Protected routes
app.use("/api/v1/entries", entriesRouter);
app.use("/api/v1/anchors", anchorsRouter);
app.use("/api/v1/api-keys", apiKeysRouter);
app.use("/api/v1/proofs", proofsRouter);

// Error handler
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`API server running on port ${config.port}`);
});
