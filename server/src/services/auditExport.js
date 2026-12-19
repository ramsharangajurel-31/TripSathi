// The change history as a CSV file. Pure: no database. Safe for spreadsheets:
// a cell that starts with = + - or @ gets a leading apostrophe so it is never
// run as a formula. Opens correctly in Excel (UTF-8 with a byte-order mark).

export const MAX_AUDIT_EXPORT = 10_000;

export const AUDIT_CSV_COLUMNS = [
  { label: "When (UTC)", value: (row) => new Date(row.createdAt).toISOString() },
  { label: "Who", value: (row) => row.actorName || row.actorEmail || "" },
  { label: "Email", value: (row) => row.actorEmail || "" },
  { label: "Action", value: (row) => row.action },
  { label: "What", value: (row) => row.entity },
  { label: "Name", value: (row) => row.label || "" },
  { label: "Record id", value: (row) => row.entityId || "" },
  { label: "Changes", value: (row) => (row.changes ?? []).map((change) => `${change.field}: ${change.from ?? ""} -> ${change.to ?? ""}`).join("; ") },
  { label: "Note", value: (row) => row.note || "" },
];

export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value).replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** rows: plain audit lines (newest first). Returns the file text, starting with a BOM. */
export function auditToCsv(rows) {
  const header = AUDIT_CSV_COLUMNS.map((column) => csvCell(column.label)).join(",");
  const lines = rows.map((row) => AUDIT_CSV_COLUMNS.map((column) => csvCell(column.value(row))).join(","));
  return `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
}
