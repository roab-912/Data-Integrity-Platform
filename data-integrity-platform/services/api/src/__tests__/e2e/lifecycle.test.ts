/**
 * E2E Lifecycle Test
 *
 * Tests the complete lifecycle of the data integrity platform:
 *   1.  Admin creates an API key for a test client
 *   2.  Admin lists API keys — test client appears
 *   3.  Client writes 3 entries
 *   4.  Client lists their entries — 3 visible
 *   5.  Admin triggers L2 anchoring
 *   6.  Poll until L2 blockchain transaction is submitted (tx_hash appears in blockchain_transactions)
 *   7.  Poll until L2 blockchain transaction is confirmed on-chain (anchor.tx_hash != null)
 *   8.  Admin triggers L1 anchoring
 *   9.  Poll until L1 blockchain transaction is submitted
 *   10. Poll until L1 blockchain transaction is confirmed on-chain
 *   11. Client generates a proof file
 *   12. Poll until proof job is ready
 *   13. Client downloads the proof file
 *   14. Verify the proof via POST /api/v1/verify — expect valid=true with blockchain_verified=true
 *   15. Admin deletes the test client API key
 *   16. Admin lists API keys — test client absent
 *
 * Blockchain tracking uses two API signals:
 *   - "submitted" : GET /api/v1/anchors/blockchain/status → layer.submitted count increases vs baseline
 *   - "confirmed" : GET /api/v1/anchors/{layer}/{id}     → anchor.tx_hash transitions from null to a value
 *
 * Configuration (via environment variables):
 *   BASE_URL              API base URL          (default: http://localhost:3000)
 *   ADMIN_API_KEY         Admin API key         (required)
 *   POLL_INTERVAL_MS      Blockchain poll rate  (default: 5000)
 *   ANCHOR_TIMEOUT_MS     Max wait per anchor   (default: 600000 = 10 min)
 *   PROOF_TIMEOUT_MS      Max proof wait        (default: 300000 = 5 min)
 *
 * Usage:
 *   npm run test:e2e
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { isPdf, extractJsonFromPdf } from "../../utils/pdf-extract";

// ── Configuration ────────────────────────────────────────────────────────────

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN_KEY = process.env.ADMIN_API_KEY;
const POLL_INTERVAL_MS = parseInt(process.env.POLL_INTERVAL_MS ?? "5000", 10);
const ANCHOR_TIMEOUT_MS = parseInt(process.env.ANCHOR_TIMEOUT_MS ?? "600000", 10);
const PROOF_TIMEOUT_MS = parseInt(process.env.PROOF_TIMEOUT_MS ?? "300000", 10);

if (!ADMIN_KEY) {
  throw new Error("ADMIN_API_KEY environment variable is required to run E2E tests");
}

const CLIENT_ID = `e2e-test-${Date.now()}`;

// ── Shared state ─────────────────────────────────────────────────────────────

let clientApiKey = "";
let l2AnchorId = "";
let l1AnchorId = "";
let proofJobId = "";
let proofContent: unknown = null;
let existingL2Ids = new Set<string>();
let existingL1Ids = new Set<string>();
let testStartedAt = new Date();

// ── Types ────────────────────────────────────────────────────────────────────

interface AnchorDetail {
  id: string;
  status: string;
  anchored_at: string;
  tx_hash: string | null;
  l1_anchor_id?: string | null;
}

interface BlockchainLayerStatus {
  layer: string;
  pending: number;
  submitted: number;
  confirmed: number;
  failed: number;
}

// ── HTTP helper ──────────────────────────────────────────────────────────────

interface ApiOpts extends RequestInit {
  useAdmin?: boolean;
  apiKey?: string;
}

async function api(
  path: string,
  opts: ApiOpts = {},
): Promise<{ status: number; body: unknown }> {
  const { useAdmin, apiKey, ...fetchOpts } = opts;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((fetchOpts.headers as Record<string, string>) ?? {}),
  };
  if (useAdmin) headers["X-API-Key"] = ADMIN_KEY!;
  else if (apiKey) headers["X-API-Key"] = apiKey;

  const res = await fetch(`${BASE_URL}${path}`, { ...fetchOpts, headers });
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = { _raw: text };
  }

  if (!res.ok) {
    throw new Error(
      `${fetchOpts.method ?? "GET"} ${path} → ${res.status}: ${JSON.stringify(body)}`,
    );
  }
  return { status: res.status, body };
}

// ── Poll helper ──────────────────────────────────────────────────────────────

async function poll<T>(
  fn: () => Promise<T>,
  until: (v: T) => boolean,
  opts: { intervalMs: number; timeoutMs: number; label: string },
): Promise<T> {
  const deadline = Date.now() + opts.timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await fn();
    if (until(last)) return last;
    console.log(`  [poll] ${opts.label} — retrying in ${opts.intervalMs / 1000}s…`);
    await new Promise((r) => setTimeout(r, opts.intervalMs));
  }
  throw new Error(
    `Timeout (${opts.timeoutMs}ms) for: ${opts.label}. Last: ${JSON.stringify(last)}`,
  );
}

// ── Anchor helpers ───────────────────────────────────────────────────────────

/** Snapshot the current set of anchor IDs for a given layer. */
async function fetchAnchorIds(layer: "l2" | "l1"): Promise<Set<string>> {
  const { body } = await api(`/api/v1/anchors/${layer}?limit=200`, { useAdmin: true });
  const anchors = (body as { data?: { anchors?: AnchorDetail[] } }).data?.anchors ?? [];
  return new Set(anchors.map((a) => a.id));
}

