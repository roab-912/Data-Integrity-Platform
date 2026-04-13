import { setHashAlgorithm, type SupportedHashAlgorithm } from "./shared/hash";

const hashAlgo = (process.env.HASH_ALGORITHM || "keccak-256") as SupportedHashAlgorithm;
setHashAlgorithm(hashAlgo);

export const config = {
  hashAlgorithm: hashAlgo,
  port: parseInt(process.env.PORT || "3000", 10),
  databaseUrl: process.env.DATABASE_URL || "postgresql://integrity:integrity@localhost:5432/integrity",
  nodeEnv: process.env.NODE_ENV || "development",
  anchoringUrl: process.env.ANCHORING_URL || "http://localhost:3001",
  adminApiKey: process.env.ADMIN_API_KEY || "",
};
