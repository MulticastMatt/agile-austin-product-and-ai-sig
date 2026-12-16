import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parsePlaylistFeed, latest, fetchLatestRecordings } from "../functions/_lib/youtube.js";

const xml = await readFile(new URL("./fixture-feed.xml", import.meta.url), "utf8");

test("parses entries, titles, speaker and entities", () => {
  const v = parsePlaylistFeed(xml);
  assert.equal(v.length, 6);
  assert.equal(v[0].id, "DXOUectvzAw");
  assert.equal(v[0].title, "Unleashing Micro-Entrepreneurialism with AI");
  assert.equal(v[0].month, "2026-11");
  assert.equal(v[0].speaker, "Lee Fox");
  assert.match(v[0].summary, /infrastructure & advanced AI/);
  assert.equal(v[2].title, "Beyond “Business Value”");
});

test("latest five are newest meeting month first, even if uploaded out of order", () => {
  const top = latest(parsePlaylistFeed(xml), 5).map((v) => v.month);
  assert.deepEqual(top, ["2026-11", "2026-10", "2026-06", "2026-05", "2026-04"]);
});

test("fetchLatestRecordings uses the feed and returns five", async () => {
  const fake = async () => new Response(xml, { status: 200 });
  const data = await fetchLatestRecordings(5, fake);
  assert.equal(data.videos.length, 5);
  assert.ok(data.videos[0].url.includes("list=PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj"));
});

test("errors on a bad feed response", async () => {
  await assert.rejects(fetchLatestRecordings(5, async () => new Response("", { status: 404 })));
});
