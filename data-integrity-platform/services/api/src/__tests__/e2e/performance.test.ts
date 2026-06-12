/**
 * Performance Test — Write Throughput
 *
 * Measures how many entries/second the API can sustain at different concurrency levels.
 *
 * Test rounds:
 *   1. Baseline — concurrency  1  (sequential latency upper-bound)
 *   2. Load     — concurrency 10  (moderate parallelism)
 *   3. Stress   — concurrency 50  (high parallelism)
 *
 * For each round, PERF_TOTAL_REQUESTS are sent in batches of `concurrency`.
 * Metrics per round:
 *   - writes/s (successful requests only)
 *   - p50 / p95 / p99 latency (ms, successful requests only)
 *   - real error rate (excludes 429 rate-limit retries)
 *   - rate-limit hits (429 retries)
 *
 * Rate limiting:
 *   The API has a rate limiter (default 120 req/min). For meaningful perf results,
 *   set RATE_LIMIT_MAX=10000 in your .env and restart the api container:
 *     docker compose restart api
 *   The test handles 429 responses gracefully (retry after window reset) and
 *   reports rate-limit hits separately from real errors.
 *
 * Configuration (via environment variables):
 *   BASE_URL                API base URL          (default: http://localhost:3000)
 *   ADMIN_API_KEY           Admin API key         (required)
 *   PERF_TOTAL_REQUESTS     Requests per round    (default: 200)
 *   PERF_WARMUP             Warmup request count  (default: 10)
 *   PERF_CONCURRENCIES      Comma-separated list  (default: 1,10,50)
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
const CONCURRENCIES = (process.env.PERF_CONCURRENCIES ?? "1,10,50")
  .split(",")
  .map((s) => parseInt(s.trim(), 10))
  .filter((n) => n > 0);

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

interface WriteResult {
  latencyMs: number;
  rateLimitRetries: number;
}

/**
 * Sends a single POST /api/v1/entries request.
 * Retries automatically on 429 (rate limited) by waiting for the rate limit window
 * to reset, as indicated by the RateLimit-Reset response header.
 * Throws on any non-rate-limit error.
 */
