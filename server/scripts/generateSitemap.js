// Writes the sitemap and robots.txt for the website:
//
//   npm run sitemap -- https://www.example.com
//   (or set SITE_URL=https://www.example.com)
//
// Files go to ../client/public, so the next client build serves them at
// /sitemap.xml and /robots.txt. Run it after the catalog changes (a new
// destination needs a new sitemap line). It lists only public pages and
// ACTIVE destinations.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { Destination } from "../src/models/index.js";

const site = (process.argv[2] || process.env.SITE_URL || "").replace(/\/+$/, "");

if (!/^https?:\/\/[^\s/]+$/.test(site)) {
  console.error("Give the website address:  npm run sitemap -- https://www.example.com");
  process.exit(1);
}

const escapeXml = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

try {
  await connectDatabase();
  const destinations = await Destination.find({ status: "active" }, { slug: 1, updatedAt: 1 }).sort({ slug: 1 }).lean();

  const pages = [
    { path: "/", priority: "1.0" },
    { path: "/destinations", priority: "0.9" },
    { path: "/plan", priority: "0.9" },
    { path: "/travel-guide", priority: "0.7" },
    ...destinations.map((item) => ({
      path: `/destinations/${encodeURIComponent(item.slug)}`,
      priority: "0.8",
      lastmod: item.updatedAt ? new Date(item.updatedAt).toISOString().slice(0, 10) : null,
    })),
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(
      (page) =>
        `  <url><loc>${escapeXml(site + page.path)}</loc>${page.lastmod ? `<lastmod>${page.lastmod}</lastmod>` : ""}<priority>${page.priority}</priority></url>`
    ),
    "</urlset>",
    "",
  ].join("\n");

  const robots = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /dashboard",
    "Disallow: /admin",
    "Disallow: /shared/",
    "Disallow: /login",
    "Disallow: /register",
    "",
    `Sitemap: ${site}/sitemap.xml`,
    "",
  ].join("\n");

  const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/public");
  await mkdir(publicDir, { recursive: true });
  await writeFile(path.join(publicDir, "sitemap.xml"), xml);
  await writeFile(path.join(publicDir, "robots.txt"), robots);

  console.log(`Wrote ${pages.length} pages to client/public/sitemap.xml and client/public/robots.txt (${site}).`);
} catch (error) {
  console.error(`Sitemap FAILED: ${scrubMongoCredentials(error.message)}`);
  console.error(`Hint: ${explainConnectionError(error)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
