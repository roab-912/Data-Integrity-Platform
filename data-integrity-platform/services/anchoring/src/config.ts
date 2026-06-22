import fs from "fs";
import path from "path";
import { setHashAlgorithm, type SupportedHashAlgorithm } from "./shared/hash";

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

interface SigningFileConfig {
  enabled: boolean;
  algorithm: "ed25519" | "ecdsa-p256";
  key_path: string;
  public_key_path: string;
  certificate_path: string | null;
}

interface AnchoringFileConfig {
  hash_algorithm?: string;
  timestamp?: TimestampFileConfig;
  signing?: SigningFileConfig;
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

export interface SigningConfig {
  enabled: boolean;
  algorithm: "ed25519" | "ecdsa-p256";
  key_path: string;
  public_key_path: string;
  certificate_path: string | null;
}

function loadFileConfig(): AnchoringFileConfig {
  const configPath = path.resolve(__dirname, "../anchoring.config.json");
  const raw = fs.readFileSync(configPath, "utf-8");
  return JSON.parse(raw);
}

function buildConfig() {
  const file = loadFileConfig();

  const hashAlgo = (process.env.HASH_ALGORITHM || file.hash_algorithm || "keccak-256") as SupportedHashAlgorithm;
  setHashAlgorithm(hashAlgo);

  const tsaDefaults = file.timestamp || {
    enabled: true,
    tsa_url: "https://freetsa.org/tsr",
    hash_algorithm: "sha-256",
    timeout_ms: 15000,
    retry_count: 3,
  };

  return {
    hashAlgorithm: hashAlgo,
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

    signing: {
      enabled: process.env.SIGNING_ENABLED !== undefined
        ? process.env.SIGNING_ENABLED === "true"
        : (file.signing?.enabled ?? true),
      algorithm: (process.env.SIGNING_ALGORITHM || file.signing?.algorithm || "ed25519") as "ed25519" | "ecdsa-p256",
      key_path: process.env.SIGNING_KEY_PATH || file.signing?.key_path || "/data/keys/signing.key",
      public_key_path: process.env.SIGNING_PUBLIC_KEY_PATH || file.signing?.public_key_path || "/data/keys/signing.pub",
      certificate_path: process.env.SIGNING_CERTIFICATE_PATH || file.signing?.certificate_path || null,
    } as SigningConfig,

    l2: {
      cron: {
        enabled: process.env.L2_CRON_ENABLED !== undefined
          ? process.env.L2_CRON_ENABLED === "true"
          : file.l2.cron.enabled,
        schedule: process.env.L2_CRON_SCHEDULE || file.l2.cron.schedule,
        comment: file.l2.cron.comment,
      },
      blockchain: {
        chain: process.env.L2_CHAIN || file.l2.blockchain.chain,
        chain_id: process.env.L2_CHAIN_ID
          ? parseInt(process.env.L2_CHAIN_ID, 10)
          : file.l2.blockchain.chain_id,
        contract_address: process.env.L2_CONTRACT_ADDRESS || file.l2.blockchain.contract_address,
        rpc_url: process.env.L2_RPC_URL || "",
        private_key: process.env.L2_PRIVATE_KEY || "",
      },
    } as LayerConfig,

    l1: {
      cron: {
        enabled: process.env.L1_CRON_ENABLED !== undefined
          ? process.env.L1_CRON_ENABLED === "true"
          : file.l1.cron.enabled,
        schedule: process.env.L1_CRON_SCHEDULE || file.l1.cron.schedule,
        comment: file.l1.cron.comment,
      },
      blockchain: {
        chain: process.env.L1_CHAIN || file.l1.blockchain.chain,
        chain_id: process.env.L1_CHAIN_ID
          ? parseInt(process.env.L1_CHAIN_ID, 10)
          : file.l1.blockchain.chain_id,
        contract_address: process.env.L1_CONTRACT_ADDRESS || file.l1.blockchain.contract_address,
        rpc_url: process.env.L1_RPC_URL || "",
        private_key: process.env.L1_PRIVATE_KEY || "",
      },
    } as LayerConfig,

    processor: {
      interval: parseInt(process.env.BLOCKCHAIN_PROCESSOR_INTERVAL || "30000", 10),
      txTimeout: parseInt(process.env.BLOCKCHAIN_TX_TIMEOUT || "600000", 10),
    },

    internalSecret: process.env.ANCHORING_INTERNAL_SECRET || "",
  };
}

export const config = buildConfig();
