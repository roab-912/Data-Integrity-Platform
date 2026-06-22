import {
  generateKeyPairSync,
  createSign,
  createVerify,
  createPrivateKey,
  createPublicKey,
  createHash,
  sign as signOneShot,
  verify as verifyOneShot,
  type KeyObject,
} from "crypto";
import fs from "fs";
import path from "path";
import type { SigningConfig } from "../config";
import { config } from "../config";
import { pool } from "../db/client";
import { logger } from "../utils/logger";

export interface ProofSignature {
  algorithm: "ed25519" | "ecdsa-p256";
  public_key_pem: string;
  signature_base64: string;
  signed_fields: string[];
  certificate_pem?: string | null;
  verification: {
    instructions: string;
  };
}

const SIGN_INSTRUCTIONS =
  "1. Extraire le champ 'signature' du JSON. " +
  "2. Serialiser le reste en JSON canonique (JSON.stringify sans le champ signature). " +
  "3. Verifier la signature avec la cle publique et l'algorithme indique.";

export class SigningService {
  private privateKey: KeyObject;
  private publicKeyPem: string;
  private certificatePem: string | null;
  private algorithm: "ed25519" | "ecdsa-p256";

  constructor(config: SigningConfig) {
    this.algorithm = config.algorithm;
    this.privateKey = createPrivateKey(fs.readFileSync(config.key_path, "utf-8"));
    this.publicKeyPem = fs.readFileSync(config.public_key_path, "utf-8");
    this.certificatePem = config.certificate_path
      ? fs.readFileSync(config.certificate_path, "utf-8")
      : null;
  }

  getFingerprint(): string {
    const hash = createHash("sha256").update(this.publicKeyPem).digest("base64");
    return `SHA256:${hash}`;
  }

  getPublicKeyPem(): string {
    return this.publicKeyPem;
  }

  getAlgorithm(): "ed25519" | "ecdsa-p256" {
    return this.algorithm;
  }

  /**
   * Sign a proof object. The `signature` field (if present) is excluded from the
   * signed payload so that a signed proof verifies by stripping `signature` and
   * re-serialising the remaining fields in the same order.
   */
  sign(proofContent: Record<string, unknown>): ProofSignature {
    const { signature: _omit, ...contentToSign } = proofContent;
    const canonical = JSON.stringify(contentToSign);

    let signatureBuffer: Buffer;
    if (this.algorithm === "ed25519") {
      // Ed25519 is a pure (non-prehash) signature scheme — Node requires the
      // one-shot sign()/verify() API with a null digest, not createSign().
      signatureBuffer = signOneShot(null, Buffer.from(canonical), this.privateKey);
    } else {
      const signer = createSign("SHA256");
      signer.update(canonical);
      signatureBuffer = signer.sign(this.privateKey);
    }

    return {
      algorithm: this.algorithm,
      public_key_pem: this.publicKeyPem,
      signature_base64: signatureBuffer.toString("base64"),
      signed_fields: Object.keys(contentToSign),
      certificate_pem: this.certificatePem,
      verification: { instructions: SIGN_INSTRUCTIONS },
    };
  }

  static verify(
    proofContent: Record<string, unknown>,
    signature: ProofSignature,
  ): boolean {
    const { signature: _omit, ...contentToVerify } = proofContent;
    const canonical = JSON.stringify(contentToVerify);

    const publicKey = createPublicKey(signature.public_key_pem);
    const sigBuffer = Buffer.from(signature.signature_base64, "base64");

    if (signature.algorithm === "ed25519") {
      return verifyOneShot(null, Buffer.from(canonical), publicKey, sigBuffer);
    }
    const verifier = createVerify("SHA256");
    verifier.update(canonical);
    return verifier.verify(publicKey, sigBuffer);
  }

  /** Record the active public key so historical proofs stay verifiable across rotations. */
  async registerKeyInHistory(): Promise<void> {
    const fingerprint = this.getFingerprint();

    const existing = await pool.query(
      "SELECT id FROM signing_keys_history WHERE fingerprint = $1",
      [fingerprint],
    );

    if (existing.rows.length === 0) {
      await pool.query(
        `INSERT INTO signing_keys_history (algorithm, public_key_pem, fingerprint)
         VALUES ($1, $2, $3)`,
        [this.algorithm, this.publicKeyPem, fingerprint],
      );
      logger.info({ fingerprint }, "Signing key registered in history");
    } else {
      logger.info({ fingerprint }, "Signing key already in history");
    }
  }
}

/** Generate a signing key pair on disk if none exists yet. */
export function ensureSigningKeys(cfg: SigningConfig): void {
  if (fs.existsSync(cfg.key_path)) {
    logger.info({ keyPath: cfg.key_path }, "Signing key found");
    return;
  }

  logger.info({ keyPath: cfg.key_path }, "No signing key found, generating");
  fs.mkdirSync(path.dirname(cfg.key_path), { recursive: true });

  const keyPair =
    cfg.algorithm === "ed25519"
      ? generateKeyPairSync("ed25519", {
          publicKeyEncoding: { type: "spki", format: "pem" },
          privateKeyEncoding: { type: "pkcs8", format: "pem" },
        })
      : generateKeyPairSync("ec", {
          namedCurve: "P-256",
          publicKeyEncoding: { type: "spki", format: "pem" },
          privateKeyEncoding: { type: "pkcs8", format: "pem" },
        });

  fs.writeFileSync(cfg.key_path, keyPair.privateKey, { mode: 0o600 });
  fs.writeFileSync(cfg.public_key_path, keyPair.publicKey);
  logger.info({ keyPath: cfg.key_path, publicKeyPath: cfg.public_key_path }, "Signing keys generated");
}

// ── Singleton accessor ─────────────────────────────────────────

let instance: SigningService | null = null;
let initialised = false;

/**
 * Return the process-wide SigningService, or null when signing is disabled.
 * Lazily constructs the service (generating keys if needed) on first use.
 */
export function getSigningService(): SigningService | null {
  if (!config.signing.enabled) return null;
  if (!instance) {
    ensureSigningKeys(config.signing);
    instance = new SigningService(config.signing);
  }
  return instance;
}

/**
 * Initialise signing at startup: ensure keys exist and record the active key in
 * history. Failures are logged but never crash the service — proofs embed their
 * own public key, so generation can proceed even if history is unavailable.
 */
export async function initSigning(): Promise<void> {
  if (initialised) return;
  initialised = true;

  if (!config.signing.enabled) {
    logger.info("Proof signing disabled");
    return;
  }

  try {
    const service = getSigningService();
    if (service) {
      await service.registerKeyInHistory();
      logger.info(
        { algorithm: service.getAlgorithm(), fingerprint: service.getFingerprint() },
        "Proof signing initialised",
      );
    }
  } catch (err) {
    logger.error({ err }, "Signing initialisation failed — proofs will be generated unsigned");
  }
}
