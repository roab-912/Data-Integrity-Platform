# Blockchain Anchoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add real blockchain writes to the data-integrity-platform so Merkle roots are verifiable on any EVM chain.

**Architecture:** A Solidity smart contract stores merkle roots on-chain. The anchoring service inserts a `pending` row in a `blockchain_transactions` DB table after each local anchor, then a background processor sends transactions in FIFO order per layer. A `contracts/` directory holds the contract source, compile/deploy scripts, and committed ABI.

**Tech Stack:** Solidity ^0.8.20, ethers.js v6, PostgreSQL, TypeScript, solc (for compilation)

---

## File Map

### New files

| File | Responsibility |
|---|---|
| `contracts/DataIntegrityAnchor.sol` | Smart contract source |
| `contracts/package.json` | solc + ethers + tsx dependencies for compile/deploy |
| `contracts/scripts/compile.ts` | Compiles .sol, writes ABI to `abi/` |
| `contracts/scripts/deploy.ts` | Deploys contract via CLI args |
| `contracts/abi/DataIntegrityAnchor.json` | Compiled ABI (committed) |
| `services/db/init/02-blockchain.sql` | `blockchain_transactions` table DDL |
| `services/anchoring/src/blockchain/client.ts` | ethers.js Wallet + Contract per layer |
| `services/anchoring/src/blockchain/processor.ts` | Ordered tx queue processor + timer |

### Modified files

| File | Change |
|---|---|
| `services/anchoring/src/config.ts` | Add `processorInterval`, `txTimeout` config |
| `services/anchoring/src/services/anchor.service.ts` | Insert `blockchain_transactions` row after anchor |
| `services/anchoring/src/index.ts` | Start/stop processor, add retry + status endpoints |
| `services/anchoring/anchoring.config.json` | Already has `contract_address` — no change needed |
| `services/anchoring/Dockerfile` | Add `COPY contracts/abi/` |
| `services/api/src/config.ts` | No change needed |
| `services/api/src/routes/anchors.ts` | Add blockchain status + retry proxy routes |
| `services/api/src/services/anchor.service.ts` | Enrich anchor responses with blockchain fields |
| `docker-compose.yml` | Add `BLOCKCHAIN_PROCESSOR_INTERVAL`, `BLOCKCHAIN_TX_TIMEOUT` env vars |

---

## Task 1: Smart Contract

**Files:**
- Create: `contracts/DataIntegrityAnchor.sol`

- [ ] **Step 1: Write the smart contract**

Create `contracts/DataIntegrityAnchor.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract DataIntegrityAnchor {
    address public owner;

    mapping(bytes32 => uint256) private _anchors;

    event RootAnchored(bytes32 indexed root, uint256 timestamp);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    constructor() {
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    function anchorRoot(bytes32 root) external onlyOwner {
        require(_anchors[root] == 0, "Root already anchored");
        _anchors[root] = block.timestamp;
        emit RootAnchored(root, block.timestamp);
    }

    function getAnchor(bytes32 root) external view returns (uint256) {
        return _anchors[root];
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid new owner");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }
}
```

- [ ] **Step 2: Commit**

```bash
git add contracts/DataIntegrityAnchor.sol
git commit -m "feat: add DataIntegrityAnchor smart contract"
```

---

## Task 2: Contract Compilation and Deployment Scripts

**Files:**
- Create: `contracts/package.json`
- Create: `contracts/scripts/compile.ts`
- Create: `contracts/scripts/deploy.ts`
- Create: `contracts/abi/DataIntegrityAnchor.json` (generated)

- [ ] **Step 1: Create contracts/package.json**

```json
{
  "name": "data-integrity-contracts",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "compile": "tsx scripts/compile.ts",
    "deploy": "tsx scripts/deploy.ts"
  },
  "dependencies": {
    "ethers": "^6.13.0",
    "solc": "^0.8.28"
  },
  "devDependencies": {
    "tsx": "^4.19.0",
    "@types/node": "^20.14.0",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create contracts/scripts/compile.ts**

```typescript
import fs from "fs";
import path from "path";
import solc from "solc";

