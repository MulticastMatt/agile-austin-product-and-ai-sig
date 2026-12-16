// Cloudflare Pages Function: GET /api/recordings
// Returns the latest five recordings from the SIG's YouTube playlist as JSON.
// The response is cached at Cloudflare's edge for 1 hour, so new uploads
// show up on the site within an hour without any redeploy.
import { fetchLatestRecordings } from "../_lib/youtube.js";

const CACHE_SECONDS = 3600;

export async function onRequestGet(context) {
  const cache = caches.default;
  const cacheKey = new Request(new URL("/api/recordings", context.request.url).toString());

  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  try {
    const data = await fetchLatestRecordings(5);
    const response = new Response(JSON.stringify(data), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": `public, max-age=${CACHE_SECONDS}`,
      },
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err.message || err) }), {
      status: 502,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }
}
