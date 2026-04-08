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

interface AnchoringFileConfig {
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

function loadFileConfig(): AnchoringFileConfig {
  const configPath = path.resolve(__dirname, "../anchoring.config.json");
  const raw = fs.readFileSync(configPath, "utf-8");
  return JSON.parse(raw);
}

function buildConfig() {
  const file = loadFileConfig();

  return {
    port: parseInt(process.env.PORT || "3001", 10),
    databaseUrl:
      process.env.DATABASE_URL ||
      "postgresql://integrity:integrity@localhost:5432/integrity",
    proofDir: process.env.PROOF_DIR || "/data/proofs",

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
