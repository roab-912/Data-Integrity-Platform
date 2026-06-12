import { randomUUID } from "crypto";
import { pool } from "./db";
import { hashPassword } from "./password";

export interface User {
  id: string;
  email: string;
  role: "user" | "admin";
  client_id: string;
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
export async function createUser(email: string, password: string): Promise<User> {
  const passwordHash = await hashPassword(password);
  const clientId = `usr_${randomUUID()}`;

  try {
    const res = await pool.query<User>(
      `INSERT INTO users (email, password_hash, client_id)
       VALUES ($1, $2, $3)
       RETURNING id, email, role, client_id`,
      [email, passwordHash, clientId],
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
    `SELECT id, email, role, client_id, password_hash
     FROM users WHERE email = $1`,
    [email],
  );
  return res.rows[0] ?? null;
}

export async function getUserById(id: string): Promise<User | null> {
  const res = await pool.query<User>(
    "SELECT id, email, role, client_id FROM users WHERE id = $1",
    [id],
  );
  return res.rows[0] ?? null;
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
