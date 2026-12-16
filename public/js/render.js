// DOM rendering for the dynamic sections. Every function takes the document
// (and fetch) as arguments so it can be unit tested outside a browser.

export function monthLabel(month) {
  if (!/^\d{4}-\d{2}$/.test(month || "")) return "";
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

const SAFE_ID = /^[A-Za-z0-9_-]{6,20}$/;

export function recordingCard(doc, v, featured) {
  const card = doc.createElement("article");
  card.className = "rec" + (featured ? " featured" : "");
  card.innerHTML = `
    <button class="player" type="button"><img loading="lazy" alt="" /><span class="play" aria-hidden="true"></span></button>
    <div class="meta">
      <span class="month"></span>
      <h3><a target="_blank" rel="noopener"></a></h3>
      <p class="speaker"></p>
      <p class="summary"></p>
    </div>`;
  const btn = card.querySelector(".player");
  btn.setAttribute("aria-label", `Play: ${v.title}`);
  card.querySelector("img").src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
  card.querySelector(".month").textContent = monthLabel(v.month);
  const link = card.querySelector("h3 a");
  link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`;
  link.textContent = v.title;
  const sp = card.querySelector(".speaker");
  if (v.speaker) sp.textContent = v.speaker; else sp.remove();
  card.querySelector(".summary").textContent = v.summary || "";
  // Click-to-play: swap the thumbnail for a privacy-enhanced embed.
  btn.addEventListener("click", () => {
    const f = doc.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?autoplay=1&rel=0`;
    f.title = v.title;
    f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    f.allowFullscreen = true;
    btn.replaceWith(f);
  });
  return card;
}

export function renderFallback(doc, el, playlistId) {
  // If the feed can't be reached, embed the playlist itself (also always current).
  el.textContent = "";
  const wrap = doc.createElement("div");
  wrap.className = "rec-fallback";
  const f = doc.createElement("iframe");
  f.loading = "lazy";
  f.title = "Product and AI SIG recordings";
  f.src = `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlistId)}`;
  f.allow = "encrypted-media; picture-in-picture";
  f.allowFullscreen = true;
  wrap.appendChild(f);
  el.appendChild(wrap);
}

// Returns "feed" when cards were rendered, "fallback" when the playlist embed was used.
export async function renderRecordings(doc, fetchImpl, playlistId) {
  const el = doc.getElementById("recording-list");
  if (!el) return null;
  try {
    const res = await fetchImpl("/api/recordings", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const videos = (data && Array.isArray(data.videos) ? data.videos : [])
      .filter((v) => v && SAFE_ID.test(v.id) && typeof v.title === "string");
    if (!videos.length) throw new Error("no videos");
    el.textContent = "";
    videos.slice(0, 5).forEach((v, i) => el.appendChild(recordingCard(doc, v, i === 0)));
    return "feed";
  } catch (e) {
    console.warn("Recordings feed unavailable, showing playlist embed instead.", e);
    renderFallback(doc, el, playlistId);
    return "fallback";
  }
}

export function mobileMenu(doc) {
  const bar = doc.querySelector(".topbar");
  const btn = bar && bar.querySelector(".menu-toggle");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const open = bar.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  });
  bar.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => {
    bar.classList.remove("open"); btn.setAttribute("aria-expanded", "false");
  }));
}

// Co-lead photos: if an image is missing, drop it so the initials show.
export function avatarFallback(doc) {
  doc.querySelectorAll(".avatar img").forEach((img) => {
    if (img.complete && img.naturalWidth === 0) img.remove();
    else img.addEventListener("error", () => img.remove(), { once: true });
  });
}
