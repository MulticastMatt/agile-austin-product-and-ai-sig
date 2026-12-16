// Shared YouTube playlist helpers. Used by the Cloudflare Pages Function
// (functions/api/recordings.js) and by the local dev server (server.mjs).
// Files under functions/_lib are not routed by Cloudflare Pages.

export const PLAYLIST_ID = "PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj";
export const FEED_URL = `https://www.youtube.com/feeds/videos.xml?playlist_id=${PLAYLIST_ID}`;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(str = "") {
  return str.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1].trim()) : "";
}

// Titles look like "Product and AI - 2026-11 - Talk title".
function splitTitle(raw) {
  const m = raw.match(/^\s*Product and AI\s*-\s*(\d{4})-(\d{2})\s*-\s*(.+)$/i);
  if (!m) return { title: raw, month: null };
  return { title: m[3].trim(), month: `${m[1]}-${m[2]}` };
}

function speakerFrom(description) {
  const m = description.match(/^\s*Speakers?:\s*(.+)$/im);
  return m ? m[1].trim() : null;
}

function summaryFrom(description) {
  const abs = description.match(/Abstract:\s*\n([\s\S]*?)(?:\n\s*\n|$)/i);
  const text = (abs ? abs[1] : description).replace(/\s+/g, " ").trim();
  return text.length > 220 ? text.slice(0, 217).replace(/\s+\S*$/, "") + "…" : text;
}

export function parsePlaylistFeed(xml) {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  return entries.map((e, position) => {
    const id = tag(e, "yt:videoId");
    const rawTitle = tag(e, "title");
    const description = tag(e, "media:description");
    const { title, month } = splitTitle(rawTitle);
    return {
      id,
      title,
      fullTitle: rawTitle,
      month,
      speaker: speakerFrom(description),
      summary: summaryFrom(description),
      published: tag(e, "published"),
      url: `https://www.youtube.com/watch?v=${id}&list=${PLAYLIST_ID}`,
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      position,
    };
  }).filter((v) => v.id);
}

// Newest first: by the meeting month in the title, then upload date,
// then playlist position (the playlist itself is kept newest-first).
export function latest(videos, count = 5) {
  return [...videos]
    .sort((a, b) =>
      (b.month || "").localeCompare(a.month || "") ||
      (b.published || "").localeCompare(a.published || "") ||
      a.position - b.position)
    .slice(0, count)
    .map(({ position, ...v }) => v);
}

export async function fetchLatestRecordings(count = 5, fetchImpl = fetch) {
  const res = await fetchImpl(FEED_URL, { headers: { "User-Agent": "Mozilla/5.0 (SIG website)" } });
  if (!res.ok) throw new Error(`YouTube feed returned ${res.status}`);
  const videos = latest(parsePlaylistFeed(await res.text()), count);
  return {
    playlist: `https://www.youtube.com/playlist?list=${PLAYLIST_ID}`,
    updated: new Date().toISOString(),
    videos,
  };
}
