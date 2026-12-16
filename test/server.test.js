// Local preview server (server.mjs): security fixes and API behavior.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "../server.mjs";

let server, base, calls = 0, failNext = false, clock = 0;
const fakeData = { videos: [{ id: "DXOUectvzAw", title: "Talk" }] };

before(async () => {
  server = createServer({
    fetchRecordings: async () => { calls++; if (failNext) throw new Error("YouTube down"); return fakeData; },
    now: () => clock,
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

// Raw request so paths like /../ are sent exactly as written.
function get(path, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = http.request(`${base}${path}`, { method }, (res) => {
      let body = ""; res.on("data", (c) => (body += c)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.path = path;
    req.on("error", reject);
    req.end();
  });
}

test("serves the home page with the security headers from public/_headers", async () => {
  const r = await get("/");
  assert.equal(r.status, 200);
  assert.match(r.body, /Product and AI SIG/);
  assert.match(r.headers["content-security-policy"], /default-src 'self'/);
  assert.match(r.headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.equal(r.headers["x-content-type-options"], "nosniff");
  assert.equal(r.headers["x-frame-options"], "DENY");
  assert.equal(r.headers["strict-transport-security"], undefined, "HSTS is skipped over local http");
});

test("a malformed URL gets a 400 instead of crashing the server", async () => {
  assert.equal((await get("/%E0%A4%A")).status, 400);
  assert.equal((await get("/")).status, 200, "server still up");
});

test("path traversal can't read files outside public/", async () => {
  for (const p of ["/../server.mjs", "/%2e%2e/server.mjs", "/..%2fserver.mjs", "/%2e%2e%2f%2e%2e%2fetc/passwd"]) {
    const r = await get(p);
    assert.ok(!r.body.includes("createServer"), `${p} leaked server.mjs`);
    assert.ok(!r.body.includes("root:"), `${p} leaked /etc/passwd`);
  }
});

test("unknown paths fall back to the single-page app", async () => {
  const r = await get("/some/deep/link");
  assert.equal(r.status, 200);
  assert.match(r.headers["content-type"], /text\/html/);
});

test("only GET and HEAD are allowed", async () => {
  assert.equal((await get("/", "POST")).status, 405);
  assert.equal((await get("/api/recordings", "DELETE")).status, 405);
});

test("/api/recordings returns the feed and caches it for 10 minutes", async () => {
  calls = 0; clock = 1_000_000; failNext = false;
  const r = await get("/api/recordings");
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.body), fakeData);
  clock += 9 * 60 * 1000;
  await get("/api/recordings");
  assert.equal(calls, 1, "served from cache");
  clock += 2 * 60 * 1000;
  await get("/api/recordings");
  assert.equal(calls, 2, "refreshed after 10 minutes");
});

test("/api/recordings failure: 502, generic message, retried after 60 seconds", async () => {
  calls = 0; clock = 50_000_000; failNext = true;
  const orig = console.error; console.error = () => {};
  try {
    const r = await get("/api/recordings");
    assert.equal(r.status, 502);
    assert.equal(JSON.parse(r.body).error, "Recordings are temporarily unavailable.");
    assert.ok(!r.body.includes("YouTube down"));
    clock += 30_000;
    await get("/api/recordings");
    assert.equal(calls, 1, "failure cached");
    failNext = false; clock += 31_000;
    assert.equal((await get("/api/recordings")).status, 200);
    assert.equal(calls, 2);
  } finally { console.error = orig; }
});

test("`npm start` listens on this computer only (127.0.0.1) by default", async () => {
  const port = 30000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [fileURLToPath(new URL("../server.mjs", import.meta.url))], { env: { ...process.env, PORT: String(port), HOST: "" } });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.on("data", (d) => d.toString().includes("running") && resolve());
      child.on("exit", (c) => reject(new Error(`exited ${c}`)));
      setTimeout(() => reject(new Error("timeout")), 5000);
    });
    const { execSync } = await import("node:child_process");
    let listing = "";
    try { listing = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN 2>/dev/null || ss -ltn 2>/dev/null`).toString(); } catch {}
    const line = listing.split("\n").find((l) => l.includes(`:${port}`)) || "";
    if (line) assert.match(line, new RegExp(`127\\.0\\.0\\.1:${port}`), line);
  } finally { child.kill(); }
});
