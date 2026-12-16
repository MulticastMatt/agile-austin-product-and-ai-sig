// Page rendering for the latest-recordings section (public/js/render.js),
// run against a simulated browser DOM (jsdom, a dev dependency).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

let JSDOM;
try { ({ JSDOM } = await import("jsdom")); } catch { /* not installed */ }
const skip = JSDOM ? false : "run `npm install` first (needs the jsdom dev dependency)";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
let render, parsePlaylistFeed, latest, xml;

before(async () => {
  render = await import("../public/js/render.js");
  ({ parsePlaylistFeed, latest } = await import("../functions/_lib/youtube.js"));
  xml = await readFile(new URL("./fixture-feed.xml", import.meta.url), "utf8");
});

function page() {
  const dom = new JSDOM(html, { url: "https://sig.example/" });
  return dom.window.document;
}
const json = (body, status = 200) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const quiet = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };

test("renders five recording cards from the API, newest first", { skip }, async () => {
  const doc = page();
  const videos = latest(parsePlaylistFeed(xml), 5);
  const mode = await render.renderRecordings(doc, json({ videos }), "PL123");
  assert.equal(mode, "feed");
  const cards = doc.querySelectorAll("#recording-list .rec");
  assert.equal(cards.length, 5);
  assert.ok(cards[0].classList.contains("featured"));
  assert.equal(doc.querySelectorAll("#recording-list .rec.featured").length, 1);
  assert.equal(cards[0].querySelector("h3 a").textContent, "Unleashing Micro-Entrepreneurialism with AI");
  assert.equal(cards[0].querySelector(".month").textContent, "November 2026");
  assert.equal(cards[0].querySelector(".speaker").textContent, "Lee Fox");
  assert.equal(cards[0].querySelector("h3 a").href, "https://www.youtube.com/watch?v=DXOUectvzAw");
  assert.equal(cards[0].querySelector("img").src, "https://i.ytimg.com/vi/DXOUectvzAw/hqdefault.jpg");
  assert.equal(cards[1].querySelector(".speaker"), null, "no speaker line when the description has none");
});

test("never shows more than five cards even if the API returns more", { skip }, async () => {
  const doc = page();
  const videos = Array.from({ length: 8 }, (_, i) => ({ id: `VIDEO00000${i}`, title: `Talk ${i}`, month: "2026-01" }));
  await render.renderRecordings(doc, json({ videos }), "PL123");
  assert.equal(doc.querySelectorAll("#recording-list .rec").length, 5);
});

test("clicking a card swaps the thumbnail for a privacy-enhanced YouTube player", { skip }, async () => {
  const doc = page();
  await render.renderRecordings(doc, json({ videos: [{ id: "DXOUectvzAw", title: "Talk" }] }), "PL123");
  doc.querySelector(".rec .player").click();
  const iframe = doc.querySelector(".rec iframe");
  assert.ok(iframe, "iframe inserted");
  assert.equal(iframe.src, "https://www.youtube-nocookie.com/embed/DXOUectvzAw?autoplay=1&rel=0");
  assert.equal(doc.querySelector(".rec .player"), null);
});

for (const [name, fetchImpl] of [
  ["the API returns an error", json({ error: "x" }, 502)],
  ["the API returns no videos", json({ videos: [] })],
  ["the API returns invalid JSON", async () => new Response("<html>", { status: 200 })],
  ["the network request fails", async () => { throw new TypeError("offline"); }],
]) {
  test(`falls back to the embedded playlist player when ${name}`, { skip }, async () => {
    const doc = page();
    const mode = await quiet(() => render.renderRecordings(doc, fetchImpl, "PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj"));
    assert.equal(mode, "fallback");
    const iframe = doc.querySelector("#recording-list .rec-fallback iframe");
    assert.ok(iframe);
    assert.equal(iframe.src, "https://www.youtube-nocookie.com/embed/videoseries?list=PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj");
    assert.equal(doc.querySelectorAll("#recording-list .rec, #recording-list .rec-skeleton").length, 0);
  });
}

test("feed text is shown as text, never run as HTML (XSS)", { skip }, async () => {
  const doc = page();
  const evil = '<img src=x onerror="window.pwned=1"><script>window.pwned=1</script>';
  await render.renderRecordings(doc, json({ videos: [{ id: "DXOUectvzAw", title: evil, speaker: evil, summary: evil, month: "2026-01" }] }), "PL123");
  const card = doc.querySelector(".rec");
  assert.equal(card.querySelector("h3 a").textContent, evil);
  assert.equal(card.querySelectorAll("script").length, 0);
  assert.equal(card.querySelectorAll("img").length, 1, "only the thumbnail image");
  assert.equal(card.querySelectorAll("[onerror]").length, 0);
});

test("videos with unsafe ids are dropped, so links and embeds can't be redirected", { skip }, async () => {
  const doc = page();
  const videos = [
    { id: "javascript:alert(1)", title: "bad" },
    { id: "abc/../../evil", title: "bad" },
    { id: "DXOUectvzAw", title: "good" },
  ];
  await render.renderRecordings(doc, json({ videos }), "PL123");
  const links = [...doc.querySelectorAll(".rec h3 a")];
  assert.deepEqual(links.map((a) => a.textContent), ["good"]);
});

test("monthLabel turns YYYY-MM into a readable month and ignores junk", { skip }, () => {
  assert.equal(render.monthLabel("2026-11"), "November 2026");
  assert.equal(render.monthLabel(null), "");
  assert.equal(render.monthLabel("soon"), "");
});

test("mobile menu toggles open and closes after choosing a section", { skip }, () => {
  const doc = page();
  render.mobileMenu(doc);
  const bar = doc.querySelector(".topbar");
  const btn = bar.querySelector(".menu-toggle");
  btn.click();
  assert.ok(bar.classList.contains("open"));
  assert.equal(btn.getAttribute("aria-expanded"), "true");
  bar.querySelector('a[href="#leads"]').click();
  assert.ok(!bar.classList.contains("open"));
  assert.equal(btn.getAttribute("aria-expanded"), "false");
});

test("a co-lead photo that fails to load is removed so the initials show", { skip }, () => {
  const doc = page();
  render.avatarFallback(doc);
  const img = doc.querySelector('.avatar img[alt="Matt Roberts"]');
  img.dispatchEvent(new doc.defaultView.Event("error"));
  assert.equal(doc.querySelector('.avatar img[alt="Matt Roberts"]'), null);
  assert.equal(doc.querySelector(".avatar").dataset.initials, "MR");
});
