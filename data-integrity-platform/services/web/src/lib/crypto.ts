import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { requireEnv } from "./env";

/**
 * Symmetric encryption for secrets at rest (client API keys).
 * AES-256-GCM with a per-message random IV.
 * Serialised format: <ivB64>.<tagB64>.<cipherB64>
 */

function key(): Buffer {
  const k = Buffer.from(requireEnv("APP_ENCRYPTION_KEY"), "base64");
  if (k.length !== 32) {
    throw new Error("APP_ENCRYPTION_KEY must be 32 bytes (base64-encoded)");
  }
  return k;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${enc.toString("base64")}`;
}

export function decryptSecret(blob: string): string {
  const [ivB64, tagB64, dataB64] = blob.split(".");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted secret format");
  }
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
