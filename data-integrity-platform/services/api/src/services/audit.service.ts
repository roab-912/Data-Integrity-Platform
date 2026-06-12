import { pool } from "../db/client";
import { logger } from "../utils/logger";

export type AuditAction =
  | "api_key.created"
  | "api_key.updated"
  | "api_key.rotated"
  | "api_key.deleted"
  | "anchor.trigger_l2"
  | "anchor.trigger_l1"
  | "anchor.retry_blockchain"
  | "client.erased";

interface AuditEvent {
  action: AuditAction;
  actor?: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}

// Retention window for the admin audit log (RGPD — limitation de conservation).
const AUDIT_RETENTION_MONTHS = Number(process.env.AUDIT_RETENTION_MONTHS || "12");

/**
 * Fire-and-forget audit log write. Failures are logged but never bubble up.
 * Opportunistically purges entries older than the retention window.
 */
export function logAuditEvent(event: AuditEvent): void {
  pool
    .query(
      `INSERT INTO admin_audit_log (action, actor, target_type, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        event.action,
        event.actor ?? "admin",
        event.targetType ?? null,
        event.targetId ?? null,
        event.metadata ? JSON.stringify(event.metadata) : null,
      ],
    )
    .then(() =>
      pool.query(
        "DELETE FROM admin_audit_log WHERE created_at < NOW() - make_interval(months => $1)",
        [AUDIT_RETENTION_MONTHS],
      ),
    )
    .catch((err) => {
      logger.error({ err, event }, "Failed to write/prune audit log entry");
    });
}
