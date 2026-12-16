# Agile Austin Product and AI SIG website

A single-page site for the Agile Austin Product and AI SIG, built to host on
Cloudflare Pages. No build step and no dependencies.

```
public/                 the site (index.html, styles.css, app.js, js/, images/)
public/_headers         security headers for Cloudflare Pages
functions/api/recordings.js   Cloudflare Pages Function: GET /api/recordings
functions/_lib/youtube.js     reads the YouTube playlist feed, picks the latest 5
server.mjs              local preview server (same /api/recordings endpoint)
test/                   unit tests (`npm test`)
```

## Architecture

![Architecture diagram: visitors load the static site from Cloudflare Pages; the page calls the /api/recordings Pages Function, which uses the edge cache, the YouTube playlist RSS feed and a Workers KV copy of the last good list; videos play in the YouTube embed; pushes to GitHub main trigger a Cloudflare Pages build and deploy.](docs/architecture.svg)

1. The visitor's browser loads the static site from Cloudflare Pages, with the security headers from `public/_headers`.
2. `app.js` calls `GET /api/recordings`, a Pages Function.
3. The function answers from Cloudflare's edge cache when it can (1 hour for a fresh list).
4. On a cache miss it reads the YouTube playlist RSS feed and returns the latest five talks.
5. Each good list is saved to Workers KV. If YouTube fails, the function serves that saved list (cached 5 minutes); with nothing saved, the page embeds the playlist player.
6. Talks play in the privacy-enhanced YouTube embed; thumbnails come from `i.ytimg.com`.
7. Buttons link out to Meetup (upcoming sessions) and the Google Forms speaker form.

Deploys: **A** a push to `main` on GitHub **B** triggers a Cloudflare Pages build **C** that publishes `public/`, `functions/` and the KV binding to the edge. Other branches get preview URLs.

## Run it locally

```
cd ~/agile-austin-product-and-ai-sig
npm start          # then open http://localhost:8788
npm test           # unit tests (no install needed; DOM tests need `npm install`)
```

## Latest recordings (automatic)

`/api/recordings` reads the playlist's public feed
(`https://www.youtube.com/feeds/videos.xml?playlist_id=PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj`)
and returns the five newest talks, newest first by the month in the title
("Product and AI - YYYY-MM - Title"). The speaker comes from the
"Speaker: ..." line in the video description. Add a video to the playlist and
it shows up on the site within an hour (Cloudflare caches the feed for 1 hour;
the local server for 10 minutes). YouTube's feed has occasional outages, so on
Cloudflare every good list is also saved to Workers KV (the `RECORDINGS`
binding in `wrangler.toml`), and during an outage the site keeps showing that
last good list, checking YouTube again every 5 minutes. If no list has been
saved yet, the page embeds the playlist player instead. Keep the playlist ordered newest first: the feed
only lists its first 15 videos.

## Deploy to Cloudflare Pages

Option A, from this folder with Wrangler:

```
npx wrangler login
npm run cf:deploy
```

Option B, from GitHub (how the live site is set up): the Cloudflare Pages
project `agile-austin-product-and-ai-sig` is connected to this repo, with an
empty build command and build output directory `public`, so every push to
`main` redeploys https://agile-austin-product-and-ai-sig.pages.dev. The
`functions/` folder and the KV binding in `wrangler.toml` deploy with it.

## Branding

Colors and type follow agileaustin.org (gold #FEBE10 top bar, sky #96CFE4
pill buttons, navy #26225C headings) plus the SIG slide deck (orange
#F47521 background, charcoal panels, navy triangle, gold square, sky dots).
agileaustin.org uses the licensed Fonseca and Avenir fonts; this site uses
Montserrat and Nunito Sans from Google Fonts as close free matches. The logo
(`public/agile-austin-logo.svg`, plus a white version for the footer) is the
vector logo from the agileaustin.org header.
