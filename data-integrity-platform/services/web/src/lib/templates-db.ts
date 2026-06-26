import { pool } from "./db";
import type { FieldDef, TemplateDef, TemplateInput } from "./templates";

/** A user's saved custom template (server-side row shape). */
export interface UserTemplate extends TemplateDef {
  created_at: string;
}

/** Lists the custom templates owned by a user (most recent first). */
export async function listUserTemplates(userId: string): Promise<UserTemplate[]> {
  const res = await pool.query<{
    id: string;
    name: string;
    fields: FieldDef[];
    created_at: string;
  }>(
    `SELECT id, name, fields, created_at
     FROM entry_templates
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    fields: r.fields,
    created_at: r.created_at,
  }));
}

/** Creates a custom template for a user. */
export async function createUserTemplate(
  userId: string,
  input: TemplateInput,
): Promise<UserTemplate> {
  const res = await pool.query<{
    id: string;
    name: string;
    fields: FieldDef[];
    created_at: string;
  }>(
    `INSERT INTO entry_templates (user_id, name, fields)
     VALUES ($1, $2, $3)
     RETURNING id, name, fields, created_at`,
    [userId, input.name, JSON.stringify(input.fields)],
  );
  const r = res.rows[0];
  return { id: r.id, name: r.name, fields: r.fields, created_at: r.created_at };
}

/** Deletes a user's template. Returns true if a row was removed. */
export async function deleteUserTemplate(userId: string, id: string): Promise<boolean> {
  const res = await pool.query(
    "DELETE FROM entry_templates WHERE id = $1 AND user_id = $2",
    [id, userId],
  );
  return (res.rowCount ?? 0) > 0;
}
