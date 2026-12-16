// Product and AI SIG single-page app.
(() => {
  const PLAYLIST_ID = "PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj";
  const MEETUP_URL = "https://www.meetup.com/agileaustin/events/?keywords=product+and+ai";
  const SPEAKER_FORM = "https://docs.google.com/forms/d/e/1FAIpQLScfI2c-KVxOX05vBgjLEoYJuOPzPxSE25J7EgGPZ8s8Eb5HkQ/viewform";

  // ---- Upcoming sessions -------------------------------------------------
  // The SIG meets the last Friday of each month. Edit these two lists when a
  // month is different:
  //   SKIP_MONTHS: months with no session, as "YYYY-MM".
  //   MOVED: months where the session is on another date, "YYYY-MM": "YYYY-MM-DD".
  //   TOPICS: optional announced topic/speaker for a date, "YYYY-MM-DD": "Text".
  const SKIP_MONTHS = ["2026-12"];
  const MOVED = {};
  const TOPICS = {
    "2027-02-26": "Speaker confirmed, topic coming soon",
  };
  const UPCOMING_COUNT = 3;

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function lastFriday(year, month) {
    const d = new Date(year, month + 1, 0); // last day of month
    d.setDate(d.getDate() - ((d.getDay() - 5 + 7) % 7));
    return d;
  }

  function upcomingSessions(count, from = new Date()) {
    const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const out = [];
    for (let i = 0; out.length < count && i < 24; i++) {
      const y = from.getFullYear() + Math.floor((from.getMonth() + i) / 12);
      const m = (from.getMonth() + i) % 12;
      const key = `${y}-${pad(m + 1)}`;
      if (SKIP_MONTHS.includes(key)) continue;
      const d = MOVED[key] ? new Date(`${MOVED[key]}T12:00:00`) : lastFriday(y, m);
      if (d >= today) out.push(d);
    }
    return out;
  }

  function renderUpcoming() {
    const el = document.getElementById("upcoming");
    if (!el) return;
    el.innerHTML = "";
    for (const d of upcomingSessions(UPCOMING_COUNT)) {
      const topic = TOPICS[ymd(d)];
      const card = document.createElement("article");
      card.className = "event";
      card.innerHTML = `
        <div class="date"><span class="m"></span><span class="d"></span></div>
        <div>
          <h3></h3>
          <p class="when"></p>
          <p class="cta"></p>
        </div>`;
      card.querySelector(".m").textContent = d.toLocaleDateString("en-US", { month: "short" });
      card.querySelector(".d").textContent = d.getDate();
      card.querySelector("h3").textContent = topic || "Could this be you?";
      card.querySelector(".when").textContent =
        `${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })} · 3–4 PM CT`;
      const a = document.createElement("a");
      if (topic) { a.href = MEETUP_URL; a.textContent = "RSVP on Meetup"; }
      else { a.href = SPEAKER_FORM; a.textContent = "What have you learned? Pitch a talk"; }
      a.target = "_blank"; a.rel = "noopener";
      card.querySelector(".cta").appendChild(a);
      el.appendChild(card);
    }
  }

  // ---- Latest recordings (live from the YouTube playlist) ---------------
  function monthLabel(month) {
    if (!month) return "";
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }

  function recordingCard(v, featured) {
    const card = document.createElement("article");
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
    card.querySelector("img").src = v.thumbnail;
    card.querySelector(".month").textContent = monthLabel(v.month);
    const link = card.querySelector("h3 a");
    link.href = v.url; link.textContent = v.title;
    const sp = card.querySelector(".speaker");
    if (v.speaker) sp.textContent = v.speaker; else sp.remove();
    card.querySelector(".summary").textContent = v.summary || "";
    // Click-to-play: swap the thumbnail for a privacy-enhanced embed.
    btn.addEventListener("click", () => {
      const f = document.createElement("iframe");
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?autoplay=1&rel=0`;
      f.title = v.title;
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      f.allowFullscreen = true;
      btn.replaceWith(f);
    });
    return card;
  }

  function renderFallback(el) {
    // If the feed can't be reached, embed the playlist itself (also always current).
    el.innerHTML = `<div class="rec-fallback"><iframe loading="lazy" title="Product and AI SIG recordings"
      src="https://www.youtube-nocookie.com/embed/videoseries?list=${PLAYLIST_ID}"
      allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
  }

  async function renderRecordings() {
    const el = document.getElementById("recording-list");
    if (!el) return;
    try {
      const res = await fetch("/api/recordings", { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      if (!data.videos || !data.videos.length) throw new Error("empty");
      el.innerHTML = "";
      data.videos.slice(0, 5).forEach((v, i) => el.appendChild(recordingCard(v, i === 0)));
    } catch (e) {
      console.warn("Recordings feed unavailable, showing playlist embed instead.", e);
      renderFallback(el);
    }
  }

  // ---- Misc --------------------------------------------------------------
  function mobileMenu() {
    const bar = document.querySelector(".topbar");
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

  document.getElementById("year").textContent = new Date().getFullYear();
  mobileMenu();
  renderUpcoming();
  renderRecordings();
})();
