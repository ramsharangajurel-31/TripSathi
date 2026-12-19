// Turns rows into a CSV file the browser downloads. Excel-friendly (UTF-8 with
// a byte-order mark) and safe: a cell that starts with = + - or @ is prefixed
// so a spreadsheet never runs it as a formula.

const clean = (value) => {
  if (value === null || value === undefined) return "";
  let text = String(value).replace(/\r?\n/g, " ");
  if (/^[=+\-@]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** columns: [{ label, value(row) }]. Returns the CSV text. */
export function toCsv(rows, columns) {
  const header = columns.map((column) => clean(column.label)).join(",");
  const lines = rows.map((row) => columns.map((column) => clean(column.value(row))).join(","));
  return [header, ...lines].join("\r\n");
}

/** Downloads the rows as `<name>-YYYY-MM-DD.csv`. */
export function downloadCsv(name, rows, columns) {
  const blob = new Blob(["﻿", toCsv(rows, columns)], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

/** Reads CSV text into rows of cells. Handles quotes, doubled quotes, CRLF and a leading BOM. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = String(text || "").replace(/^\uFEFF/, "");

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ""));
}
