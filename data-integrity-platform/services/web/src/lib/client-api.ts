import { pool } from "./db";
import { decryptSecret, encryptSecret } from "./crypto";
import { apiFetch, apiAdminFetch } from "./api";

// ── Core API resource shapes ───────────────────────────────────

export interface Entry {
  id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  tags: string[];
  sequence_number: number;
  client_sequence_number: number;
  created_at: string;
  first_anchor_l2_id: string | null;
  latest_anchor_l2_id: string | null;
  status: "pending" | "anchored_l2" | "anchored_l1";
}

export interface ListEntriesResult {
  entries: Entry[];
  next_cursor: number | null;
  has_more: boolean;
}

export interface ProofJob {
  job_id: string;
  client_id: string;
  status: "pending" | "generating" | "ready" | "failed";
  filters: Record<string, unknown>;
  entries_count: number | null;
  file_size_bytes: number | null;
  file_hash: string | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface ListJobsResult {
  jobs: ProofJob[];
  next_cursor: string | null;
  has_more: boolean;
}

/** Result of POST /proofs/preview — how many entries a proof would include. */
export interface ProofPreview {
  entries_count: number;
  from: string | null;
  to: string | null;
  tags: string[];
  tags_mode: "and" | "or";
  first_entry_at: string | null;
  last_entry_at: string | null;
}

/** Raised when the user has no provisioned API key (no active subscription). */
export class NoApiKeyError extends Error {
  status = 402;
  constructor() {
    super("Aucun abonnement actif — souscrivez un plan pour écrire des données");
    this.name = "NoApiKeyError";
  }
}

/** Returns the user's decrypted client API key, or null if none provisioned. */
export async function getClientApiKey(userId: string): Promise<string | null> {
  const res = await pool.query<{ api_key_enc: string }>(
    "SELECT api_key_enc FROM user_api_credentials WHERE user_id = $1",
    [userId],
  );
  if (res.rows.length === 0) return null;
  return decryptSecret(res.rows[0].api_key_enc);
}

/** Calls the core API on behalf of the user, using their client key. */
export async function userApiFetch<T>(
  userId: string,
  path: string,
  opts: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<T> {
  const key = await getClientApiKey(userId);
  if (!key) throw new NoApiKeyError();
  return apiFetch<T>(path, key, opts);
}

/**
 * Rotates the user's client API key in place on the core API (preserving the
 * monthly write limit AND the current usage counter), then re-encrypts and
 * stores the new secret. Returns the new raw key (shown once).
 */
export async function rotateClientApiKey(
  userId: string,
  clientId: string,
): Promise<string> {
  const rotated = await apiAdminFetch<{ api_key: string }>(
    `/api/v1/api-keys/${encodeURIComponent(clientId)}/rotate`,
    { method: "POST" },
  );

  await pool.query(
    `INSERT INTO user_api_credentials (user_id, client_id, api_key_enc)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id)
     DO UPDATE SET client_id = EXCLUDED.client_id, api_key_enc = EXCLUDED.api_key_enc`,
    [userId, clientId, encryptSecret(rotated.api_key)],
  );

  return rotated.api_key;
}
