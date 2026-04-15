import express, { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "crypto";
import { config } from "./config";
import { pool } from "./db/client";
import { getTimestampForAnchor } from "./services/timestamp.service";
import { initClients, verifyRootOnChain } from "./blockchain/client";
import {
  startProcessor,
  stopProcessor,
  retryFailedTransactions,
  getBlockchainStatus,
} from "./blockchain/processor";
import { startProofJobWorker, stopProofJobWorker } from "./services/proof-job.service";
import { isAnchoringL2, isAnchoringL1, runAnchorL2, runAnchorL1, setupCronJobs } from "./cron";

const app = express();
app.use(express.json());

// ── Internal secret guard ──────────────────────────────────────
// When ANCHORING_INTERNAL_SECRET is configured, all /trigger/* and
// /verify-root requests must include a matching X-Internal-Secret header.

function internalSecretMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!config.internalSecret) {
    next();
    return;
  }
  const provided = req.headers["x-internal-secret"] as string | undefined;
  if (
    !provided ||
    provided.length !== config.internalSecret.length ||
    !timingSafeEqual(Buffer.from(provided), Buffer.from(config.internalSecret))
  ) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// ── Health ─────────────────────────────────────────────────────

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ error: "Database connection failed" });
  }
});

// ── Manual triggers ────────────────────────────────────────────

app.post("/trigger/l2", internalSecretMiddleware, async (_req, res) => {
  if (isAnchoringL2()) {
    res.status(409).json({ error: "L2 anchoring already in progress" });
    return;
  }
  try {
    const result = await runAnchorL2();
    res.status(result.anchored ? 201 : 200).json({ data: result });
  } catch (err) {
    console.error("L2 anchor trigger failed:", err);
    res.status(500).json({ error: "L2 anchoring failed" });
  }
});

app.post("/trigger/l1", internalSecretMiddleware, async (_req, res) => {
  if (isAnchoringL1()) {
    res.status(409).json({ error: "L1 anchoring already in progress" });
    return;
  }
  try {
    const result = await runAnchorL1();
    res.status(result.anchored ? 201 : 200).json({ data: result });
  } catch (err) {
    console.error("L1 anchor trigger failed:", err);
    res.status(500).json({ error: "L1 anchoring failed" });
  }
});

app.post("/trigger/retry", internalSecretMiddleware, async (req, res) => {
  try {
    const layer = req.query.layer as "l2" | "l1" | undefined;
    if (layer && layer !== "l2" && layer !== "l1") {
      res.status(400).json({ error: "Invalid layer, must be 'l2' or 'l1'" });
      return;
    }
    const count = await retryFailedTransactions(layer);
    res.json({ data: { retried: count } });
  } catch (err) {
    console.error("Retry trigger failed:", err);
    res.status(500).json({ error: "Retry failed" });
  }
});

// ── Blockchain ─────────────────────────────────────────────────

app.get("/blockchain/status", async (_req, res) => {
  try {
    const status = await getBlockchainStatus();
    res.json({ data: status });
  } catch (err) {
    console.error("Blockchain status failed:", err);
    res.status(500).json({ error: "Failed to fetch status" });
  }
});

app.get("/timestamp/:layer/:anchor_id", async (req, res) => {
  try {
    const layer = req.params.layer as "l2" | "l1";
    if (layer !== "l2" && layer !== "l1") {
      res.status(400).json({ error: "Invalid layer, must be 'l2' or 'l1'" });
      return;
    }
    const token = await getTimestampForAnchor(layer, req.params.anchor_id);
    if (!token) {
      res.status(404).json({ error: "No RFC 3161 timestamp found for this anchor" });
      return;
    }
    res.json({ data: token });
  } catch (err) {
    console.error("Get timestamp failed:", err);
    res.status(500).json({ error: "Failed to fetch timestamp" });
  }
});

app.post("/verify-root", internalSecretMiddleware, async (req, res) => {
  try {
    const { layer, merkle_root } = req.body as { layer?: string; merkle_root?: string };
    if (!layer || (layer !== "l2" && layer !== "l1")) {
      res.status(400).json({ error: "Invalid layer, must be 'l2' or 'l1'" });
      return;
    }
    if (!merkle_root || !/^0x[0-9a-fA-F]{64}$/.test(merkle_root)) {
      res.status(400).json({ error: "Invalid merkle_root format" });
      return;
    }
    const result = await verifyRootOnChain(layer, merkle_root);
    if (!result) {
      res.status(503).json({ error: `Blockchain client not configured for ${layer}` });
      return;
    }
    res.json({ data: result });
  } catch (err) {
    console.error("Verify root on-chain failed:", err);
    res.status(500).json({ error: "On-chain verification failed" });
  }
});

// ── Startup ────────────────────────────────────────────────────

app.listen(config.port, () => {
  console.log(`Anchoring service running on port ${config.port}`);
  const l2 = config.l2.blockchain;
  const l1 = config.l1.blockchain;
  console.log(`L2 blockchain: chain=${l2.chain}, chain_id=${l2.chain_id}, rpc=${l2.rpc_url || "(not configured)"}`);
  console.log(`L1 blockchain: chain=${l1.chain}, chain_id=${l1.chain_id}, rpc=${l1.rpc_url || "(not configured)"}`);

  initClients();
  startProcessor();
  startProofJobWorker();
  setupCronJobs();
});

// ── Shutdown ───────────────────────────────────────────────────

process.on("SIGTERM", () => {
  stopProcessor();
  stopProofJobWorker();
  process.exit(0);
});

process.on("SIGINT", () => {
  stopProcessor();
  stopProofJobWorker();
  process.exit(0);
});
