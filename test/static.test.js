// Static checks on the page and its Cloudflare security headers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const html = await read("public/index.html");
const headers = await read("public/_headers");
const csp = headers.match(/Content-Security-Policy:\s*(.+)/)[1];

test("_headers sets a strict content security policy and anti-framing headers", () => {
  assert.match(headers, /^\/\*$/m);
  for (const rule of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) {
    assert.ok(csp.includes(rule), `missing ${rule}`);
  }
  assert.ok(!csp.includes("unsafe-inline") && !csp.includes("unsafe-eval"));
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /X-Frame-Options: DENY/);
  assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/);
});

test("CSP allows exactly what the page needs: fonts, YouTube thumbnails and the YouTube player", () => {
  assert.match(csp, /style-src[^;]*https:\/\/fonts\.googleapis\.com/);
  assert.match(csp, /font-src[^;]*https:\/\/fonts\.gstatic\.com/);
  assert.match(csp, /img-src[^;]*https:\/\/i\.ytimg\.com/);
  assert.match(csp, /frame-src[^;]*https:\/\/www\.youtube-nocookie\.com/);
  assert.match(csp, /connect-src 'self'/);
});

test("page has no inline scripts, inline event handlers or inline styles (so the CSP doesn't break it)", () => {
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), "inline <script>");
  assert.ok(!/\son[a-z]+\s*=/i.test(html), "inline event handler");
  assert.ok(!/\sstyle\s*=/i.test(html), "inline style attribute");
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
});

test("every external link that opens a new tab uses rel=noopener", () => {
  const blanks = html.match(/<a [^>]*target="_blank"[^>]*>/g) || [];
  assert.ok(blanks.length > 0);
  for (const a of blanks) assert.match(a, /rel="noopener"/, a);
});

test("local files the page references exist", async () => {
  const refs = [...html.matchAll(/(?:src|href)="(\/[^"#]*)"/g)].map((m) => m[1]).filter((p) => p !== "/");
  assert.ok(refs.length >= 5);
  for (const r of refs) await access(new URL(`../public${r}`, import.meta.url));
});

test("co-leads show LinkedIn links and the membership line", () => {
  assert.match(html, /https:\/\/www\.linkedin\.com\/in\/cpgmattr\//);
  assert.match(html, /https:\/\/www\.linkedin\.com\/in\/vishalsheth\//);
  assert.equal((html.match(/Agile Austin member since 2007/g) || []).length, 2);
});

test("hero has Join, Watch and Propose a talk buttons, with Propose linking to the speaker form", () => {
  const actions = html.match(/<div class="actions">([\s\S]*?)<\/div>/)[1];
  const labels = [...actions.matchAll(/>([^<]+)<\/a>/g)].map((m) => m[1].trim());
  assert.deepEqual(labels, ["Join an upcoming session", "Watch past talks", "Propose a talk"]);
  assert.match(actions, /href="https:\/\/docs\.google\.com\/forms\/d\/e\/1FAIpQLScfI2c-KVxOX05vBgjLEoYJuOPzPxSE25J7EgGPZ8s8Eb5HkQ\/viewform"[^>]*>Propose a talk/);
});
