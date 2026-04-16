/**
 * Performance Test — Write Throughput
 *
 * Measures how many entries/second the API can sustain at different concurrency levels.
 *
 * Test rounds:
 *   1. Baseline   — concurrency  1  (sequential upper-bound latency)
 *   2. Load       — concurrency 10  (moderate parallelism)
 *   3. Stress     — concurrency 50  (high parallelism)
 *
 * For each round the test sends PERF_TOTAL_REQUESTS requests in batches of
 * `concurrency`, measures individual latencies, and reports:
 *   - writes/s
 *   - p50 / p95 / p99 latency
 *   - error rate
 *
 * Configuration (via environment variables):
 *   BASE_URL                API base URL          (default: http://localhost:3000)
 *   ADMIN_API_KEY           Admin API key         (required)
 *   PERF_TOTAL_REQUESTS     Requests per round    (default: 200)
 *   PERF_WARMUP             Warmup request count  (default: 10)
 *
 * Usage:
 *   npm run test:perf
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";

// ── Configuration ────────────────────────────────────────────────────────────

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN_KEY = process.env.ADMIN_API_KEY;
const TOTAL_REQUESTS = parseInt(process.env.PERF_TOTAL_REQUESTS ?? "200", 10);
const WARMUP_REQUESTS = parseInt(process.env.PERF_WARMUP ?? "10", 10);

if (!ADMIN_KEY) {
  throw new Error("ADMIN_API_KEY environment variable is required to run performance tests");
}

const CLIENT_ID = `perf-test-${Date.now()}`;
let clientApiKey = "";

// ── Helpers ──────────────────────────────────────────────────────────────────

async function adminRequest(path: string, opts: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": ADMIN_KEY!,
      ...((opts.headers as Record<string, string>) ?? {}),
    },
  });
  const body = await res.json() as unknown;
  if (!res.ok) {
    throw new Error(`${opts.method ?? "GET"} ${path} → ${res.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

/** Send a single entry write and return the round-trip latency in ms. */
async function writeEntry(index: number): Promise<number> {
  const start = performance.now();
  const res = await fetch(`${BASE_URL}/api/v1/entries`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": clientApiKey,
    },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      payload: { perf: true, index, ts: Date.now() },
      tags: ["perf"],
    }),
  });
  const elapsed = performance.now() - start;
  if (!res.ok) {
    // Consume body to avoid connection leaks
    await res.text().catch(() => {});
    throw new Error(`Entry write failed: ${res.status}`);
  }
  return elapsed;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return Math.round(sorted[Math.max(0, idx)]);
}

interface RoundResult {
  concurrency: number;
  total: number;
  errors: number;
  durationMs: number;
  writesPerSec: number;
  p50: number;
  p95: number;
  p99: number;
}

async function runRound(concurrency: number): Promise<RoundResult> {
  const latencies: number[] = [];
  let errors = 0;
  let dispatched = 0;

  const start = performance.now();

  while (dispatched < TOTAL_REQUESTS) {
    const batchSize = Math.min(concurrency, TOTAL_REQUESTS - dispatched);
    const promises = Array.from({ length: batchSize }, (_, i) =>
      writeEntry(dispatched + i)
        .then((ms) => { latencies.push(ms); })
        .catch(() => { errors++; }),
    );
    await Promise.all(promises);
    dispatched += batchSize;
  }

  const durationMs = performance.now() - start;
  const successful = latencies.length;
  const sorted = [...latencies].sort((a, b) => a - b);

  return {
    concurrency,
    total: TOTAL_REQUESTS,
    errors,
    durationMs,
    writesPerSec: parseFloat(((successful / durationMs) * 1000).toFixed(1)),
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
  };
}

function printResult(r: RoundResult): void {
  const sep = "─".repeat(54);
  console.log(`\n${sep}`);
  console.log(`  Concurrency : ${r.concurrency}`);
  console.log(`  Requests    : ${r.total} (${r.errors} errors, ${((r.errors / r.total) * 100).toFixed(1)}% error rate)`);
  console.log(`  Duration    : ${(r.durationMs / 1000).toFixed(2)}s`);
  console.log(`  Writes/s    : ${r.writesPerSec}`);
  console.log(`  Latency p50 : ${r.p50}ms`);
  console.log(`  Latency p95 : ${r.p95}ms`);
  console.log(`  Latency p99 : ${r.p99}ms`);
  console.log(sep);
}

// ── Test Suite ───────────────────────────────────────────────────────────────

describe("Performance: write throughput", () => {
  before(async () => {
    console.log(`\n${"─".repeat(54)}`);
    console.log(`Performance Test — ${new Date().toISOString()}`);
    console.log(`  client_id      : ${CLIENT_ID}`);
    console.log(`  BASE_URL       : ${BASE_URL}`);
    console.log(`  total requests : ${TOTAL_REQUESTS} per round`);
    console.log(`  warmup         : ${WARMUP_REQUESTS} requests`);
    console.log(`${"─".repeat(54)}`);

    // Create dedicated test client
    const body = await adminRequest("/api/v1/api-keys", {
      method: "POST",
      body: JSON.stringify({ client_id: CLIENT_ID }),
    }) as { data: { api_key: string } };
    clientApiKey = body.data.api_key;

    // Warmup: establish connections, warm up DB pool
    console.log(`\n[warmup] Sending ${WARMUP_REQUESTS} sequential requests…`);
    for (let i = 0; i < WARMUP_REQUESTS; i++) {
      await writeEntry(-(i + 1));
    }
    console.log("[warmup] done\n");
  });

  after(async () => {
    try {
      await adminRequest(`/api/v1/api-keys/${CLIENT_ID}`, { method: "DELETE" });
      console.log("\n[cleanup] Performance test API key deleted");
    } catch {
      console.log("\n[cleanup] Key not found or already deleted — OK");
    }
  });

  it("Round 1 — baseline (concurrency 1)", async () => {
    const result = await runRound(1);
    printResult(result);
    assert.equal(
      result.errors,
      0,
      `Expected 0 errors at concurrency 1, got ${result.errors}`,
    );
    assert.ok(result.writesPerSec > 0, "writes/s must be > 0");
  });

  it("Round 2 — load (concurrency 10)", async () => {
    const result = await runRound(10);
    printResult(result);
    const errorRate = result.errors / result.total;
    assert.ok(
      errorRate < 0.05,
      `Error rate ${(errorRate * 100).toFixed(1)}% exceeds 5% threshold at concurrency 10`,
    );
    assert.ok(result.writesPerSec > 0, "writes/s must be > 0");
  });

  it("Round 3 — stress (concurrency 50)", async () => {
    const result = await runRound(50);
    printResult(result);
    const errorRate = result.errors / result.total;
    assert.ok(
      errorRate < 0.10,
      `Error rate ${(errorRate * 100).toFixed(1)}% exceeds 10% threshold at concurrency 50`,
    );
    assert.ok(result.writesPerSec > 0, "writes/s must be > 0");
  });
});
