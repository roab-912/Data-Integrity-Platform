import express from "express";
import cron from "node-cron";
import { config } from "./config";
import { pool } from "./db/client";
import { performAnchorL2, performAnchorL1 } from "./services/anchor.service";
import { getTimestampForAnchor } from "./services/timestamp.service";
import { initClients, verifyRootOnChain } from "./blockchain/client";
import {
  startProcessor,
  stopProcessor,
  retryFailedTransactions,
  getBlockchainStatus,
} from "./blockchain/processor";
import { startProofJobWorker, stopProofJobWorker } from "./services/proof-job.service";

const app = express();
app.use(express.json());

// Health check
app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ error: "Database connection failed" });
  }
});

// Manual trigger L2
let anchoringL2 = false;
app.post("/trigger/l2", async (_req, res) => {
  if (anchoringL2) {
    res.status(409).json({ error: "L2 anchoring already in progress" });
    return;
  }

  anchoringL2 = true;
  try {
    const result = await performAnchorL2();
    res.status(result.anchored ? 201 : 200).json({ data: result });
  } catch (err) {
    console.error("L2 anchor trigger failed:", err);
    res.status(500).json({ error: "L2 anchoring failed" });
  } finally {
    anchoringL2 = false;
  }
});

// Manual trigger L1
let anchoringL1 = false;
app.post("/trigger/l1", async (_req, res) => {
  if (anchoringL1) {
    res.status(409).json({ error: "L1 anchoring already in progress" });
    return;
  }

  anchoringL1 = true;
  try {
    const result = await performAnchorL1();
    res.status(result.anchored ? 201 : 200).json({ data: result });
  } catch (err) {
    console.error("L1 anchor trigger failed:", err);
    res.status(500).json({ error: "L1 anchoring failed" });
  } finally {
    anchoringL1 = false;
  }
});

// Retry failed blockchain transactions
app.post("/trigger/retry", async (req, res) => {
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

// Blockchain transaction status
app.get("/blockchain/status", async (_req, res) => {
  try {
    const status = await getBlockchainStatus();
    res.json({ data: status });
  } catch (err) {
    console.error("Blockchain status failed:", err);
    res.status(500).json({ error: "Failed to fetch status" });
  }
});

// Get RFC 3161 timestamp for an anchor
app.get("/timestamp/:layer/:anchor_id", async (req, res) => {
  try {
    const layer = req.params.layer as "l2" | "l1";
    if (layer !== "l2" && layer !== "l1") {
      res.status(400).json({ error: "Invalid layer, must be 'l2' or 'l1'" });
      return;
    }

    const anchorId = req.params.anchor_id as string;
    const token = await getTimestampForAnchor(layer, anchorId);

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

// Verify a merkle root exists on-chain
app.post("/verify-root", async (req, res) => {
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

// Log blockchain config status
function logBlockchainStatus() {
  const l2 = config.l2.blockchain;
  const l1 = config.l1.blockchain;
  console.log(`L2 blockchain: chain=${l2.chain}, chain_id=${l2.chain_id}, rpc=${l2.rpc_url || "(not configured)"}`);
  console.log(`L1 blockchain: chain=${l1.chain}, chain_id=${l1.chain_id}, rpc=${l1.rpc_url || "(not configured)"}`);
}

// Start server
app.listen(config.port, () => {
  console.log(`Anchoring service running on port ${config.port}`);
  logBlockchainStatus();

  // Initialize blockchain clients and start transaction processor
  initClients();
  startProcessor();
  startProofJobWorker();

  // Setup L2 cron
  if (config.l2.cron.enabled) {
    const schedule = config.l2.cron.schedule;
    console.log(`Cron L2 scheduled: "${schedule}" (${config.l2.cron.comment})`);
    cron.schedule(schedule, async () => {
      if (anchoringL2) {
        console.log("Skipping L2 cron — anchoring already in progress");
        return;
      }
      anchoringL2 = true;
      try {
        console.log("Cron triggered L2 anchoring...");
        const result = await performAnchorL2();
        if (result.anchored) {
          console.log(
            `L2: Anchored ${result.anchor!.entries_count} entries, root: ${result.anchor!.merkle_root}`,
          );
        } else {
          console.log("L2: No pending entries to anchor");
        }
      } catch (err) {
        console.error("Cron L2 anchoring failed:", err);
      } finally {
        anchoringL2 = false;
      }
    });
  } else {
    console.log("Cron L2 disabled — manual trigger only");
  }

  // Setup L1 cron
  if (config.l1.cron.enabled) {
    const schedule = config.l1.cron.schedule;
    console.log(`Cron L1 scheduled: "${schedule}" (${config.l1.cron.comment})`);
    cron.schedule(schedule, async () => {
      if (anchoringL1) {
        console.log("Skipping L1 cron — anchoring already in progress");
        return;
      }
      anchoringL1 = true;
      try {
        console.log("Cron triggered L1 anchoring...");
        const result = await performAnchorL1();
        if (result.anchored) {
          console.log(
            `L1: Anchored ${result.anchor!.l2_anchors_count} L2 anchors (${result.anchor!.entries_count} entries), root: ${result.anchor!.merkle_root}`,
          );
        } else {
          console.log("L1: No L2 anchors to anchor");
        }
      } catch (err) {
        console.error("Cron L1 anchoring failed:", err);
      } finally {
        anchoringL1 = false;
      }
    });
  } else {
    console.log("Cron L1 disabled — manual trigger only");
  }
});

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