async function writeEntry(index: number): Promise<WriteResult> {
  const MAX_RL_RETRIES = 10;
  let rateLimitRetries = 0;
  const overallStart = performance.now();

  while (rateLimitRetries <= MAX_RL_RETRIES) {
    const reqStart = performance.now();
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
    const reqMs = performance.now() - reqStart;

    if (res.status === 429) {
      // Parse when the rate limit window resets
      const resetHeader =
        res.headers.get("RateLimit-Reset") ??
        res.headers.get("X-RateLimit-Reset");
      const retryAfterHeader = res.headers.get("Retry-After");

      let waitMs = 5_000; // safe default: 5s
      if (retryAfterHeader) {
        waitMs = parseInt(retryAfterHeader, 10) * 1000;
      } else if (resetHeader) {
        const resetEpochMs = parseInt(resetHeader, 10) * 1000;
        waitMs = Math.max(1_000, resetEpochMs - Date.now() + 200);
      }

      await res.text().catch(() => {}); // consume body to free connection
      rateLimitRetries++;
      console.log(
        `  [rate-limit] 429 on entry ${index} — waiting ${(waitMs / 1000).toFixed(1)}s ` +
          `(retry ${rateLimitRetries}/${MAX_RL_RETRIES})`,
      );
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    // Consume body
    await res.text().catch(() => {});

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} after ${reqMs.toFixed(0)}ms`);
    }

    return {
      latencyMs: performance.now() - overallStart, // wall-clock including any RL wait
      rateLimitRetries,
    };
  }

  throw new Error(`Exceeded max rate-limit retries (${MAX_RL_RETRIES}) for entry ${index}`);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return Math.round(sorted[Math.max(0, idx)]);
}

interface RoundResult {
  concurrency: number;
  total: number;
  successes: number;
  realErrors: number;
  rateLimitRetries: number;
  durationMs: number;
  writesPerSec: number;
  p50: number;
  p95: number;
  p99: number;
}

async function runRound(concurrency: number): Promise<RoundResult> {
  const latencies: number[] = [];
  let realErrors = 0;
  let totalRateLimitRetries = 0;
  let dispatched = 0;

  const overallStart = performance.now();

  while (dispatched < TOTAL_REQUESTS) {
    const batchSize = Math.min(concurrency, TOTAL_REQUESTS - dispatched);

    const results = await Promise.allSettled(
      Array.from({ length: batchSize }, (_, i) => writeEntry(dispatched + i)),
    );

    for (const r of results) {
      if (r.status === "fulfilled") {
        latencies.push(r.value.latencyMs);
        totalRateLimitRetries += r.value.rateLimitRetries;
      } else {
        realErrors++;
      }
    }

    dispatched += batchSize;
  }

  const durationMs = performance.now() - overallStart;
  const successes = latencies.length;
  const sorted = [...latencies].sort((a, b) => a - b);

  return {
    concurrency,
    total: TOTAL_REQUESTS,
    successes,
    realErrors,
    rateLimitRetries: totalRateLimitRetries,
    durationMs,
    writesPerSec: parseFloat(((successes / durationMs) * 1000).toFixed(2)),
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
  };
}

function printResult(r: RoundResult): void {
  const sep = "─".repeat(58);
  const realErrorRate = r.total > 0 ? (r.realErrors / r.total) * 100 : 0;

  console.log(`\n${sep}`);
  console.log(`  Concurrency     : ${r.concurrency}`);
  console.log(`  Requests        : ${r.total}`);
  console.log(`  Successes       : ${r.successes}`);
  console.log(`  Real errors     : ${r.realErrors} (${realErrorRate.toFixed(1)}%)`);
  console.log(`  Rate-limit hits : ${r.rateLimitRetries} retries`);
  console.log(`  Duration        : ${(r.durationMs / 1000).toFixed(2)}s`);
  console.log(`  Writes/s        : ${r.writesPerSec}`);
  if (r.successes > 0) {
    console.log(`  Latency p50     : ${r.p50}ms`);
    console.log(`  Latency p95     : ${r.p95}ms`);
    console.log(`  Latency p99     : ${r.p99}ms`);
  }
  if (r.rateLimitRetries > 0) {
    console.log(
      `  ⚠ Rate limiting detected. For accurate results, set RATE_LIMIT_MAX=10000` +
        ` in .env and run: docker compose restart api`,
    );
  }
  console.log(sep);
}

// ── Test Suite ───────────────────────────────────────────────────────────────

describe("Performance: write throughput", () => {
  before(async () => {
    console.log(`\n${"─".repeat(58)}`);
    console.log(`Performance Test — ${new Date().toISOString()}`);
    console.log(`  client_id      : ${CLIENT_ID}`);
    console.log(`  BASE_URL       : ${BASE_URL}`);
    console.log(`  requests/round : ${TOTAL_REQUESTS}`);
    console.log(`  concurrencies  : ${CONCURRENCIES.join(", ")}`);
    console.log(`  warmup         : ${WARMUP_REQUESTS} requests`);
    console.log(`${"─".repeat(58)}`);

    // Create dedicated test client
    const body = await adminRequest("/api/v1/api-keys", {
      method: "POST",
      body: JSON.stringify({ client_id: CLIENT_ID }),
    }) as { data: { api_key: string } };
    clientApiKey = body.data.api_key;
    console.log(`  api_key        : ${clientApiKey.slice(0, 16)}…`);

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

  it(`Round 1 — baseline (concurrency ${CONCURRENCIES[0] ?? 1})`, async () => {
    const concurrency = CONCURRENCIES[0] ?? 1;
    const result = await runRound(concurrency);
    printResult(result);

    const realErrorRate = result.realErrors / result.total;
    assert.ok(result.successes > 0, "Expected at least 1 successful write");
    assert.ok(
      realErrorRate === 0,
      `Real error rate ${(realErrorRate * 100).toFixed(1)}% at concurrency ${concurrency} — ` +
        `${result.realErrors} non-rate-limit errors`,
    );
  });

  it(`Round 2 — load (concurrency ${CONCURRENCIES[1] ?? 10})`, async () => {
    const concurrency = CONCURRENCIES[1] ?? 10;
    const result = await runRound(concurrency);
    printResult(result);

    const realErrorRate = result.realErrors / result.total;
    assert.ok(result.successes > 0, "Expected at least 1 successful write");
    assert.ok(
      realErrorRate < 0.05,
      `Real error rate ${(realErrorRate * 100).toFixed(1)}% exceeds 5% threshold at concurrency ${concurrency}`,
    );
  });

  it(`Round 3 — stress (concurrency ${CONCURRENCIES[2] ?? 50})`, async () => {
    const concurrency = CONCURRENCIES[2] ?? 50;
    const result = await runRound(concurrency);
    printResult(result);

    const realErrorRate = result.realErrors / result.total;
    assert.ok(result.successes > 0, "Expected at least 1 successful write");
    assert.ok(
      realErrorRate < 0.10,
      `Real error rate ${(realErrorRate * 100).toFixed(1)}% exceeds 10% threshold at concurrency ${concurrency}`,
    );
  });
});
