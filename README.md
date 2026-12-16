# Agile Austin Product and AI SIG website

A single-page site for the Agile Austin Product and AI SIG, built to host on
Cloudflare Pages. No build step and no dependencies.

```
public/                 the site (index.html, styles.css, app.js, favicon.svg)
functions/api/recordings.js   Cloudflare Pages Function: GET /api/recordings
functions/_lib/youtube.js     reads the YouTube playlist feed, picks the latest 5
server.mjs              local preview server (same /api/recordings endpoint)
test/                   tests for the playlist parser
```

## Run it locally

```
cd ~/agile-austin-product-and-ai-sig
npm start          # then open http://localhost:8788
npm test           # parser tests
```

## Latest recordings (automatic)

`/api/recordings` reads the playlist's public feed
(`https://www.youtube.com/feeds/videos.xml?playlist_id=PLZdWqQrud1yr07HTKBeQeXUgwnbw6kOfj`)
and returns the five newest talks, newest first by the month in the title
("Product and AI - YYYY-MM - Title"). The speaker comes from the
"Speaker: ..." line in the video description. Add a video to the playlist and
it shows up on the site within an hour (Cloudflare caches the feed for 1 hour;
the local server for 10 minutes). If the feed is unreachable, the page embeds
the playlist player instead. Keep the playlist ordered newest first: the feed
only lists its first 15 videos.

## Upcoming sessions

Computed in `public/app.js`: the last Friday of each month. Edit the lists at
the top of that file when a month is different:

- `SKIP_MONTHS`: months with no session, e.g. `"2026-12"`
- `MOVED`: a session on another date, e.g. `"2027-11": "2027-11-19"`
- `TOPICS`: an announced topic or speaker for a date

## Deploy to Cloudflare Pages

Option A, from this folder with Wrangler:

```
npx wrangler login
npm run cf:deploy
```

Option B, from GitHub: push this folder to a repo, then in the Cloudflare
dashboard create a Pages project from it with build command empty and build
output directory `public`. The `functions/` folder is deployed automatically.

## Branding

Colors and type follow agileaustin.org (gold #FEBE10 top bar, sky #96CFE4
pill buttons, navy #26225C headings) plus the SIG slide deck (orange
#F47521 background, charcoal panels, navy triangle, gold square, sky dots).
agileaustin.org uses the licensed Fonseca and Avenir fonts; this site uses
Montserrat and Nunito Sans from Google Fonts as close free matches. The logo
(`public/agile-austin-logo.svg`, plus a white version for the footer) is the
vector logo from the agileaustin.org header.
