import { setHashAlgorithm, type SupportedHashAlgorithm } from "./shared/hash";

const hashAlgo = (process.env.HASH_ALGORITHM || "keccak-256") as SupportedHashAlgorithm;
setHashAlgorithm(hashAlgo);

const nodeEnv = process.env.NODE_ENV || "development";
const adminApiKey = process.env.ADMIN_API_KEY || "";

if (nodeEnv === "production" && (!adminApiKey || adminApiKey === "admin-dev-key")) {
  throw new Error(
    "FATAL: ADMIN_API_KEY must be set to a non-default value in production. " +
    "Set the ADMIN_API_KEY environment variable before starting the server.",
  );
}

export const config = {
  hashAlgorithm: hashAlgo,
  port: parseInt(process.env.PORT || "3000", 10),
  databaseUrl: process.env.DATABASE_URL || "postgresql://integrity:integrity@localhost:5432/integrity",
  nodeEnv,
  anchoringUrl: process.env.ANCHORING_URL || "http://localhost:3001",
  adminApiKey,
  corsAllowedOrigins: process.env.CORS_ALLOWED_ORIGINS || "",
  anchoringInternalSecret: process.env.ANCHORING_INTERNAL_SECRET || "",
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || "120", 10),
};
