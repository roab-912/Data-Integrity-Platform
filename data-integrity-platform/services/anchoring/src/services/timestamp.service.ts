import { createHash, randomBytes } from "crypto";
import { config, type TimestampConfig } from "../config";
import { pool } from "../db/client";
import { logger } from "../utils/logger";
import type { PoolClient } from "pg";

// ── Public types ──────────────────────────────────────────────

export interface TimestampToken {
  tsa_url: string;
  hash_algorithm: string;
  hashed_message: string;
  token_base64: string;
  tsa_timestamp: string;
  tsa_serial_number: string | null;
}

// ── ASN.1 DER helpers ─────────────────────────────────────────

/** SHA-256 OID: 2.16.840.1.101.3.4.2.1 */
const SHA256_OID = Buffer.from([
  0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01,
]);

function derLength(length: number): Buffer {
  if (length < 0x80) return Buffer.from([length]);
  if (length < 0x100) return Buffer.from([0x81, length]);
  return Buffer.from([0x82, (length >> 8) & 0xff, length & 0xff]);
}

function derSequence(contents: Buffer): Buffer {
  const len = derLength(contents.length);
  return Buffer.concat([Buffer.from([0x30]), len, contents]);
}

function derInteger(value: Buffer): Buffer {
  // Ensure positive: prepend 0x00 if high bit set
  const padded = value[0] & 0x80 ? Buffer.concat([Buffer.from([0x00]), value]) : value;
  const len = derLength(padded.length);
  return Buffer.concat([Buffer.from([0x02]), len, padded]);
}

function derOid(oidBytes: Buffer): Buffer {
  const len = derLength(oidBytes.length);
  return Buffer.concat([Buffer.from([0x06]), len, oidBytes]);
}

function derOctetString(data: Buffer): Buffer {
  const len = derLength(data.length);
  return Buffer.concat([Buffer.from([0x04]), len, data]);
}

function derBoolean(value: boolean): Buffer {
  return Buffer.from([0x01, 0x01, value ? 0xff : 0x00]);
}

function derNull(): Buffer {
  return Buffer.from([0x05, 0x00]);
}

// ── RFC 3161 TimeStampReq builder ─────────────────────────────

/**
 * Build a RFC 3161 TimeStampReq in DER format.
 *
 * TimeStampReq ::= SEQUENCE {
 *   version        INTEGER { v1(1) },
 *   messageImprint MessageImprint,
 *   nonce          INTEGER OPTIONAL,
 *   certReq        BOOLEAN DEFAULT FALSE
 * }
 *
 * MessageImprint ::= SEQUENCE {
 *   hashAlgorithm  AlgorithmIdentifier (SHA-256),
 *   hashedMessage  OCTET STRING
 * }
 */
function buildTimeStampReq(hashedMessage: Buffer): Buffer {
  const version = derInteger(Buffer.from([0x01]));

  const algorithmId = derSequence(
    Buffer.concat([derOid(SHA256_OID), derNull()]),
  );
  const messageImprint = derSequence(
    Buffer.concat([algorithmId, derOctetString(hashedMessage)]),
  );

  const nonce = derInteger(randomBytes(8));
  const certReq = derBoolean(true);

  return derSequence(
    Buffer.concat([version, messageImprint, nonce, certReq]),
  );
}

// ── RFC 3161 TimeStampResp minimal parser ─────────────────────

/**
 * Minimal parser: extracts status and genTime from a TimeStampResp DER.
 *
 * TimeStampResp ::= SEQUENCE {
 *   status  PKIStatusInfo,
 *   timeStampToken  ContentInfo OPTIONAL
 * }
 *
 * We need the status (first element) and the genTime from TSTInfo
 * which is buried inside the CMS SignedData structure.
 */
interface ParsedTSResp {
  status: number;
  genTime: Date | null;
  serialNumber: string | null;
}

function readDerTag(buf: Buffer, offset: number): { tag: number; length: number; headerSize: number } {
  const tag = buf[offset];
  let length: number;
  let headerSize: number;

  if (buf[offset + 1] < 0x80) {
    length = buf[offset + 1];
    headerSize = 2;
  } else if (buf[offset + 1] === 0x81) {
    length = buf[offset + 2];
    headerSize = 3;
  } else if (buf[offset + 1] === 0x82) {
    length = (buf[offset + 2] << 8) | buf[offset + 3];
    headerSize = 4;
  } else if (buf[offset + 1] === 0x83) {
    length = (buf[offset + 2] << 16) | (buf[offset + 3] << 8) | buf[offset + 4];
    headerSize = 5;
  } else {
    throw new Error(`Unsupported DER length encoding at offset ${offset}`);
  }

  return { tag, length, headerSize };
}

