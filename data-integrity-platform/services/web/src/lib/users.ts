import { randomUUID } from "crypto";
import { pool } from "./db";
import { hashPassword } from "./password";
import type { Workspace } from "./templates";

export interface User {
  id: string;
  email: string;
  role: "user" | "admin";
  client_id: string;
  workspace: Workspace | null;
}

export class EmailTakenError extends Error {
  constructor() {
    super("EMAIL_TAKEN");
    this.name = "EmailTakenError";
  }
}

/**
 * Creates a user with a freshly generated `client_id` (the identity used
 * against the core integrity API). Throws EmailTakenError on duplicate email.
 */
export async function createUser(
  email: string,
  password: string,
  workspace: Workspace,
): Promise<User> {
  const passwordHash = await hashPassword(password);
  const clientId = `usr_${randomUUID()}`;

  try {
    const res = await pool.query<User>(
      `INSERT INTO users (email, password_hash, client_id, workspace)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, role, client_id, workspace`,
      [email, passwordHash, clientId, workspace],
    );
    return res.rows[0];
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      throw new EmailTakenError();
    }
    throw err;
  }
}

export async function getUserByEmail(
  email: string,
): Promise<(User & { password_hash: string }) | null> {
  const res = await pool.query<User & { password_hash: string }>(
    `SELECT id, email, role, client_id, workspace, password_hash
     FROM users WHERE email = $1 AND deleted_at IS NULL`,
    [email],
  );
  return res.rows[0] ?? null;
}

export async function getUserById(id: string): Promise<User | null> {
  const res = await pool.query<User>(
    "SELECT id, email, role, client_id, workspace FROM users WHERE id = $1",
    [id],
  );
  return res.rows[0] ?? null;
}

/** Updates a user's workspace (one of the supported Workspace ids). */
export async function setUserWorkspace(id: string, workspace: Workspace): Promise<void> {
  await pool.query("UPDATE users SET workspace = $1 WHERE id = $2", [workspace, id]);
}

export async function updateUserPassword(
  id: string,
  newPassword: string,
): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
    passwordHash,
    id,
  ]);
}

/**
 * Changes a user's e-mail and resets its verification status. Throws
 * EmailTakenError if the address is already used by another account.
 */
export async function updateUserEmail(id: string, newEmail: string): Promise<void> {
  try {
    await pool.query(
      "UPDATE users SET email = $1, email_verified_at = NULL WHERE id = $2",
      [newEmail, id],
    );
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      throw new EmailTakenError();
    }
    throw err;
  }
}

/** Returns when the user's current e-mail was verified, or null if unverified. */
export async function getEmailVerifiedAt(userId: string): Promise<Date | null> {
  const res = await pool.query<{ email_verified_at: Date | null }>(
    "SELECT email_verified_at FROM users WHERE id = $1",
    [userId],
  );
  return res.rows[0]?.email_verified_at ?? null;
}
