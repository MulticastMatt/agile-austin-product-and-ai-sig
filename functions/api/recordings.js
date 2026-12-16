// Cloudflare Pages Function: GET /api/recordings
// Returns the latest five recordings from the SIG's YouTube playlist as JSON.
// The response is cached at Cloudflare's edge for 1 hour, so new uploads
// show up on the site within an hour without any redeploy.
import { fetchLatestRecordings } from "../_lib/youtube.js";

const CACHE_SECONDS = 3600;      // successful responses
const ERROR_CACHE_SECONDS = 60;  // failures, so an outage doesn't hit YouTube on every visit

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
        "x-content-type-options": "nosniff",
      },
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    console.error("recordings feed failed:", err);
    const response = new Response(JSON.stringify({ error: "Recordings are temporarily unavailable." }), {
      status: 502,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": `public, max-age=${ERROR_CACHE_SECONDS}`,
        "x-content-type-options": "nosniff",
      },
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }
}
