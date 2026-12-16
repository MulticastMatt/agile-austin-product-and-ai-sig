// Playlist feed parsing and "latest five" selection (functions/_lib/youtube.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parsePlaylistFeed, latest, fetchLatestRecordings, FEED_URL, PLAYLIST_ID } from "../functions/_lib/youtube.js";

const xml = await readFile(new URL("./fixture-feed.xml", import.meta.url), "utf8");

const entry = ({ id = "AAAAAAAAAAA", title = "Product and AI - 2026-01 - Talk", published = "2026-01-30T00:00:00+00:00", description = "" } = {}) => `
 <entry>
  <yt:videoId>${id}</yt:videoId>
  <title>${title}</title>
  <published>${published}</published>
  <media:group><media:description>${description}</media:description></media:group>
 </entry>`;
const feed = (...entries) => `<?xml version="1.0"?><feed>${entries.join("")}</feed>`;

test("parses every entry with id, clean title, month and speaker", () => {
  const v = parsePlaylistFeed(xml);
  assert.equal(v.length, 6);
  assert.equal(v[0].id, "DXOUectvzAw");
  assert.equal(v[0].title, "Unleashing Micro-Entrepreneurialism with AI");
  assert.equal(v[0].fullTitle, "Product and AI - 2026-11 - Unleashing Micro-Entrepreneurialism with AI");
  assert.equal(v[0].month, "2026-11");
  assert.equal(v[0].speaker, "Lee Fox");
});

test("decodes XML entities in titles and descriptions", () => {
  const v = parsePlaylistFeed(xml);
  assert.equal(v[2].title, "Beyond “Business Value”");
  assert.match(v[0].summary, /infrastructure & advanced AI/);
});

test("summary comes from the Abstract section and is capped at about 220 characters", () => {
  const long = "word ".repeat(200).trim();
  const [v] = parsePlaylistFeed(feed(entry({ description: `Session Title:\nX\n\nAbstract:\n${long}\n\nSpeaker: Pat` })));
  assert.ok(v.summary.length <= 220, `summary was ${v.summary.length} chars`);
  assert.ok(v.summary.endsWith("…"));
  assert.ok(!v.summary.includes("Session Title"));
  assert.equal(v.speaker, "Pat");
});

test("falls back gracefully when the title has no month or the description has no speaker", () => {
  const [v] = parsePlaylistFeed(feed(entry({ title: "Special bonus session", description: "Just a talk." })));
  assert.equal(v.title, "Special bonus session");
  assert.equal(v.month, null);
  assert.equal(v.speaker, null);
  assert.equal(v.summary, "Just a talk.");
});

test("supports a 'Speakers:' line for panels", () => {
  const [v] = parsePlaylistFeed(feed(entry({ description: "Speakers: Ana Lee, Bo Diaz" })));
  assert.equal(v.speaker, "Ana Lee, Bo Diaz");
});

test("skips entries without a video id and returns [] for an empty or junk feed", () => {
  assert.equal(parsePlaylistFeed(feed(entry({ id: "" }))).length, 0);
  assert.deepEqual(parsePlaylistFeed(""), []);
  assert.deepEqual(parsePlaylistFeed("<html>not a feed</html>"), []);
});

test("builds watch, playlist and thumbnail URLs from the video id", () => {
  const [v] = parsePlaylistFeed(xml);
  assert.equal(v.url, `https://www.youtube.com/watch?v=DXOUectvzAw&list=${PLAYLIST_ID}`);
  assert.equal(v.thumbnail, "https://i.ytimg.com/vi/DXOUectvzAw/hqdefault.jpg");
});

test("latest five are newest meeting month first, even when uploaded out of order", () => {
  const top = latest(parsePlaylistFeed(xml), 5).map((v) => v.month);
  assert.deepEqual(top, ["2026-11", "2026-10", "2026-06", "2026-05", "2026-04"]);
});

test("ties on month are broken by upload date, then playlist position", () => {
  const v = parsePlaylistFeed(feed(
    entry({ id: "AAAAAAAAAA1", title: "Product and AI - 2026-03 - Part I", published: "2026-03-01T00:00:00+00:00" }),
    entry({ id: "AAAAAAAAAA2", title: "Product and AI - 2026-03 - Part II", published: "2026-04-01T00:00:00+00:00" }),
    entry({ id: "AAAAAAAAAA3", title: "Product and AI - 2026-03 - Same day A", published: "2026-02-01T00:00:00+00:00" }),
    entry({ id: "AAAAAAAAAA4", title: "Product and AI - 2026-03 - Same day B", published: "2026-02-01T00:00:00+00:00" }),
  ));
  assert.deepEqual(latest(v, 4).map((x) => x.id), ["AAAAAAAAAA2", "AAAAAAAAAA1", "AAAAAAAAAA3", "AAAAAAAAAA4"]);
});

test("videos without a month in the title sort after dated ones", () => {
  const v = parsePlaylistFeed(feed(
    entry({ id: "UNDATED0001", title: "Bonus", published: "2027-01-01T00:00:00+00:00" }),
    entry({ id: "DATED000001", title: "Product and AI - 2025-01 - Old" }),
  ));
  assert.deepEqual(latest(v).map((x) => x.id), ["DATED000001", "UNDATED0001"]);
});

test("latest() returns at most the requested count and strips internal fields", () => {
  const out = latest(parsePlaylistFeed(xml), 3);
  assert.equal(out.length, 3);
  assert.ok(!("position" in out[0]));
});

test("fetchLatestRecordings requests the playlist feed and returns five videos", async () => {
  let requested;
  const fake = async (url) => { requested = url; return new Response(xml, { status: 200 }); };
  const data = await fetchLatestRecordings(5, fake);
  assert.equal(requested, FEED_URL);
  assert.equal(data.videos.length, 5);
  assert.equal(data.playlist, `https://www.youtube.com/playlist?list=${PLAYLIST_ID}`);
  assert.ok(!Number.isNaN(Date.parse(data.updated)));
});

test("fetchLatestRecordings rejects on a non-200 feed response", async () => {
  await assert.rejects(fetchLatestRecordings(5, async () => new Response("", { status: 404 })), /404/);
});
