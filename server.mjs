// Zero-dependency local preview server: `npm start` (or `node server.mjs`).
// Serves ./public and the same /api/recordings endpoint the Cloudflare
// Pages Function provides, so the page behaves the same locally.
// Listens on this computer only (127.0.0.1). Set HOST=0.0.0.0 to share it
// on your network, e.g. to test from a phone.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchLatestRecordings } from "./functions/_lib/youtube.js";

const PORT = Number(process.env.PORT) || 8788;
const HOST = process.env.HOST || "127.0.0.1";
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json",
};

// Apply the same "/*" security headers Cloudflare Pages reads from public/_headers.
function loadHeaders() {
  const headers = {};
  try {
    let inAll = false;
    for (const line of readFileSync(join(ROOT, "_headers"), "utf8").split("\n")) {
      if (!line.trim() || line.trim().startsWith("#")) continue;
      if (!/^\s/.test(line)) { inAll = line.trim() === "/*"; continue; }
      const i = line.indexOf(":");
      if (inAll && i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  } catch { /* no _headers file */ }
  delete headers["Strict-Transport-Security"]; // not meaningful over local http
  if (headers["Content-Security-Policy"]) {
    headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace(/;\s*upgrade-insecure-requests/, "");
  }
  return headers;
}
const SECURITY_HEADERS = loadHeaders();

function send(res, status, type, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, "content-type": type });
  res.end(body);
}

// Exported for tests: build the request handler with an injectable feed fetcher.
export function createHandler({ fetchRecordings = () => fetchLatestRecordings(5), now = () => Date.now() } = {}) {
  let cached = null; // { at, status, body }
  return async function handle(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "text/plain", "Method not allowed");
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/api/recordings") {
    const ttl = cached && cached.status === 200 ? 10 * 60 * 1000 : 60 * 1000;
    if (!cached || now() - cached.at > ttl) {
      try {
        cached = { at: now(), status: 200, body: JSON.stringify(await fetchRecordings()) };
      } catch (err) {
        console.error("recordings feed failed:", err.message || err);
        cached = { at: now(), status: 502, body: JSON.stringify({ error: "Recordings are temporarily unavailable." }) };
      }
    }
    return send(res, cached.status, "application/json; charset=utf-8", cached.body);
  }

  let rel;
  try {
    rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
  } catch {
    return send(res, 400, "text/plain", "Bad request");
  }
  const file = join(ROOT, rel || "index.html");
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(res, 403, "text/plain", "Forbidden");
  try {
    const body = await readFile(file.endsWith(sep) ? join(file, "index.html") : file);
    send(res, 200, TYPES[extname(file)] || "application/octet-stream", body);
  } catch {
    // Single-page app: unknown paths fall back to index.html
    send(res, 200, TYPES[".html"], await readFile(join(ROOT, "index.html")));
  }
  };
}

export function createServer(options) {
  const handle = createHandler(options);
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) send(res, 500, "text/plain", "Server error");
      else res.end();
    });
  });
}

// Start only when run directly (`node server.mjs`), not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer().listen(PORT, HOST, () => console.log(`SIG site running at http://localhost:${PORT}`));
}
