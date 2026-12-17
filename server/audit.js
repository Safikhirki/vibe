export function formatAuditLogRow(row) {
  return {
    id: row.id,
    admin_id: row.admin_id,
    admin_email: row.admin_email || "",
    admin_name: row.admin_name || "",
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id || "",
    summary: row.summary || "",
    changes: row.changes || {},
    ip_address: row.ip_address || "",
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at || ""),
  };
}

export async function recordAuditLog(
  clientOrPool,
  { admin, ip = "", action, entityType, entityId = "", summary = "", changes = {} }
) {
  const { rows } = await clientOrPool.query(
    `INSERT INTO audit_logs (
       admin_id, admin_email, admin_name, action, entity_type, entity_id, summary, changes, ip_address
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
     RETURNING *`,
    [
      admin?.id ?? null,
      String(admin?.email || ""),
      String(admin?.name || ""),
      String(action),
      String(entityType),
      String(entityId),
      String(summary).slice(0, 500),
      JSON.stringify(changes || {}),
      String(ip || "").slice(0, 80),
    ]
  );
  return formatAuditLogRow(rows[0]);
}

export async function listAuditLogs(
  clientOrPool,
  { limit = 50, entityType = "", action = "" } = {}
) {
  const conditions = [];
  const params = [];

  if (entityType && entityType !== "all") {
    params.push(entityType);
    conditions.push(`entity_type = $${params.length}`);
  }
  if (action && action !== "all") {
    params.push(action);
    conditions.push(`action = $${params.length}`);
  }

  const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit || 50))));
  params.push(safeLimit);

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await clientOrPool.query(
    `SELECT *
     FROM audit_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT $${params.length}`,
    params
  );
  return rows.map(formatAuditLogRow);
}
