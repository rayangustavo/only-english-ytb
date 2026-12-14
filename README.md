# Only English YouTube (Local Filter)

Local-only Microsoft Edge extension (Manifest V3, TypeScript) that filters YouTube videos using audio-language metadata already loaded by YouTube.

## Capabilities

- Classifies videos strictly into `english`, `portuguese`, `other`, or `unknown`.
- Default `strict` mode shows `english` and hides/veils `portuguese`, `other`, and `unknown`.
- Resolves original audio tracks (`.4` / `defaultAudioTrackIndex`) and unambiguous single-audio ASR captions (`kind: "asr"`) without being misled by AI auto-dubs or auto-translated titles.
- Inspects uncached feed cards pre-paint via throttled streaming same-origin `GET https://www.youtube.com/watch?v=<id>&hl=en` (`credentials: "omit"`, early stream cancel after `ytInitialPlayerResponse`, no cookies sent, no watch-history pollution, max 3 concurrent requests, circuit breaker on HTTP 429/403) while keeping unverified cards invisible (zero flash, zero blur).
- Stages initial card batches behind native YouTube shimmer skeletons (delayed `120 ms` so cached pages render instantaneously; `2200 ms` max ceiling) and enforces a strict monotonic scroll frontier across Homepage, Subscriptions, Search, Channel feeds, and Watch right sidebar (`#related`) to prevent layout shifts and card jumping.
- Replaces sparse Homepage and Watch right-sidebar (`#related`) feeds inline with audio-verified analogous English videos mapped via creator-keyword-weighted scoring (`keywords` 3× over `title`, 28 specific sub-topics, local PT→EN glossary + YouTube `category`, 12 h topic cache, 48 h anti-repetition rotation, parallel 3-way candidate verification, max 2 `credentials: "omit"` searches per visit, auto-decaying to zero once native English recommendations reach 12+ cards), with native SPA `yt-navigate` left-click transitions (preserving modifier/middle-click tabs).
- Enforces **Discipline Mode** for disabling the filter: removes all one-click bypasses (no floating `"EN"` badge, no `Alt+Shift+E` shortcut, no `"Show this video"` override on blocked players). Temporarily pausing the filter (`30 min` with automatic relock and 1-click immediate relock) is available exclusively inside the toolbar popup after passing a 2-step advanced challenge (predominantly conceptual questions in Formal Verification, Blockchain/Consensus, and Cryptography, plus occasional procedural integration-by-parts / modular crypto math; 45 s wrong-answer penalty; persisted anti-reroll state) followed by an `8 min` cooling-off countdown while the filter stays 100% active.
- Automatically switches AI auto-dubbed English videos back to their original English audio track once per navigation on `/watch` and `/shorts`, without overriding subsequent manual track changes, and supports optional auto-skip for non-English `/shorts/` with a 5-consecutive-skip loop guard.
- Includes a minimalist MV3 toolbar popup (custom PNG icons, zero frameworks, zero `innerHTML`) for the Discipline Mode unlock flow, live auxiliary toggles, manually adding/moving/removing blocked, allowed, and learned-English channels, exporting/importing local JSON backups (without bypassing the Discipline lock), clearing caches, and tracking a 30-day local Homepage English immersion convergence meter.
- Runs 100% locally with zero external APIs, backends, analytics, or speech processing.
- Persists a bounded `chrome.storage.local` `videoId` cache plus local channel lists (`allowedChannelIds` / `blockedChannelIds`, including automatic local blocking after 2 distinct confirmed non-English videos from a non-allowlisted channel).

## Aligning YouTube's Server Recommendations

Local hiding stops you from clicking non-English videos, which shifts your watch history toward English over time. To accelerate YouTube's own server-side recommendations without giving an extension account-write access:

- Set YouTube **Language → English** and **Location → United States** (or **United Kingdom**).
- Optionally use a dedicated YouTube channel/profile exclusively for English content.
- Use YouTube's native **Don't recommend channel** menu on recurring non-English channels.

## Requirements

- Node.js 20+ and npm
- Microsoft Edge (Manifest V3)

## Build and Test

```bash
npm install
npm run typecheck
npm test
npm run build
npm run audit:static
```

## Load Unpacked in Microsoft Edge

1. Run `npm run build` to generate `dist/`.
2. Open `edge://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` directory.

## Documentation

- [Metadata Investigation](docs/METADATA_INVESTIGATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security](docs/SECURITY.md)
- [Test Plan](docs/TEST_PLAN.md)