const contractPath = path.resolve(__dirname, "../DataIntegrityAnchor.sol");
const source = fs.readFileSync(contractPath, "utf-8");

const input = {
  language: "Solidity",
  sources: {
    "DataIntegrityAnchor.sol": { content: source },
  },
  settings: {
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode.object"],
      },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));

if (output.errors) {
  const errors = output.errors.filter(
    (e: { severity: string }) => e.severity === "error",
  );
  if (errors.length > 0) {
    console.error("Compilation errors:");
    for (const err of errors) {
      console.error(err.formattedMessage);
    }
    process.exit(1);
  }
}

const contract = output.contracts["DataIntegrityAnchor.sol"]["DataIntegrityAnchor"];
const artifact = {
  abi: contract.abi,
  bytecode: "0x" + contract.evm.bytecode.object,
};

const abiDir = path.resolve(__dirname, "../abi");
fs.mkdirSync(abiDir, { recursive: true });
const outPath = path.join(abiDir, "DataIntegrityAnchor.json");
fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2));
console.log(`Compiled successfully → ${outPath}`);
```

- [ ] **Step 3: Create contracts/scripts/deploy.ts**

```typescript
import { ethers } from "ethers";
import fs from "fs";
import path from "path";

function parseArgs(): { rpcUrl: string; privateKey: string } {
  const args = process.argv.slice(2);
  let rpcUrl = "";
  let privateKey = "";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--rpc-url" && args[i + 1]) rpcUrl = args[++i];
    if (args[i] === "--private-key" && args[i + 1]) privateKey = args[++i];
  }

  if (!rpcUrl || !privateKey) {
    console.error("Usage: npm run deploy -- --rpc-url <URL> --private-key <KEY>");
    process.exit(1);
  }

  return { rpcUrl, privateKey };
}

async function main() {
  const { rpcUrl, privateKey } = parseArgs();

  const artifactPath = path.resolve(__dirname, "../abi/DataIntegrityAnchor.json");
  if (!fs.existsSync(artifactPath)) {
    console.error("ABI not found. Run 'npm run compile' first.");
    process.exit(1);
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);

  console.log(`Deploying from ${wallet.address}...`);

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`DataIntegrityAnchor deployed at: ${address}`);
  console.log(`Set this address in anchoring.config.json under contract_address`);
}

main().catch((err) => {
  console.error("Deployment failed:", err);
  process.exit(1);
});
```

- [ ] **Step 4: Install dependencies and compile**

```bash
cd contracts && npm install && npm run compile
```

Expected: `Compiled successfully → .../abi/DataIntegrityAnchor.json`

- [ ] **Step 5: Commit**

```bash
git add contracts/
git commit -m "feat: add contract compile and deploy scripts with ABI"
```

---

## Task 3: Database Migration — `blockchain_transactions` Table

**Files:**
- Create: `services/db/init/02-blockchain.sql`

- [ ] **Step 1: Create the migration file**

Create `services/db/init/02-blockchain.sql`:

```sql
-- Blockchain transaction queue (ordered per layer)
CREATE TABLE blockchain_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    layer VARCHAR(2) NOT NULL CHECK (layer IN ('l2', 'l1')),
    anchor_id UUID NOT NULL,
    merkle_root CHAR(66) NOT NULL,
    chain VARCHAR(50) NOT NULL,
    chain_id INT,
    contract_address VARCHAR(42) NOT NULL,
    tx_hash VARCHAR(66),
    block_number BIGINT,
    block_timestamp TIMESTAMPTZ,
    gas_used BIGINT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'submitted', 'confirmed', 'failed')),
    attempts INT NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ
);

CREATE INDEX idx_blockchain_tx_status ON blockchain_transactions(status, created_at);
CREATE INDEX idx_blockchain_tx_anchor ON blockchain_transactions(layer, anchor_id);
```

- [ ] **Step 2: Commit**

```bash
git add services/db/init/02-blockchain.sql
git commit -m "feat: add blockchain_transactions table migration"
```

---

## Task 4: Anchoring Config — Add Processor Settings

**Files:**
- Modify: `services/anchoring/src/config.ts`

- [ ] **Step 1: Update config to include processor settings**

In `services/anchoring/src/config.ts`, add to the `buildConfig()` return object (after the `l1` block, before the closing `};`):

Replace:

```typescript
    l1: {
      cron: file.l1.cron,
      blockchain: {
        ...file.l1.blockchain,
        rpc_url: process.env.L1_RPC_URL || "",
        private_key: process.env.L1_PRIVATE_KEY || "",
      },
    } as LayerConfig,
  };