/**
 * Search for GeneralizedTime (tag 0x18) in the DER structure.
 * The first GeneralizedTime found in TSTInfo is genTime.
 */
function findGeneralizedTime(buf: Buffer): Date | null {
  for (let i = 0; i < buf.length - 2; i++) {
    if (buf[i] === 0x18) {
      // Tag for GeneralizedTime
      const len = buf[i + 1];
      if (len > 0 && len < 0x80 && i + 2 + len <= buf.length) {
        const timeStr = buf.subarray(i + 2, i + 2 + len).toString("ascii");
        // Format: YYYYMMDDHHmmSSZ or YYYYMMDDHHmmSS.fffZ
        const match = timeStr.match(
          /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d+))?Z$/,
        );
        if (match) {
          const [, y, mo, d, h, mi, s, ms] = match;
          const date = new Date(
            `${y}-${mo}-${d}T${h}:${mi}:${s}${ms ? "." + ms : ""}Z`,
          );
          if (!isNaN(date.getTime())) return date;
        }
      }
    }
  }
  return null;
}

/**
 * Extract serial number from TSTInfo.
 * TSTInfo starts after the OID 1.2.840.113549.1.9.16.1.4 (id-smime-ct-TSTInfo).
 * The serial number is the third element in TSTInfo SEQUENCE.
 */
function findSerialNumber(buf: Buffer): string | null {
  // Search for the TSTInfo OID: 1.2.840.113549.1.9.16.1.4
  const tstInfoOid = Buffer.from([
    0x06, 0x0b, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d,
    0x01, 0x09, 0x10, 0x01, 0x04,
  ]);
  const oidIdx = buf.indexOf(tstInfoOid);
  if (oidIdx === -1) return null;

  // After the OID, there's an OCTET STRING or [0] containing TSTInfo
  // Search for INTEGER tags after the OID to find the serial number
  // TSTInfo SEQUENCE: version(INT), policy(OID), messageImprint(SEQ), serialNumber(INT), genTime
  // The second INTEGER after the TSTInfo OID start is usually the serial number
  let intCount = 0;
  for (let i = oidIdx + tstInfoOid.length; i < Math.min(buf.length - 2, oidIdx + 200); i++) {
    if (buf[i] === 0x02) {
      // INTEGER tag
      intCount++;
      if (intCount === 2) {
        // This should be the serial number
        const len = buf[i + 1];
        if (len > 0 && len < 0x80) {
          return buf.subarray(i + 2, i + 2 + len).toString("hex");
        }
      }
    }
  }
  return null;
}

function parseTimeStampResp(der: Buffer): ParsedTSResp {
  // Read outer SEQUENCE
  const outer = readDerTag(der, 0);
  if (outer.tag !== 0x30) throw new Error("Invalid TimeStampResp: expected SEQUENCE");

  // Read PKIStatusInfo SEQUENCE
  const statusSeq = readDerTag(der, outer.headerSize);
  if (statusSeq.tag !== 0x30) throw new Error("Invalid PKIStatusInfo");

  // Read status INTEGER inside PKIStatusInfo
  const statusInt = readDerTag(der, outer.headerSize + statusSeq.headerSize);
  if (statusInt.tag !== 0x02) throw new Error("Invalid status INTEGER");

  const statusValue = der[outer.headerSize + statusSeq.headerSize + statusInt.headerSize];

  const genTime = findGeneralizedTime(der);
  const serialNumber = findSerialNumber(der);

  return { status: statusValue, genTime, serialNumber };
}

// ── Service ───────────────────────────────────────────────────

/**
 * Compute SHA-256 of the raw merkle root bytes (32 bytes from hex).
 * This is what we send to the TSA.
 */
function hashForTSA(merkleRoot: string): Buffer {
  const rootBytes = Buffer.from(merkleRoot.replace("0x", ""), "hex");
  return createHash("sha256").update(rootBytes).digest();
}

/**
 * Request a RFC 3161 timestamp from the configured TSA.
 * Returns null if timestamping is disabled or all retries fail.
 */