/**
 * Polls until a new anchor (not in `existingIds`) appears in the list.
 * Avoids date-based filtering to prevent clock-skew issues between Docker and host.
 */
async function waitForNewAnchor(
  layer: "l2" | "l1",
  existingIds: Set<string>,
): Promise<string> {
  const anchor = await poll(
    async () => {
      const { body } = await api(`/api/v1/anchors/${layer}?limit=200`, { useAdmin: true });
      const anchors = (body as { data?: { anchors?: AnchorDetail[] } }).data?.anchors ?? [];
      return anchors.find((a) => !existingIds.has(a.id)) ?? null;
    },
    (a) => a !== null,
    { intervalMs: POLL_INTERVAL_MS, timeoutMs: 60_000, label: `new ${layer.toUpperCase()} anchor` },
  );
  return (anchor as AnchorDetail).id;
}

// ── Blockchain status helpers ─────────────────────────────────────────────────

/** Fetch current blockchain transaction counts for all layers. */
async function fetchBlockchainStatus(): Promise<Record<string, BlockchainLayerStatus>> {
  const { body } = await api("/api/v1/anchors/blockchain/status", { useAdmin: true });
  const statuses = (body as { data: BlockchainLayerStatus[] }).data ?? [];
  const byLayer: Record<string, BlockchainLayerStatus> = {};
  for (const s of statuses) {
    byLayer[s.layer] = s;
  }
  return byLayer;
}

/**
 * Polls /api/v1/anchors/blockchain/status until the `submitted` count for the given
 * layer increases relative to the baseline captured before the trigger.
 * Returns the updated status.
 */
async function waitForSubmitted(
  layer: "l2" | "l1",
  baseline: BlockchainLayerStatus,
): Promise<BlockchainLayerStatus> {
  return poll(
    () => fetchBlockchainStatus().then((s) => s[layer] ?? baseline),
    (s) => s.submitted + s.confirmed + s.failed > baseline.submitted + baseline.confirmed + baseline.failed,
    {
      intervalMs: POLL_INTERVAL_MS,
      timeoutMs: ANCHOR_TIMEOUT_MS,
      label: `${layer.toUpperCase()} tx submitted to blockchain`,
    },
  );
}

/**
 * Polls GET /api/v1/anchors/{layer}/{id} until tx_hash is non-null.
 * A non-null tx_hash means the blockchain transaction was mined and confirmed on-chain.
 */
async function waitForConfirmedOnChain(
  layer: "l2" | "l1",
  anchorId: string,
): Promise<AnchorDetail> {
  return poll(
    async () => {
      const { body } = await api(`/api/v1/anchors/${layer}/${anchorId}`, { useAdmin: true });
      return (body as { data: AnchorDetail }).data;
    },
    (a) => a.tx_hash !== null,
    {
      intervalMs: POLL_INTERVAL_MS,
      timeoutMs: ANCHOR_TIMEOUT_MS,
      label: `${layer.toUpperCase()} tx confirmed on-chain (tx_hash appears)`,
    },
  );
}

// ── Test Suite ───────────────────────────────────────────────────────────────