```

With:

```typescript
    l1: {
      cron: file.l1.cron,
      blockchain: {
        ...file.l1.blockchain,
        rpc_url: process.env.L1_RPC_URL || "",
        private_key: process.env.L1_PRIVATE_KEY || "",
      },
    } as LayerConfig,

    processor: {
      interval: parseInt(process.env.BLOCKCHAIN_PROCESSOR_INTERVAL || "30000", 10),
      txTimeout: parseInt(process.env.BLOCKCHAIN_TX_TIMEOUT || "600000", 10),
    },
  };
```

- [ ] **Step 2: Commit**

```bash
git add services/anchoring/src/config.ts
git commit -m "feat: add blockchain processor config (interval, txTimeout)"
```

---

## Task 5: Blockchain Client Module

**Files:**
- Create: `services/anchoring/src/blockchain/client.ts`

- [ ] **Step 1: Create the blockchain client**

Create `services/anchoring/src/blockchain/client.ts`:

```typescript
import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { config, type BlockchainConfig } from "../config";

const ABI_PATH = path.resolve(__dirname, "../../../contracts/abi/DataIntegrityAnchor.json");

export interface BlockchainClient {
  provider: ethers.JsonRpcProvider;
  wallet: ethers.Wallet;
  contract: ethers.Contract;
  chainConfig: BlockchainConfig;
}

let artifact: { abi: ethers.InterfaceAbi; bytecode: string } | null = null;

function loadAbi(): ethers.InterfaceAbi {
  if (!artifact) {
    const raw = fs.readFileSync(ABI_PATH, "utf-8");
    artifact = JSON.parse(raw);
  }
  return artifact!.abi;
}

function isLayerConfigured(bc: BlockchainConfig): boolean {
  return !!(bc.rpc_url && bc.private_key && bc.contract_address);
}

function createClient(bc: BlockchainConfig): BlockchainClient {
  const provider = new ethers.JsonRpcProvider(bc.rpc_url);
  const wallet = new ethers.Wallet(bc.private_key, provider);
  const abi = loadAbi();
  const contract = new ethers.Contract(bc.contract_address, abi, wallet);
  return { provider, wallet, contract, chainConfig: bc };
}

const clients: Map<string, BlockchainClient> = new Map();

export function initClients(): void {
  const layers = [
    { key: "l2", bc: config.l2.blockchain },
    { key: "l1", bc: config.l1.blockchain },
  ];

  for (const { key, bc } of layers) {
    if (isLayerConfigured(bc)) {
      clients.set(key, createClient(bc));
      console.log(`Blockchain client initialized for ${key}: chain=${bc.chain}, contract=${bc.contract_address}`);
    } else {
      console.log(`Blockchain client not configured for ${key} — skipping`);
    }
  }
}

export function getClient(layer: "l2" | "l1"): BlockchainClient | null {
  return clients.get(layer) || null;
}
```

- [ ] **Step 2: Verify the ABI path resolves correctly in Docker context**

The Dockerfile will copy the ABI to `./contracts/abi/`. The `__dirname` at runtime will be `/app/dist/blockchain/`, so `../../../contracts/abi/` resolves to `/app/contracts/abi/`. This matches the Docker `COPY` destination.

- [ ] **Step 3: Commit**

```bash
git add services/anchoring/src/blockchain/client.ts
git commit -m "feat: add blockchain client module (ethers.js wallet + contract per layer)"
```

---

## Task 6: Blockchain Transaction Processor

**Files:**
- Create: `services/anchoring/src/blockchain/processor.ts`

- [ ] **Step 1: Create the processor**

Create `services/anchoring/src/blockchain/processor.ts`:

```typescript
import { pool } from "../db/client";
import { config } from "../config";
import { getClient } from "./client";

