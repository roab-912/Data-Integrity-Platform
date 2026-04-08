# Blockchain Anchoring — Design Spec

**Date:** 2026-04-07
**Status:** Approved

## Context

The data-integrity-platform anchors data entries into Merkle trees at two levels (L2 hourly, L1 daily). Currently, anchoring is local only (DB + proof files). This spec adds real blockchain writes to make the Merkle roots independently verifiable on any EVM chain.

## Design Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Data stored on-chain | `merkle_root` only (`bytes32`) | Sufficient to guarantee integrity, inclusion, non-modification. Minimizes gas. |
| Target chains | Configurable for any EVM chain | L2 likely a local chain, L1 likely Ethereum mainnet, but flexible. |
| Contract governance | Owner-only writes, transferable | Prevents third-party pollution of the registry. |
| Failure handling | Local anchoring proceeds regardless; blockchain writes are decoupled and retried in order | Resilient — system works even if blockchain is unavailable. |
| On-chain verification in `/verify` | No — proofs are self-contained | Proof files include tx_hash, contract_address, chain_id for independent verification by any third party. |
| Contract deployment | Script provided in repo; address configured manually | Prevents accidental deployments; script available for dev/test and first deploy. |

## 1. Smart Contract — `DataIntegrityAnchor`

A single contract deployed once per chain (L2 and L1). Identical bytecode.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
```

### Storage

- `mapping(bytes32 => uint256)` — maps `merkleRoot` to block timestamp (0 = not anchored)
- `address owner` — only address allowed to call `anchorRoot`

### Functions

- `anchorRoot(bytes32 root)` — stores the root with `block.timestamp`. Reverts if root already exists. Only callable by owner. Emits `RootAnchored(bytes32 indexed root, uint256 timestamp)`.
- `getAnchor(bytes32 root) → uint256` — returns the timestamp for a root (0 if not anchored). Public view.
- `transferOwnership(address newOwner)` — transfers owner role. Only callable by current owner.

### Design notes

- `bytes32` is native EVM — no string conversion, minimal gas.
- Uniqueness constraint prevents re-anchoring the same root.
- Event allows indexing anchors via logs without reading storage.

### Location

```
contracts/
  DataIntegrityAnchor.sol
  abi/DataIntegrityAnchor.json   (compiled, committed to repo)
  scripts/
    compile.ts
    deploy.ts
  package.json
  README.md
```

## 2. Database — `blockchain_transactions` Table

```sql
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

### Status lifecycle

`pending` → `submitted` (tx sent, tx_hash known) → `confirmed` (receipt received) or `failed` (error/timeout).

A `failed` transaction can be retried → set back to `pending`.

### Self-contained records

Each row stores `chain`, `chain_id`, `contract_address` so the record remains interpretable even if configuration changes later.

### Interaction with existing tables

When a transaction is `confirmed`, the `tx_hash` field on `anchors_l2` or `anchors_l1` is updated. No structural changes to existing tables.

## 3. Transaction Processor

Lives in the anchoring service. Triggered by a **timer** (default every 30 seconds, configurable).

### Processing logic

1. Fetch the oldest `pending` or `submitted` transaction per layer: `ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED`
2. **If `pending`:** send transaction via ethers.js → set `submitted` with `tx_hash`, increment `attempts`
3. **If `submitted`:** check receipt via `provider.getTransactionReceipt(tx_hash)`. If confirmed → set `confirmed`, populate `block_number`, `block_timestamp`, `gas_used`, `confirmed_at`, update `tx_hash` on `anchors_l2`/`anchors_l1`. If tx disappeared from mempool (configurable timeout, default 10 min) → set `failed`
4. **If `failed`:** not processed automatically. Manual retry via endpoint.

### Order guarantee

Only one transaction is processed at a time per layer. The next `pending` transaction is not processed until the current one is `confirmed` or `failed`.

### L1/L2 independence

Each layer has its own independent queue. A blockage on L1 does not block L2 and vice versa.

### Integration with existing anchoring

At the end of `performAnchorL2()` and `performAnchorL1()`, a `pending` row is inserted into `blockchain_transactions` within the same DB transaction. Local anchoring always succeeds; blockchain write is decoupled.