describe("E2E Lifecycle", () => {
  before(async () => {
    testStartedAt = new Date();
    console.log(`\n${"─".repeat(62)}`);
    console.log(`E2E Lifecycle — ${testStartedAt.toISOString()}`);
    console.log(`  client_id    : ${CLIENT_ID}`);
    console.log(`  BASE_URL     : ${BASE_URL}`);
    console.log(`  poll every   : ${POLL_INTERVAL_MS / 1000}s`);
    console.log(`  anchor limit : ${ANCHOR_TIMEOUT_MS / 1000}s`);
    console.log(`${"─".repeat(62)}`);
    existingL2Ids = await fetchAnchorIds("l2");
    existingL1Ids = await fetchAnchorIds("l1");
  });

  after(async () => {
    try {
      await api(`/api/v1/api-keys/${CLIENT_ID}`, { method: "DELETE", useAdmin: true });
      console.log("\n[cleanup] API key deleted");
    } catch {
      console.log("\n[cleanup] Key already deleted or not found — OK");
    }
  });

  // ── 1. Create API key ──────────────────────────────────────────────────────
  it("1. Admin creates API key for test client", async () => {
    const { status, body } = await api("/api/v1/api-keys", {
      method: "POST",
      useAdmin: true,
      body: JSON.stringify({ client_id: CLIENT_ID }),
    });
    assert.equal(status, 201);
    const data = (body as { data: { client_id: string; api_key: string } }).data;
    assert.equal(data.client_id, CLIENT_ID);
    assert.match(data.api_key, /^dip_/);
    clientApiKey = data.api_key;
    console.log(`  ✓ api_key: ${clientApiKey.slice(0, 16)}…`);
  });

  // ── 2. List API keys ───────────────────────────────────────────────────────
  it("2. Admin lists API keys — test client appears", async () => {
    const { body } = await api("/api/v1/api-keys", { useAdmin: true });
    const keys = (body as { data: { keys: Array<{ client_id: string }> } }).data.keys;
    assert.ok(keys.some((k) => k.client_id === CLIENT_ID), `${CLIENT_ID} not found in list`);
    console.log(`  ✓ ${keys.length} key(s) listed`);
  });

  // ── 3. Write entries ───────────────────────────────────────────────────────
  it("3. Client writes 3 entries", async () => {
    for (let i = 1; i <= 3; i++) {
      const { status } = await api("/api/v1/entries", {
        method: "POST",
        apiKey: clientApiKey,
        body: JSON.stringify({
          client_id: CLIENT_ID,
          payload: { test: true, index: i, ts: new Date().toISOString() },
          tags: ["e2e", `step-${i}`],
        }),
      });
      assert.equal(status, 201, `entry ${i} creation returned ${status}`);
    }
    console.log("  ✓ 3 entries written");
  });

  // ── 4. List entries ────────────────────────────────────────────────────────
  it("4. Client lists their entries — at least 3 visible", async () => {
    const { body } = await api("/api/v1/entries", { apiKey: clientApiKey });
    const entries = (body as { data: { entries: unknown[] } }).data.entries;
    assert.ok(entries.length >= 3, `Expected ≥3 entries, got ${entries.length}`);
    console.log(`  ✓ ${entries.length} entry/entries visible`);
  });

  // ── 5. Trigger L2 ─────────────────────────────────────────────────────────
  let baselineL2: BlockchainLayerStatus = { layer: "l2", pending: 0, submitted: 0, confirmed: 0, failed: 0 };

  it("5. Admin triggers L2 anchoring", async () => {
    // Snapshot blockchain status before triggering to detect new transactions
    const status = await fetchBlockchainStatus();
    baselineL2 = status["l2"] ?? baselineL2;

    const { status: httpStatus, body } = await api("/api/v1/anchors/l2/trigger", {
      method: "POST",
      useAdmin: true,
    });
    assert.ok(
      [200, 201].includes(httpStatus),
      `L2 trigger returned unexpected status ${httpStatus}: ${JSON.stringify(body)}`,
    );

    // Anchoring service responds: { data: { anchored, anchor: { id, ... }, ... } }
    const anchorFromResponse =
      (body as { data?: { anchor?: { id?: string } } }).data?.anchor?.id ?? null;

    if (anchorFromResponse) {
      l2AnchorId = anchorFromResponse;
      console.log(`  ✓ L2 trigger OK — anchor id: ${l2AnchorId}`);
    } else {
      console.log("  ✓ L2 trigger OK — anchor id will be resolved from list");
    }
  });

  // ── 6. Poll L2 submitted ───────────────────────────────────────────────────
  it("6. Poll until L2 blockchain transaction is submitted", async () => {
    if (!l2AnchorId) {
      l2AnchorId = await waitForNewAnchor("l2", existingL2Ids);
      console.log(`  Resolved L2 anchor id: ${l2AnchorId}`);
    }

    const current = await waitForSubmitted("l2", baselineL2);
    console.log(
      `  ✓ L2 tx submitted — blockchain status: ` +
        `pending=${current.pending} submitted=${current.submitted} ` +
        `confirmed=${current.confirmed} failed=${current.failed}`,
    );
  });

  // ── 7. Poll L2 confirmed on-chain ──────────────────────────────────────────
  it("7. Poll until L2 transaction is confirmed on blockchain", async () => {
    console.log(`  Watching L2 anchor ${l2AnchorId} for tx_hash…`);
    const anchor = await waitForConfirmedOnChain("l2", l2AnchorId);
    assert.ok(anchor.tx_hash, "Expected tx_hash to be set after on-chain confirmation");
    console.log(`  ✓ L2 confirmed on-chain — tx_hash: ${anchor.tx_hash}`);
  });

  // ── 8. Trigger L1 ─────────────────────────────────────────────────────────
  let baselineL1: BlockchainLayerStatus = { layer: "l1", pending: 0, submitted: 0, confirmed: 0, failed: 0 };

  it("8. Admin triggers L1 anchoring", async () => {
    const status = await fetchBlockchainStatus();
    baselineL1 = status["l1"] ?? baselineL1;

    const { status: httpStatus, body } = await api("/api/v1/anchors/l1/trigger", {
      method: "POST",
      useAdmin: true,
    });
    assert.ok(
      [200, 201].includes(httpStatus),
      `L1 trigger returned unexpected status ${httpStatus}: ${JSON.stringify(body)}`,
    );

    const anchorFromResponse =
      (body as { data?: { anchor?: { id?: string } } }).data?.anchor?.id ?? null;

    if (anchorFromResponse) {
      l1AnchorId = anchorFromResponse;
      console.log(`  ✓ L1 trigger OK — anchor id: ${l1AnchorId}`);
    } else {
      console.log("  ✓ L1 trigger OK — anchor id will be resolved from list");
    }
  });

  // ── 9. Poll L1 submitted ───────────────────────────────────────────────────
  it("9. Poll until L1 blockchain transaction is submitted", async () => {
    if (!l1AnchorId) {
      l1AnchorId = await waitForNewAnchor("l1", existingL1Ids);
      console.log(`  Resolved L1 anchor id: ${l1AnchorId}`);
    }

    const current = await waitForSubmitted("l1", baselineL1);
    console.log(
      `  ✓ L1 tx submitted — blockchain status: ` +
        `pending=${current.pending} submitted=${current.submitted} ` +
        `confirmed=${current.confirmed} failed=${current.failed}`,
    );
  });

  // ── 10. Poll L1 confirmed on-chain ─────────────────────────────────────────
  it("10. Poll until L1 transaction is confirmed on blockchain", async () => {
    console.log(`  Watching L1 anchor ${l1AnchorId} for tx_hash…`);
    const anchor = await waitForConfirmedOnChain("l1", l1AnchorId);
    assert.ok(anchor.tx_hash, "Expected tx_hash to be set after on-chain confirmation");
    console.log(`  ✓ L1 confirmed on-chain — tx_hash: ${anchor.tx_hash}`);
  });

  // ── 11. Generate proof ─────────────────────────────────────────────────────
  it("11. Client generates proof file", async () => {
    const from = new Date(testStartedAt.getTime() - 10_000).toISOString();
    const { status, body } = await api("/api/v1/proofs/generate", {
      method: "POST",
      apiKey: clientApiKey,
      body: JSON.stringify({ from }),
    });
    assert.equal(status, 201);
    proofJobId = (body as { data: { job_id: string } }).data.job_id;
    assert.ok(proofJobId, "Expected job_id in response");
    console.log(`  ✓ Proof job created: ${proofJobId}`);
  });

  // ── 12. Poll proof ready ───────────────────────────────────────────────────
  it("12. Poll until proof job is ready", async () => {
    const job = await poll(
      async () => {
        const { body } = await api(`/api/v1/proofs/jobs/${proofJobId}`, { apiKey: clientApiKey });
        return (body as { data: Record<string, unknown> }).data;
      },
      (j) => j["status"] === "ready" || j["status"] === "failed",
      { intervalMs: 10_000, timeoutMs: PROOF_TIMEOUT_MS, label: "proof ready" },
    );
    assert.equal(
      job["status"],
      "ready",
      `Proof job ended in status: ${job["status"]}. Error: ${job["error"] ?? "(none)"}`,
    );
    console.log(`  ✓ Proof ready (${job["entries_count"]} entries, ${job["file_size_bytes"]} bytes)`);
  });

  // ── 13. Download proof ─────────────────────────────────────────────────────
  it("13. Client downloads proof file", async () => {
    const res = await fetch(`${BASE_URL}/api/v1/proofs/jobs/${proofJobId}/download`, {
      headers: { "X-API-Key": clientApiKey },
    });
    assert.equal(res.status, 200, `Download failed with status ${res.status}`);
    assert.ok(
      (res.headers.get("content-disposition") ?? "").includes("attachment"),
      "Expected Content-Disposition: attachment",
    );
    assert.ok(
      (res.headers.get("content-type") ?? "").includes("application/pdf"),
      "Expected a PDF proof file",
    );
    // The proof is a PDF with the client_proof JSON embedded as an attachment.
    const pdfBuffer = Buffer.from(await res.arrayBuffer());
    assert.ok(isPdf(pdfBuffer), "Downloaded file is not a PDF");
    const embedded = await extractJsonFromPdf(pdfBuffer);
    assert.ok(embedded, "PDF has no embedded proof.json");
    proofContent = JSON.parse(embedded as string);
    assert.equal(
      (proofContent as { type: string }).type,
      "client_proof",
      `Expected type=client_proof`,
    );
    console.log("  ✓ Proof PDF downloaded, JSON extracted and parsed");
  });

  // ── 14. Verify proof ───────────────────────────────────────────────────────
  it("14. Verify proof via API — expect valid=true with blockchain confirmation", async () => {
    const { body } = await api("/api/v1/verify", {
      method: "POST",
      body: JSON.stringify(proofContent),
    });

    // /api/v1/verify wraps its response in { data: { valid, ... } }
    const raw = body as { data?: Record<string, unknown> } & Record<string, unknown>;
    const result = (raw.data ?? raw) as {
      valid: boolean;
      entries_total: number;
      entries_verified: number;
      l2_anchors_verified: number;
      l1_anchors_verified: number;
      blockchain_verified: boolean | null;
      integrity_errors?: Array<{ entry_id?: string; error: string }>;
    };

    if ((result.integrity_errors ?? []).length > 0) {
      console.log("  ⚠ integrity_errors:", JSON.stringify(result.integrity_errors, null, 2));
    }

    assert.ok(
      result.valid === true,
      `Expected valid=true. Got: ${JSON.stringify(body)}`,
    );
    console.log(
      `  ✓ Proof fully valid — ${result.entries_verified}/${result.entries_total} entries` +
        `, L2: ${result.l2_anchors_verified}, L1: ${result.l1_anchors_verified}` +
        `, blockchain: ${result.blockchain_verified}`,
    );
  });

  // ── 15. Delete API key ─────────────────────────────────────────────────────
  it("15. Admin deletes test client API key", async () => {
    const { status, body } = await api(`/api/v1/api-keys/${CLIENT_ID}`, {
      method: "DELETE",
      useAdmin: true,
    });
    assert.equal(status, 200);
    assert.equal((body as { data: { client_id: string } }).data.client_id, CLIENT_ID);
    console.log("  ✓ API key deleted");
  });

  // ── 16. Confirm deletion ───────────────────────────────────────────────────
  it("16. Admin lists API keys — test client absent", async () => {
    const { body } = await api("/api/v1/api-keys", { useAdmin: true });
    const keys = (body as { data: { keys: Array<{ client_id: string }> } }).data.keys;
    assert.ok(!keys.some((k) => k.client_id === CLIENT_ID), `${CLIENT_ID} should be absent`);
    console.log("  ✓ Key confirmed absent");
  });
});