type Layer = "l2" | "l1";

const anchorTable: Record<Layer, string> = {
  l2: "anchors_l2",
  l1: "anchors_l1",
};

interface TxRow {
  id: string;
  layer: Layer;
  anchor_id: string;
  merkle_root: string;
  tx_hash: string | null;
  status: string;
  created_at: Date;
}

export async function processNextTransaction(layer: Layer): Promise<void> {
  const client = getClient(layer);
  if (!client) return;

  const dbClient = await pool.connect();
  try {
    await dbClient.query("BEGIN");

    const res = await dbClient.query(
      `SELECT id, layer, anchor_id, merkle_root, tx_hash, status, created_at
       FROM blockchain_transactions
       WHERE layer = $1 AND status IN ('pending', 'submitted')
       ORDER BY created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED`,
      [layer],
    );

    if (res.rows.length === 0) {
      await dbClient.query("ROLLBACK");
      return;
    }

    const tx: TxRow = res.rows[0];

    if (tx.status === "pending") {
      await handlePending(dbClient, tx, client);
    } else if (tx.status === "submitted") {
      await handleSubmitted(dbClient, tx, client);
    }

    await dbClient.query("COMMIT");
  } catch (err) {
    await dbClient.query("ROLLBACK");
    console.error(`Blockchain processor error (${layer}):`, err);
  } finally {
    dbClient.release();
  }
}

async function handlePending(
  dbClient: import("pg").PoolClient,
  tx: TxRow,
  bc: import("./client").BlockchainClient,
): Promise<void> {
  try {
    const rootBytes = tx.merkle_root.trim();
    const txResponse = await bc.contract.anchorRoot(rootBytes);

    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'submitted', tx_hash = $1, attempts = attempts + 1
       WHERE id = $2`,
      [txResponse.hash, tx.id],
    );

    console.log(`[${tx.layer}] Transaction submitted: ${txResponse.hash}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'failed', attempts = attempts + 1, last_error = $1
       WHERE id = $2`,
      [message, tx.id],
    );
    console.error(`[${tx.layer}] Transaction failed:`, message);
  }
}

async function handleSubmitted(
  dbClient: import("pg").PoolClient,
  tx: TxRow,
  bc: import("./client").BlockchainClient,
): Promise<void> {
  if (!tx.tx_hash) {
    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'failed', last_error = 'No tx_hash on submitted transaction'
       WHERE id = $1`,
      [tx.id],
    );
    return;
  }

  const receipt = await bc.provider.getTransactionReceipt(tx.tx_hash);

  if (receipt && receipt.status === 1) {
    const block = await bc.provider.getBlock(receipt.blockNumber);
    const blockTimestamp = block
      ? new Date(block.timestamp * 1000).toISOString()
      : null;

    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'confirmed',
           block_number = $1,
           block_timestamp = $2,
           gas_used = $3,
           confirmed_at = NOW()
       WHERE id = $4`,
      [receipt.blockNumber, blockTimestamp, Number(receipt.gasUsed), tx.id],
    );

    // Update the anchor table with tx_hash
    const table = anchorTable[tx.layer as Layer];
    await dbClient.query(
      `UPDATE ${table} SET tx_hash = $1 WHERE id = $2`,
      [tx.tx_hash, tx.anchor_id],
    );

    console.log(`[${tx.layer}] Transaction confirmed: ${tx.tx_hash} (block ${receipt.blockNumber})`);
  } else if (receipt && receipt.status === 0) {
    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'failed', last_error = 'Transaction reverted on-chain'
       WHERE id = $1`,
      [tx.id],
    );
    console.error(`[${tx.layer}] Transaction reverted: ${tx.tx_hash}`);
  } else {
    // No receipt yet — check timeout
    const elapsed = Date.now() - tx.created_at.getTime();
    if (elapsed > config.processor.txTimeout) {
      await dbClient.query(
        `UPDATE blockchain_transactions
         SET status = 'failed', last_error = 'Transaction timed out waiting for receipt'
         WHERE id = $1`,
        [tx.id],
      );
      console.error(`[${tx.layer}] Transaction timed out: ${tx.tx_hash}`);
    }
    // Otherwise, do nothing — will retry on next tick
  }
}

