// Scans the project's files for committed secrets:  npm run scan:secrets
// Prints file, line and kind of each finding, never the secret. Exit code 1 if any.
// Skips node_modules, .git, build output and real .env files (those are ignored by git).

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { scanText } from "./lib/secretScan.js";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..", "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "dist-ssr", "coverage", "backups"]);
const MAX_BYTES = 1_000_000;

export function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) yield* walk(path);
    else if (info.size <= MAX_BYTES && !/^\.env(\.(?!example$).+)?$/.test(name) && !/\.(png|jpe?g|gif|webp|ico|bundle|lock)$/i.test(name) && name !== "package-lock.json") yield path;
  }
}

export function scanProject(root = ROOT) {
  const results = [];
  for (const file of walk(root)) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const finding of scanText(text)) results.push({ file: relative(root, file), ...finding });
  }
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = scanProject();
  if (results.length === 0) {
    console.log("No committed secrets found.");
  } else {
    for (const item of results) console.log(`${item.file}:${item.line}  ${item.kind}`);
    console.log(`\n${results.length} possible secret(s). Remove them, and change the password or key if it was real.`);
    process.exitCode = 1;
  }
}
