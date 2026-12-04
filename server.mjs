// Minimal zero-dependency static server for the built `dist/` output.
// Used for local/preview serving. Vercel serves the build automatically via
// its static hosting + the `vercel.json` rewrites, so this file is only a
// convenience for `npm run serve` / sandbox previewing.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const root = join(process.cwd(), "dist");
const port = Number(process.env.PORT) || 4173;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

const server = http.createServer(async (req, res) => {
  try {
    let pathname = decodeURIComponent((req.url || "/").split("?")[0]);
    if (pathname === "/") pathname = "/index.html";

    // Prevent path traversal.
    const safe = normalize(pathname).split(sep).filter(Boolean);
    let filePath = join(root, ...safe);

    let info;
    try {
      info = await stat(filePath);
    } catch {
      /* fall through to SPA fallback */
    }

    if (!info || info.isDirectory()) {
      filePath = join(root, "index.html"); // SPA fallback
    }

    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(data);
  } catch {
    res.statusCode = 500;
    res.end("Internal Server Error");
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`EduVibe preview serving "${root}" on http://0.0.0.0:${port}`);
});