// ── Timer management ────────────────────────────────────────────

const timers: Map<string, ReturnType<typeof setInterval>> = new Map();

export function startProcessor(): void {
  const interval = config.processor.interval;

  for (const layer of ["l2", "l1"] as Layer[]) {
    if (!getClient(layer)) continue;

    const timer = setInterval(async () => {
      try {
        await processNextTransaction(layer);
      } catch (err) {
        console.error(`Processor tick error (${layer}):`, err);
      }
    }, interval);

    timers.set(layer, timer);
    console.log(`Blockchain processor started for ${layer} (interval: ${interval}ms)`);
  }
}

export function stopProcessor(): void {
  for (const [layer, timer] of timers) {
    clearInterval(timer);
    console.log(`Blockchain processor stopped for ${layer}`);
  }
  timers.clear();
}

// ── Retry helper ────────────────────────────────────────────────

export async function retryFailedTransactions(
  layer?: Layer,
): Promise<number> {
  const condition = layer ? "AND layer = $1" : "";
  const values = layer ? [layer] : [];

  const res = await pool.query(
    `UPDATE blockchain_transactions
     SET status = 'pending', last_error = NULL
     WHERE status = 'failed' ${condition}
     RETURNING id`,
    values,
  );

  return res.rowCount || 0;
}

// ── Status helper ───────────────────────────────────────────────

export interface BlockchainStatus {
  layer: string;
  pending: number;
  submitted: number;
  confirmed: number;
  failed: number;
}

export async function getBlockchainStatus(): Promise<BlockchainStatus[]> {
  const res = await pool.query(
    `SELECT layer, status, COUNT(*)::int AS count
     FROM blockchain_transactions
     GROUP BY layer, status
     ORDER BY layer, status`,
  );

  const statusMap = new Map<string, BlockchainStatus>();
  for (const layer of ["l2", "l1"]) {
    statusMap.set(layer, { layer, pending: 0, submitted: 0, confirmed: 0, failed: 0 });
  }

  for (const row of res.rows) {
    const entry = statusMap.get(row.layer);
    if (entry) {
      entry[row.status as keyof Omit<BlockchainStatus, "layer">] = row.count;
    }
  }

  return Array.from(statusMap.values());
}
```

- [ ] **Step 2: Commit**

```bash
git add services/anchoring/src/blockchain/processor.ts
git commit -m "feat: add blockchain transaction processor (ordered queue, retry, status)"
```

---

## Task 7: Wire Processor into Anchoring Service Entry Point

**Files:**
- Modify: `services/anchoring/src/index.ts:1-132`

- [ ] **Step 1: Add imports at top of index.ts**

After the existing import line `import { performAnchorL2, performAnchorL1 } from "./services/anchor.service";` add:

```typescript
import { initClients } from "./blockchain/client";
import {
  startProcessor,
  stopProcessor,
  retryFailedTransactions,
  getBlockchainStatus,
} from "./blockchain/processor";
```

- [ ] **Step 2: Add retry and status endpoints**

After the existing `app.post("/trigger/l1", ...)` block (after line 58), add:

```typescript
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
```

- [ ] **Step 3: Initialize clients and start processor in the `app.listen` callback**

Inside the `app.listen` callback, after `logBlockchainStatus();` (line 71), add:

```typescript
  // Initialize blockchain clients and start transaction processor
  initClients();
  startProcessor();
```

- [ ] **Step 4: Add graceful shutdown at the end of the file**

After the closing `});` of `app.listen` (line 132), add:

```typescript
process.on("SIGTERM", () => {
  stopProcessor();
  process.exit(0);
});

