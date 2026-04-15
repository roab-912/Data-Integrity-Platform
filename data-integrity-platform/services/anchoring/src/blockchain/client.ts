import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { config, type BlockchainConfig } from "../config";
import { logger } from "../utils/logger";

const ABI_PATH = path.resolve(__dirname, "../../contracts/abi/DataIntegrityAnchor.json");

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
      logger.info({ layer: key, chain: bc.chain, contract: bc.contract_address }, "Blockchain client initialized");
    } else {
      logger.info({ layer: key }, "Blockchain client not configured — skipping");
    }
  }
}

export function getClient(layer: "l2" | "l1"): BlockchainClient | null {
  return clients.get(layer) || null;
}

export interface OnChainVerification {
  exists: boolean;
  timestamp: number;
  chain: string;
  chain_id: number | null;
  contract_address: string;
}

export async function verifyRootOnChain(
  layer: "l2" | "l1",
  merkleRoot: string,
): Promise<OnChainVerification | null> {
  const client = clients.get(layer);
  if (!client) return null;

  const timestamp = await client.contract.getAnchor(merkleRoot);
  const ts = Number(timestamp);

  return {
    exists: ts > 0,
    timestamp: ts,
    chain: client.chainConfig.chain,
    chain_id: client.chainConfig.chain_id,
    contract_address: client.chainConfig.contract_address,
  };
}
