// Cloudflare Pages Function: GET /api/recordings
// Returns the latest five recordings from the SIG's YouTube playlist as JSON.
// The response is cached at Cloudflare's edge for 1 hour, so new uploads
// show up on the site within an hour without any redeploy.
//
// YouTube's feed has occasional outages. Every good list is also saved to
// Workers KV (binding RECORDINGS, see wrangler.toml), and when the feed fails
// that last good list is served instead. Only if there is none does the
// endpoint return 502, and the page then embeds the playlist player.
import { fetchLatestRecordings } from "../_lib/youtube.js";

const CACHE_SECONDS = 3600;      // successful responses
const STALE_CACHE_SECONDS = 300; // last good list during an outage: retry YouTube every 5 minutes
const ERROR_CACHE_SECONDS = 60;  // failures, so an outage doesn't hit YouTube on every visit
const LAST_GOOD_KEY = "last-good";

function json(body, status, maxAge, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${maxAge}`,
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}

async function readLastGood(kv) {
  if (!kv) return null;
  try {
    const body = await kv.get(LAST_GOOD_KEY);
    const data = body && JSON.parse(body);
    return data && Array.isArray(data.videos) && data.videos.length ? body : null;
  } catch (err) {
    console.error("reading last good recordings failed:", err);
    return null;
  }
}

export async function onRequestGet(context) {
  const kv = context.env && context.env.RECORDINGS;
  const cache = caches.default;
  const cacheKey = new Request(new URL("/api/recordings", context.request.url).toString());

  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let response;
  try {
    const data = await fetchLatestRecordings(5);
    const body = JSON.stringify(data);
    response = json(body, 200, CACHE_SECONDS);
    if (kv && data.videos.length) {
      context.waitUntil(kv.put(LAST_GOOD_KEY, body).catch((err) => console.error("saving last good recordings failed:", err)));
    }
  } catch (err) {
    console.error("recordings feed failed:", err);
    const lastGood = await readLastGood(kv);
    response = lastGood
      ? json(lastGood, 200, STALE_CACHE_SECONDS, { "x-recordings-stale": "1" })
      : json(JSON.stringify({ error: "Recordings are temporarily unavailable." }), 502, ERROR_CACHE_SECONDS);
  }
  context.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}
