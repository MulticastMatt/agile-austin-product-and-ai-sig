// Cloudflare Pages Function GET /api/recordings, with Cloudflare's cache and
// the network mocked.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { onRequestGet } from "../functions/api/recordings.js";

const xml = await readFile(new URL("./fixture-feed.xml", import.meta.url), "utf8");
const realFetch = globalThis.fetch;
let store, fetchCalls, pending;

function context(url = "https://sig.example/api/recordings") {
  return { request: new Request(url), waitUntil: (p) => pending.push(p) };
}

beforeEach(() => {
  store = new Map();
  fetchCalls = 0;
  pending = [];
  globalThis.caches = {
    default: {
      match: async (req) => store.get(req.url)?.clone(),
      put: async (req, res) => { store.set(req.url, res); },
    },
  };
});
afterEach(() => { globalThis.fetch = realFetch; delete globalThis.caches; });

function mockFeed(status = 200, body = xml) {
  globalThis.fetch = async () => { fetchCalls++; return new Response(body, { status }); };
}

test("returns the latest five recordings as JSON", async () => {
  mockFeed();
  const res = await onRequestGet(context());
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/json/);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("cache-control"), "public, max-age=3600");
  const data = await res.json();
  assert.equal(data.videos.length, 5);
  assert.equal(data.videos[0].title, "Unleashing Micro-Entrepreneurialism with AI");
});

test("caches a good response so the next visit doesn't call YouTube", async () => {
  mockFeed();
  await onRequestGet(context());
  await Promise.all(pending);
  const second = await onRequestGet(context());
  assert.equal(fetchCalls, 1);
  assert.equal((await second.json()).videos.length, 5);
});

test("uses one cache entry regardless of query string", async () => {
  mockFeed();
  await onRequestGet(context("https://sig.example/api/recordings?x=1"));
  await Promise.all(pending);
  await onRequestGet(context("https://sig.example/api/recordings?x=2"));
  assert.equal(fetchCalls, 1);
});

test("on a YouTube failure returns 502 with a generic message (no internal details)", async () => {
  mockFeed(500, "boom");
  const res = await onRequestGet(context());
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error, "Recordings are temporarily unavailable.");
  assert.ok(!JSON.stringify(body).includes("500"));
});

test("caches a failure for 60 seconds so an outage doesn't hit YouTube on every visit", async () => {
  mockFeed(500);
  const first = await onRequestGet(context());
  assert.equal(first.headers.get("cache-control"), "public, max-age=60");
  await Promise.all(pending);
  const second = await onRequestGet(context());
  assert.equal(second.status, 502);
  assert.equal(fetchCalls, 1);
});

test("a network error is handled like a failed feed", async () => {
  globalThis.fetch = async () => { throw new TypeError("network down"); };
  const res = await onRequestGet(context());
  assert.equal(res.status, 502);
});

test("an empty playlist feed returns an empty list, which the page treats as 'use the embed'", async () => {
  mockFeed(200, "<feed></feed>");
  const res = await onRequestGet(context());
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).videos, []);
});
