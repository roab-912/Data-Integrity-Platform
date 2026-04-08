import fs from "fs";
import path from "path";

interface CronJob {
  enabled: boolean;
  schedule: string;
  comment: string;
}

interface BlockchainFileConfig {
  chain: string;
  chain_id: number | null;
  contract_address: string;
}

interface LayerFileConfig {
  cron: CronJob;
  blockchain: BlockchainFileConfig;
}

interface TimestampFileConfig {
  enabled: boolean;
  tsa_url: string;
  hash_algorithm: string;
  timeout_ms: number;
  retry_count: number;
}

interface AnchoringFileConfig {
  timestamp?: TimestampFileConfig;
  l2: LayerFileConfig;
  l1: LayerFileConfig;
}

export interface BlockchainConfig {
  chain: string;
  chain_id: number | null;
  contract_address: string;
  rpc_url: string;
  private_key: string;
}

export interface LayerConfig {
  cron: CronJob;
  blockchain: BlockchainConfig;
}

export interface TimestampConfig {
  enabled: boolean;
  tsa_url: string;
  hash_algorithm: string;
  timeout_ms: number;
  retry_count: number;
}

function loadFileConfig(): AnchoringFileConfig {
  const configPath = path.resolve(__dirname, "../anchoring.config.json");
  const raw = fs.readFileSync(configPath, "utf-8");
  return JSON.parse(raw);
}

function buildConfig() {
  const file = loadFileConfig();

  const tsaDefaults = file.timestamp || {
    enabled: true,
    tsa_url: "https://freetsa.org/tsr",
    hash_algorithm: "sha-256",
    timeout_ms: 15000,
    retry_count: 3,
  };

  return {
    port: parseInt(process.env.PORT || "3001", 10),
    databaseUrl:
      process.env.DATABASE_URL ||
      "postgresql://integrity:integrity@localhost:5432/integrity",
    proofDir: process.env.PROOF_DIR || "/data/proofs",

    timestamp: {
      enabled: process.env.TSA_ENABLED !== undefined
        ? process.env.TSA_ENABLED === "true"
        : tsaDefaults.enabled,
      tsa_url: process.env.TSA_URL || tsaDefaults.tsa_url,
      hash_algorithm: tsaDefaults.hash_algorithm,
      timeout_ms: parseInt(process.env.TSA_TIMEOUT_MS || String(tsaDefaults.timeout_ms), 10),
      retry_count: parseInt(process.env.TSA_RETRY_COUNT || String(tsaDefaults.retry_count), 10),
    } as TimestampConfig,

    l2: {
      cron: file.l2.cron,
      blockchain: {
        ...file.l2.blockchain,
        rpc_url: process.env.L2_RPC_URL || "",
        private_key: process.env.L2_PRIVATE_KEY || "",
      },
    } as LayerConfig,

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
}

export const config = buildConfig();
