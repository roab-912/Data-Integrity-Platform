import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { SigningService } from "./signing.service";
import type { SigningConfig } from "../config";

function makeConfig(algorithm: "ed25519" | "ecdsa-p256"): SigningConfig {
  const dir = mkdtempSync(path.join(tmpdir(), "signing-test-"));
  const keyPath = path.join(dir, "signing.key");
  const pubPath = path.join(dir, "signing.pub");

  const { publicKey, privateKey } =
    algorithm === "ed25519"
      ? generateKeyPairSync("ed25519", {
          publicKeyEncoding: { type: "spki", format: "pem" },
          privateKeyEncoding: { type: "pkcs8", format: "pem" },
        })
      : generateKeyPairSync("ec", {
          namedCurve: "P-256",
          publicKeyEncoding: { type: "spki", format: "pem" },
          privateKeyEncoding: { type: "pkcs8", format: "pem" },
        });

  writeFileSync(keyPath, privateKey);
  writeFileSync(pubPath, publicKey);

  return { enabled: true, algorithm, key_path: keyPath, public_key_path: pubPath, certificate_path: null };
}

const sampleProof = {
  version: "1.0",
  type: "client_proof",
  generated_at: "2026-06-22T00:00:00.000Z",
  client_id: "usr_test",
  entries: [{ entry_id: "e1", data_hash: "0xabc" }],
  anchors: { l2: [], l1: [] },
};

for (const algorithm of ["ed25519", "ecdsa-p256"] as const) {
  test(`${algorithm}: a valid signature verifies`, () => {
    const svc = new SigningService(makeConfig(algorithm));
    const sig = svc.sign(sampleProof);
    assert.equal(sig.algorithm, algorithm);
    const signed = { ...sampleProof, signature: sig };
    assert.equal(SigningService.verify(signed, sig), true);
  });

  test(`${algorithm}: a tampered payload is rejected`, () => {
    const svc = new SigningService(makeConfig(algorithm));
    const sig = svc.sign(sampleProof);
    const tampered = JSON.parse(JSON.stringify({ ...sampleProof, signature: sig }));
    tampered.entries[0].data_hash = "0xDEAD";
    assert.equal(SigningService.verify(tampered, sig), false);
  });

  test(`${algorithm}: signed_fields excludes the signature field`, () => {
    const svc = new SigningService(makeConfig(algorithm));
    const sig = svc.sign(sampleProof);
    assert.ok(!sig.signed_fields.includes("signature"));
    assert.deepEqual(sig.signed_fields, Object.keys(sampleProof));
  });
}
