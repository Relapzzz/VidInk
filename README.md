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
| Growth tips | Next steps worked out from your own videos, each with the numbers behind it; progress towards the Partner Program; an optional AI four-week plan |
| Monetization | Progress against YouTube's current Partner Program numbers (read live from its Help page), what is holding you back, and a review-readiness checklist |
| Trending | What several channels in your niche picked up this week, which formats are working, news on your topics, and your country's top searches, stories and Wikipedia pages |
| Pre-publish check | Scores a video before upload on the three things YouTube weighs: will people choose it, keep watching, and enjoy it |
| Overview | Today's trends that fit you, a launch watch for new uploads, and your uploads against your own typical video, growth history, next milestone, three things to do next |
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

- **AI**: your own ChatGPT account (click **Continue with ChatGPT**, no API key), Chrome's built-in model (free, on your computer), Google Gemini (has a free tier), Anthropic Claude, or any OpenAI-compatible service, including Ollama.
  ChatGPT uses OpenAI's [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) for open-source and locally run apps. Requests count towards your plan's limits. Sign-in tokens are kept in memory only, so you sign in again after closing the browser. A paid or hosted version would need OpenAI's approval.
- **YouTube Data API key**: faster bulk stats.
- **Google OAuth client ID**: live watch time, retention and traffic sources.

## Staying current without updates

VidInk refreshes its own knowledge, so it keeps working between releases:

| What | How it stays current |
|---|---|
| Trends | Read live from YouTube, Google Trends, Google News and Wikipedia. A brief is made once a day |
| What works in your niche | Learned from this week's videos on your topic, and used in title scores. Only differences unlikely to be luck are shown |
| Monetization rules | Read from YouTube's Help page every few days |
| YouTube's web version | Read from YouTube every day |
| AI models | If a provider retires your Gemini or Claude model, VidInk switches to a current one |
| YouTube changing its pages | With a free YouTube Data API key in Settings, VidInk switches to the official API by itself |

**Settings → Health check** tests every source and says what is affected. Some changes will still need a new version.

Advice follows [YouTube's own description of its recommendations](https://support.google.com/youtube/answer/16533387). Nobody outside YouTube can promise views or monetization.

## Good to know

- **Scores are estimates.** YouTube doesn't publish search volume, so demand is an index, useful for comparing phrases. Earnings are ranges from commonly reported rates.
- **Data comes from the endpoints youtube.com itself uses**, read without your cookies. They are undocumented, so a YouTube change can break a feature until it's updated, and automated access may conflict with YouTube's Terms of Service. Consider this before publishing to the Chrome Web Store. Moving the calls in `extension/lib/yt.js` to the official Data API is the route for a store release.
- **YouTube can pause searches** from a connection that sends a lot of them quickly. VidInk then stops for 15 minutes, shows saved results where it has them, and tells you. Channel and video pages keep working.
- **Tracking runs only while the browser is open**, every six hours. Growth charts need at least two days of readings.
- **Card badges need YouTube in English**, because they read the view count and age from the page.
- **Not included**: bulk editing of live videos and randomised A/B tests. Both need write access to your channel.

## Development

There is no build step. `extension/` is plain JavaScript modules.

```
npm install
npm test            # scoring and parsing, against captured YouTube responses
npm run test:e2e    # loads the extension in Edge against live YouTube
npm run pack        # dist/: a store zip, and a "to-share" zip with install steps for friends
```

Set `VIDINK_BROWSER=chromium` to run the browser tests in Playwright's Chromium instead of Edge. `PLAN.md` has the product and design decisions.

## License

All rights reserved. You may install and run VidInk for your own channels, but you may not copy, change, share or reuse its code without permission. See [LICENSE](LICENSE).

Typeface: Schibsted Grotesk, SIL Open Font License (`extension/fonts/OFL.txt`).