### Graceful skip

If a layer's blockchain is not configured (`rpc_url`, `private_key`, or `contract_address` missing), the processor silently skips it. Transactions remain `pending` without error.

## 4. ethers.js Integration

### New files in anchoring service

```
services/anchoring/src/blockchain/
  client.ts       # Wallet + Contract instances per layer
  processor.ts    # Ordered queue processor + timer
```

### `client.ts`

- Creates `ethers.JsonRpcProvider` + `ethers.Wallet` per layer from config
- Exposes `ethers.Contract` instance bound to the wallet
- Initialized at service startup, only for layers with complete blockchain config
- Exports `getClient(layer: 'l2' | 'l1'): BlockchainClient | null`

### `processor.ts`

- `processNextTransaction(layer: 'l2' | 'l1')` — the logic from section 3
- `startProcessor()` — launches a `setInterval` per configured layer
- `stopProcessor()` — clean shutdown

### Modifications to `anchor.service.ts`

- End of `performAnchorL2()`: insert `pending` row in `blockchain_transactions` with current config values (chain, chain_id, contract_address)
- End of `performAnchorL1()`: same
- Both within the existing DB transaction

### New endpoints on anchoring service

- `POST /trigger/retry` — sets `failed` transactions back to `pending` (all, or filtered by `?layer=l2|l1`)
- `GET /blockchain/status` — count of pending/submitted/confirmed/failed per layer

### New endpoints on API service (proxy)

- `POST /api/v1/anchors/blockchain/retry` → anchoring `/trigger/retry`
- `GET /api/v1/anchors/blockchain/status` → anchoring `/blockchain/status`

## 5. Proof Files and API Responses

When a blockchain transaction is `confirmed`, anchor objects in proofs and API responses are enriched:

```json
{
  "anchor": {
    "id": "...",
    "chain": "ethereum",
    "chain_id": 1,
    "tx_hash": "0xabc...",
    "block_number": 12345678,
    "block_timestamp": "2026-04-07T15:30:00Z",
    "contract_address": "0xdef...",
    "merkle_root": "0x..."
  }
}
```

Fields `chain_id`, `block_number`, `block_timestamp`, `contract_address` come from the `blockchain_transactions` table. If not yet confirmed on-chain, these fields are `null` — the proof remains cryptographically valid, just not yet verifiable on-chain.

### Independent verification by a third party

With the enriched proof, a third party can:
1. Recalculate `keccak256(deterministicStringify(payload))` → verify `data_hash`
2. Walk the Merkle tree with siblings → verify `merkle_root`
3. Call `getAnchor(merkle_root)` on `contract_address` at `chain_id` → verify root is registered on-chain with its timestamp

## 6. Deployment Script

### Structure

```
contracts/
  package.json          # Dependencies: solc, ethers
  DataIntegrityAnchor.sol
  abi/
    DataIntegrityAnchor.json
  scripts/
    compile.ts          # Compiles .sol → abi/
    deploy.ts           # Deploys contract, prints address
  README.md
```

### Workflow

```bash
cd contracts
npm install
npm run compile                              # → abi/DataIntegrityAnchor.json
npm run deploy -- --rpc-url <URL> --private-key <KEY>  # → prints contract address
```

User then sets `contract_address` in `anchoring.config.json`.

### Docker integration

The anchoring Dockerfile adds: `COPY contracts/abi/ ./contracts/abi/`
The service imports the ABI from this path.

## 7. Configuration Changes

### `anchoring.config.json`

No structural change. The `contract_address` field already exists (currently empty). `chain` and `chain_id` already exist.

### Environment variables (docker-compose)

Already defined: `L2_RPC_URL`, `L2_PRIVATE_KEY`, `L1_RPC_URL`, `L1_PRIVATE_KEY`.

### New optional config

- `BLOCKCHAIN_PROCESSOR_INTERVAL`: polling interval in ms (default 30000)
- `BLOCKCHAIN_TX_TIMEOUT`: time before a `submitted` tx is considered failed in ms (default 600000)
