# VidInk: product and UI plan

A free YouTube research and optimization extension. No account, no paywall, no server: everything runs and stays in the browser.

## Principles

1. **Useful with zero setup.** Every research feature works the moment it is installed. Keys and sign-in only add to it.
2. **Every score explains itself.** VidIQ and TubeBuddy show a number. VidInk shows the number, the factors behind it, and what to change.
3. **Estimates are labelled as estimates.** YouTube does not publish search volume or other people's revenue, so VidInk shows a demand index and ranges, never invented exact figures.
4. **Private.** Tracked channels, plans, and keys stay in local extension storage.

## Where data comes from

| Data | Source | Setup |
|---|---|---|
| Views, likes, tags, publish time, channel stats, comments, search results, autocomplete, "most replayed" curve | The same public endpoints youtube.com uses, fetched without your cookies so results are not personalised | none |
| Exact stats in bulk | YouTube Data API v3 | optional free key |
| CTR, retention, impressions | Studio CSV export (drop the file in) | none |
| Watch time, retention, subscribers, traffic sources, live | YouTube Analytics API | optional Google sign-in with your own client ID |
| AI writing | Chrome built-in AI, Gemini, Claude, or any OpenAI-compatible endpoint (incl. local Ollama) | pick one; non-AI fallbacks exist for titles, descriptions and tags |

## Surfaces

**On youtube.com**
- Watch page panel: score, outlier multiple, views/hour, engagement, earnings range, SEO checklist, tags with copy, most-replayed peaks, channel stats, transcript copy.
- Search page panel: keyword score, demand vs competition, related terms, tags used by the results.
- Channel page strip: median views, upload pace, outliers, one-click track.
- Cards everywhere: views/hour and outlier badge.

**In YouTube Studio**
- Drawer beside the video editor: live title/description/tags checks, tag suggestions that insert on click, description templates, saved comment replies.

**Popup**: your channel at a glance, quick search, open dashboard.

**Dashboard** (full page)

| Group | Pages |
|---|---|
| Channel | Overview, Audit, Analytics |
| Research | Keywords, Outliers, Ideas, Competitors, Video inspector, Comments |
| Create | Title lab, Thumbnail lab, Description & tags, Script, Coach |
| Track | Rank tracker, Planner, Saved |
| | Earnings calculator, Settings |

## Better than the paid tools

- Outlier finder on any niche, free and unlimited.
- Change log: notices when a tracked channel swaps a title or thumbnail, keeps before/after, and shows views/hour on each side. On your own channel this works as a swap test.
- "Within reach" check: a keyword is judged against *your* typical views, not in the abstract.
- Thumbnail lab compares your image against the thumbnails it will sit next to in search.
- Comment mining: questions and video requests pulled out of comments.

## Needs write access, so not included

Bulk editing of live videos, and true randomised A/B tests. Both need permission to edit the channel; YouTube Studio's own "Test & compare" already covers randomised thumbnail tests.

## Visual direction

*Ink and highlighter.* White page, near-black ink, one cobalt ballpoint blue for actions and data, and a yellow highlighter used only to mark the single most important finding on a screen. The signature mark is an **ink drop that fills to the score**. Type: Schibsted Grotesk, one family, with weight doing the hierarchy. Light and dark are both designed. Overlays live in Shadow DOM so YouTube's styles and ours never mix.

Layout: fixed left navigation, one search bar at the top that understands a keyword, a video link, or a channel, and a content column up to 1240px. Sections are divided by space and hairlines rather than boxes inside boxes.

## Architecture

Manifest V3, plain ES modules, no build step: load the `extension/` folder directly.

```
extension/
  manifest.json
  background/   service worker: requests, cache, scheduled refresh, notifications
  lib/          yt (data), analysis (scoring), ai (providers), store, format
  ui/           tokens, components, charts shared by every surface
  app/          dashboard and its pages
  content/      youtube.com and studio.youtube.com overlays
  popup/
test/unit       scoring and parsing
test/e2e        loads the extension in Chromium against live YouTube
```

## Version 1.3: staying useful without updates

- **Live knowledge** (`lib/fresh.js`): Google News, Wikipedia, YouTube's web version and the Partner Program numbers are read from their sources, each with a fallback.
- **Learning** (`lib/learn.js`): what works in a niche comes from this week's videos. A rank test drops differences that could be luck. Livestreams and videos in a script the channel doesn't use are left out.
- **Daily brief and launch watch** (`lib/brief.js`): run on timers in the service worker.
- **YouTube's own guidance** decides how advice is grouped: choose it, keep watching, enjoy it.
- **Limits**: if YouTube changes its pages a lot, search and channel data need the free Data API key or a new version.
