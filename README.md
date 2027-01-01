# VidInk

A free YouTube research and optimization extension for Chrome, Edge, Brave and other Chromium browsers. No account, no paywall, no server.

## Install

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. VidInk opens and asks for your channel. Add it, or skip and go straight to research.

After editing the code, press the reload icon on the extension card and refresh open YouTube tabs.

## What it does

**On YouTube**: a panel beside every video (outlier multiple, views per hour, checklist, tags, most-replayed moments, transcript copy), a keyword panel beside search results, a stats strip on channel pages, and views-per-hour and outlier badges on video cards.

**In YouTube Studio**: a drawer that checks your title, description and tags as you type, adds suggested tags on click, appends description templates, and inserts saved comment replies.

**Dashboard**

| | |
|---|---|
| Overview | Your uploads against your own typical video, growth history, next milestone, three things to do next |
| Audit | Report card for any channel: wins, flops, best times, best lengths, title habits that pay off |
| Analytics | Import a Studio CSV to see which videos need a new thumbnail and which lose people. Optional live Google connection |
| Keywords | Demand, competition, whether it's in reach for your channel, related searches, questions, tags in use |
| Outliers | Videos in any niche that beat their own channel, with filters |
| Ideas | Ideas with the evidence behind each one |
| Competitors | Growth, breakouts, side-by-side comparison, and a log of title and thumbnail swaps with views per hour before and after |
| Video inspector, Comments | Full report on any video; requests, questions and complaints pulled from comments; giveaway picker |
| Title lab, Thumbnail lab | Score and preview versions, and place your thumbnail among the ones it will compete with |
| Description & tags, Script, Coach | Writing tools, with or without AI |
| Rank tracker, Planner, Saved | Daily search positions, a board and calendar, reusable tags, templates and replies |

## Optional connections

All in **Settings**. Nothing here is needed for research, scoring or tracking.

- **AI**: Chrome's built-in model (free, on your computer), Google Gemini (has a free tier), Anthropic Claude, or any OpenAI-compatible service, including Ollama.
- **YouTube Data API key**: faster bulk stats.
- **Google OAuth client ID**: live watch time, retention and traffic sources.

## Good to know

- **Scores are estimates.** YouTube doesn't publish search volume, so demand is an index, useful for comparing phrases. Earnings are ranges from commonly reported rates.
- **Data comes from the endpoints youtube.com itself uses**, read without your cookies. They are undocumented, so a YouTube change can break a feature until it's updated, and automated access may conflict with YouTube's Terms of Service. Consider this before publishing to the Chrome Web Store. Moving the calls in `extension/lib/yt.js` to the official Data API is the route for a store release.
- **Tracking runs only while the browser is open**, every six hours. Growth charts need at least two days of readings.
- **Card badges need YouTube in English**, because they read the view count and age from the page.
- **Not included**: bulk editing of live videos and randomised A/B tests. Both need write access to your channel.

## Development

There is no build step. `extension/` is plain JavaScript modules.

```
npm install
npm test            # scoring and parsing, against captured YouTube responses
npm run test:e2e    # loads the extension in Edge against live YouTube
npm run pack        # dist/vidink-<version>.zip
```

Set `VIDINK_BROWSER=chromium` to run the browser tests in Playwright's Chromium instead of Edge. `PLAN.md` has the product and design decisions.

Typeface: Schibsted Grotesk, SIL Open Font License (`extension/fonts/OFL.txt`).
