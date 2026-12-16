// Zero-dependency local preview server: `npm start` (or `node server.mjs`).
// Serves ./public and the same /api/recordings endpoint the Cloudflare
// Pages Function provides, so the page behaves the same locally.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchLatestRecordings } from "./functions/_lib/youtube.js";

const PORT = Number(process.env.PORT) || 8788;
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json",
};

let cached = null; // { at, body }

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/recordings") {
    try {
      if (!cached || Date.now() - cached.at > 10 * 60 * 1000) {
        cached = { at: Date.now(), body: JSON.stringify(await fetchLatestRecordings(5)) };
      }
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      return res.end(cached.body);
    } catch (err) {
      res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: String(err.message || err) }));
    }
  }

  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
  const file = join(ROOT, rel || "index.html");
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file.endsWith("/") ? join(file, "index.html") : file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    // Single-page app: unknown paths fall back to index.html
    res.writeHead(200, { "content-type": TYPES[".html"] });
    res.end(await readFile(join(ROOT, "index.html")));
  }
}).listen(PORT, () => console.log(`SIG site running at http://localhost:${PORT}`));