process.on("SIGINT", () => {
  stopProcessor();
  process.exit(0);
});
```

- [ ] **Step 5: Commit**

```bash
git add services/anchoring/src/index.ts
git commit -m "feat: wire blockchain processor, retry and status endpoints into anchoring service"
```

---

## Task 8: Insert Pending Blockchain Transaction After Anchoring

**Files:**
- Modify: `services/anchoring/src/services/anchor.service.ts:49-152` (performAnchorL2)
- Modify: `services/anchoring/src/services/anchor.service.ts:159-268` (performAnchorL1)

- [ ] **Step 1: Add blockchain transaction insert in performAnchorL2**

In `services/anchoring/src/services/anchor.service.ts`, inside `performAnchorL2()`, after the `generateL2ProofFile` call and before `await client.query("COMMIT")` (between lines 125 and 127), add:

```typescript
    // 7. Queue blockchain transaction
    const l2bc = config.l2.blockchain;
    if (l2bc.contract_address) {
      await client.query(
        `INSERT INTO blockchain_transactions (layer, anchor_id, merkle_root, chain, chain_id, contract_address)
         VALUES ('l2', $1, $2, $3, $4, $5)`,
        [anchorId, result.root, l2bc.chain, l2bc.chain_id, l2bc.contract_address],
      );
    }
```

- [ ] **Step 2: Add blockchain transaction insert in performAnchorL1**

In the same file, inside `performAnchorL1()`, after the `generateL1ProofFile` call and before `await client.query("COMMIT")` (between lines 241 and 243), add:

```typescript
    // 8. Queue blockchain transaction
    const l1bc = config.l1.blockchain;
    if (l1bc.contract_address) {
      await client.query(
        `INSERT INTO blockchain_transactions (layer, anchor_id, merkle_root, chain, chain_id, contract_address)
         VALUES ('l1', $1, $2, $3, $4, $5)`,
        [anchorL1Id, result.root, l1bc.chain, l1bc.chain_id, l1bc.contract_address],
      );
    }
```

- [ ] **Step 3: Commit**

```bash
git add services/anchoring/src/services/anchor.service.ts
git commit -m "feat: insert pending blockchain_transactions row after local anchoring"
```

---

## Task 9: API Proxy Routes for Blockchain Status and Retry

**Files:**
- Modify: `services/api/src/routes/anchors.ts`

- [ ] **Step 1: Add blockchain status proxy route**

In `services/api/src/routes/anchors.ts`, after the L1 proof download route (before `export default router;` at line 266), add:

```typescript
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
        headers: { "Content-Type": "application/json" },
      });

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
```

- [ ] **Step 2: Commit**

```bash
git add services/api/src/routes/anchors.ts
git commit -m "feat: add blockchain status and retry proxy routes on API service"
```

---

## Task 10: Enrich Anchor Responses with Blockchain Fields

**Files:**
- Modify: `services/api/src/services/anchor.service.ts`

- [ ] **Step 1: Add helper function to fetch blockchain data for an anchor**

In `services/api/src/services/anchor.service.ts`, after the `getProofFilePath` function (after line 208), add:

```typescript
// ── Blockchain transaction data ───────────────────────────────

export interface BlockchainTxData {
  chain_id: number | null;
  tx_hash: string | null;
  block_number: number | null;
  block_timestamp: string | null;
  contract_address: string | null;
}

export async function getBlockchainTxData(
  layer: "l2" | "l1",
  anchorId: string,
): Promise<BlockchainTxData | null> {
  const result = await pool.query(
    `SELECT chain_id, tx_hash, block_number, block_timestamp, contract_address
     FROM blockchain_transactions
     WHERE layer = $1 AND anchor_id = $2 AND status = 'confirmed'
     ORDER BY confirmed_at DESC
     LIMIT 1`,
    [layer, anchorId],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    chain_id: row.chain_id,
    tx_hash: row.tx_hash,
    block_number: row.block_number ? Number(row.block_number) : null,
    block_timestamp: row.block_timestamp instanceof Date
      ? row.block_timestamp.toISOString()
      : row.block_timestamp,
    contract_address: row.contract_address,
  };
}
```

- [ ] **Step 2: Enrich getEntryL2ProofData to include blockchain fields**

In the same file, in `getEntryL2ProofData` (around line 256), add the blockchain lookup after building the return object. Replace the current return statement (lines 241-268) with:

```typescript
  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  const anchorId = row.anchor_id as string;

  // Fetch blockchain data if available
  const bcData = await getBlockchainTxData("l2", anchorId);

  return {
    entry: {
      id: row.id,
      client_id: row.client_id,
      payload: row.payload,
      data_hash: row.data_hash,
      created_at:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : row.created_at,
      sequence_number: Number(row.sequence_number),
    },
    anchor: {
      id: anchorId,
      chain: row.chain,
      chain_id: bcData?.chain_id ?? null,
      tx_hash: row.tx_hash,
      merkle_root: row.merkle_root,
      tree_size: Number(row.tree_size),
      tree_config: row.tree_config,
      anchored_at:
        row.anchored_at instanceof Date
          ? row.anchored_at.toISOString()
          : row.anchored_at,
      block_number: bcData?.block_number ?? null,
      block_timestamp: bcData?.block_timestamp ?? null,
      contract_address: bcData?.contract_address ?? null,
    },
    leaf_index: row.leaf_index,
    merkle_path: row.merkle_path,
  };