export async function requestTimestamp(
  merkleRoot: string,
): Promise<TimestampToken | null> {
  const tsaConfig = config.timestamp;
  if (!tsaConfig.enabled) return null;

  const hashedMessage = hashForTSA(merkleRoot);
  const tsReq = buildTimeStampReq(hashedMessage);

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= tsaConfig.retry_count; attempt++) {
    try {
      const response = await fetch(tsaConfig.tsa_url, {
        method: "POST",
        headers: {
          "Content-Type": "application/timestamp-query",
        },
        body: tsReq,
        signal: AbortSignal.timeout(tsaConfig.timeout_ms),
      });

      if (!response.ok) {
        throw new Error(`TSA HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("timestamp-reply")) {
        throw new Error(`Unexpected Content-Type from TSA: ${contentType}`);
      }

      const tsResp = Buffer.from(await response.arrayBuffer());
      const parsed = parseTimeStampResp(tsResp);

      if (parsed.status !== 0) {
        throw new Error(`TSA returned non-zero status: ${parsed.status} (0=granted, 2=rejected)`);
      }

      if (!parsed.genTime) {
        throw new Error("Could not extract genTime from TSA response");
      }

      return {
        tsa_url: tsaConfig.tsa_url,
        hash_algorithm: "sha-256",
        hashed_message: "0x" + hashedMessage.toString("hex"),
        token_base64: tsResp.toString("base64"),
        tsa_timestamp: parsed.genTime.toISOString(),
        tsa_serial_number: parsed.serialNumber,
      };
    } catch (err) {
      lastError = err as Error;
      logger.warn({ attempt, maxAttempts: tsaConfig.retry_count, error: (err as Error).message }, "TSA request attempt failed");
      if (attempt < tsaConfig.retry_count) {
        // Exponential backoff: 1s, 2s, 4s
        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
      }
    }
  }

  logger.error({ merkleRoot, error: lastError?.message }, "All TSA attempts failed — proceeding without timestamp");
  return null;
}

/**
 * Request a timestamp and store it in the database.
 * Returns the token or null if timestamping failed/disabled.
 */
export async function timestampAnchor(
  anchorType: "l2" | "l1",
  anchorId: string,
  merkleRoot: string,
  client?: PoolClient,
): Promise<TimestampToken | null> {
  const token = await requestTimestamp(merkleRoot);
  if (!token) return null;

  const query = `
    INSERT INTO rfc3161_timestamps (anchor_type, anchor_id, tsa_url, hash_algorithm, hashed_message, token, token_base64, tsa_timestamp, tsa_serial_number)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (anchor_type, anchor_id) DO NOTHING
  `;

  const tokenDer = Buffer.from(token.token_base64, "base64");

  const db = client || pool;
  await db.query(query, [
    anchorType,
    anchorId,
    token.tsa_url,
    token.hash_algorithm,
    token.hashed_message,
    tokenDer,
    token.token_base64,
    token.tsa_timestamp,
    token.tsa_serial_number,
  ]);

  return token;
}

/**
 * Retrieve a stored timestamp token for a single anchor.
 */
export async function getTimestampForAnchor(
  anchorType: "l2" | "l1",
  anchorId: string,
): Promise<TimestampToken | null> {
  const result = await pool.query(
    `SELECT tsa_url, hash_algorithm, hashed_message, token_base64, tsa_timestamp, tsa_serial_number
     FROM rfc3161_timestamps
     WHERE anchor_type = $1 AND anchor_id = $2`,
    [anchorType, anchorId],
  );

  if (result.rows.length === 0) return null;
  return rowToToken(result.rows[0]);
}

function rowToToken(row: Record<string, unknown>): TimestampToken {
  return {
    tsa_url: row.tsa_url as string,
    hash_algorithm: row.hash_algorithm as string,
    hashed_message: (row.hashed_message as string).trim(),
    token_base64: row.token_base64 as string,
    tsa_timestamp: row.tsa_timestamp instanceof Date
      ? row.tsa_timestamp.toISOString()
      : row.tsa_timestamp as string,
    tsa_serial_number: row.tsa_serial_number as string | null,
  };
}

/**
 * Bulk-fetch timestamp tokens for multiple anchors in a single query.
 * Returns a map keyed by "l2:<id>" or "l1:<id>", value is null when absent.
 */
export async function getTimestampsForAnchors(
  l2Ids: string[],
  l1Ids: string[],
): Promise<Map<string, TimestampToken | null>> {
  const tsMap = new Map<string, TimestampToken | null>();
  for (const id of l2Ids) tsMap.set(`l2:${id}`, null);
  for (const id of l1Ids) tsMap.set(`l1:${id}`, null);

  if (l2Ids.length === 0 && l1Ids.length === 0) return tsMap;

  const result = await pool.query(
    `SELECT anchor_type, anchor_id,
            tsa_url, hash_algorithm, hashed_message, token_base64, tsa_timestamp, tsa_serial_number
     FROM rfc3161_timestamps
     WHERE (anchor_type = 'l2' AND anchor_id = ANY($1))
        OR (anchor_type = 'l1' AND anchor_id = ANY($2))`,
    [l2Ids.length > 0 ? l2Ids : ["00000000-0000-0000-0000-000000000000"],
     l1Ids.length > 0 ? l1Ids : ["00000000-0000-0000-0000-000000000000"]],
  );

  for (const row of result.rows) {
    tsMap.set(`${row.anchor_type}:${row.anchor_id}`, rowToToken(row));
  }

  return tsMap;
}