```

- [ ] **Step 3: Enrich getEntryL1ProofData to include blockchain fields**

In the same file, in `getEntryL1ProofData`, replace the return statement (lines 300-317) with:

```typescript
  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  const l1Id = row.l1_id as string;

  // Fetch blockchain data if available
  const bcData = await getBlockchainTxData("l1", l1Id);

  return {
    anchor_l1: {
      id: l1Id,
      chain: row.l1_chain,
      chain_id: bcData?.chain_id ?? null,
      tx_hash: row.l1_tx_hash,
      merkle_root: row.l1_merkle_root,
      tree_size: Number(row.l1_tree_size),
      tree_config: row.l1_tree_config,
      anchored_at:
        row.l1_anchored_at instanceof Date
          ? row.l1_anchored_at.toISOString()
          : row.l1_anchored_at,
      block_number: bcData?.block_number ?? null,
      block_timestamp: bcData?.block_timestamp ?? null,
      contract_address: bcData?.contract_address ?? null,
    },
    anchor_l2_id: row.l2_id,
    l2_merkle_root: (row.l2_merkle_root as string).trim(),
    leaf_index: row.leaf_index,
    merkle_path: row.merkle_path,
  };
```

- [ ] **Step 4: Commit**

```bash
git add services/api/src/services/anchor.service.ts
git commit -m "feat: enrich anchor proof responses with blockchain tx data"
```

---

## Task 11: Update Dockerfile and docker-compose.yml

**Files:**
- Modify: `services/anchoring/Dockerfile`
- Modify: `docker-compose.yml`

- [ ] **Step 1: Update anchoring Dockerfile to include ABI**

In `services/anchoring/Dockerfile`, after the line `COPY services/anchoring/anchoring.config.json ./` (line 9), add:

```dockerfile
COPY contracts/abi/ ./contracts/abi/
```

- [ ] **Step 2: Update docker-compose.yml with new env vars**

In `docker-compose.yml`, in the `anchoring` service `environment` block (after `L1_PRIVATE_KEY`), add:

```yaml
      BLOCKCHAIN_PROCESSOR_INTERVAL: ${BLOCKCHAIN_PROCESSOR_INTERVAL:-30000}
      BLOCKCHAIN_TX_TIMEOUT: ${BLOCKCHAIN_TX_TIMEOUT:-600000}
```

- [ ] **Step 3: Commit**

```bash
git add services/anchoring/Dockerfile docker-compose.yml
git commit -m "feat: add ABI to Docker image, add processor env vars to compose"
```

---

## Task 12: Build Verification

**Files:** None (verification only)

- [ ] **Step 1: Verify anchoring service compiles**

```bash
cd services/anchoring && npm run build
```

Expected: No TypeScript errors.

- [ ] **Step 2: Verify API service compiles**

```bash
cd services/api && npm run build
```

Expected: No TypeScript errors.

- [ ] **Step 3: Verify contract compilation**

```bash
cd contracts && npm run compile
```

Expected: `Compiled successfully → .../abi/DataIntegrityAnchor.json`

- [ ] **Step 4: Commit any build fixes if needed**

If there are type errors, fix them and commit:

```bash
git add -A
git commit -m "fix: resolve build errors from blockchain integration"
```
