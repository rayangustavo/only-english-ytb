# Security and Privacy Specification

## Security Principles

1. **Local-only execution:** Zero outbound network requests, zero third-party SDKs, zero analytics or telemetry.
2. **Least privilege:** Request only the minimum Manifest V3 permissions strictly required.
3. **Untrusted page boundary:** Treat all data crossing from YouTube's `MAIN` world or DOM into the `ISOLATED` content script as untrusted input.
4. **Fail closed, never crash:** Malformed payloads or unexpected page state default to `unknown` without throwing uncaught exceptions or corrupting page state.

---

## Manifest V3 Permissions

### Allowed

- **`content_scripts[].matches`:** Strictly `["https://www.youtube.com/*"]` (no `http://*`, no `<all_urls>`, no broad Google domains).
- **`permissions`:**
  - `["storage"]` only if persistent local settings or the bounded `videoId` classification cache are enabled. Omit entirely if running stateless.

### Explicitly Disallowed in MVP

- `host_permissions` beyond `https://www.youtube.com/*` (none needed at all when only declarative `content_scripts` are used)
- `tabs`, `activeTab`, `scripting`, `webRequest`, `declarativeNetRequest`, `cookies`, `history`, `identity`, `bookmarks`, `downloads`
- Background service worker network calls (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon`)

---

## Network Boundary Guarantee

- Zero requests to external origins, third-party APIs, backends, analytics, or telemetry.
- Zero calls to `/youtubei/v1/*`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, or dynamic script/image tags.
- `dist/main-bridge.js` (`MAIN` world) and `dist/popup.js` (MV3 action popup) make zero network requests.
- `dist/controller.js` (`ISOLATED` world) permits only two bounded `fetch` call sites, both same-origin `https://www.youtube.com` with `credentials: "omit"` (no session cookies sent, zero watch/search history pollution):
  - `src/content/watch-metadata-fetcher.ts`: `GET https://www.youtube.com/watch?v=<11-char-id>&hl=en` (max 3 concurrent, 120 ms pacing, streaming early abort after `ytInitialPlayerResponse`, 60 s circuit breaker on HTTP 429/403).
  - `src/content/replacement-engine.ts`: `GET https://www.youtube.com/results?search_query=...&hl=en&gl=US&sp=EgIIBA==` (max 2 searches per Homepage visit, 12 h topic cache, 60 s cooldown on HTTP 429/403).
- Rendered replacement card images are restricted strictly to YouTube's official image CDNs (`https://i.ytimg.com`, `https://yt3.ggpht.com`, `https://yt3.googleusercontent.com`).
- No remote code execution, no `eval`, no `new Function`, and no `unsafe-inline` scripts.
- Verified automatically by `npm run audit:static` against the built bundles in `dist/`.

---

## Cross-World Communication Hardening (`MAIN` <-> `ISOLATED`)

Because `main-bridge.ts` runs in the `MAIN` world alongside YouTube's own scripts (and any other page scripts), `window.postMessage` traffic is observable and spoofable by code running in the page.

### Bridge Contract Rules

1. **Minimal sanitized payloads:**
   - `MAIN -> ISOLATED`: sends only extracted audio/caption signal fields (`OEY_PLAYER_METADATA_V1`) and bounded feed `{ videoId, channelKeys }` prefetch hints (`OEY_FEED_VIDEO_IDS_V1`) — never full `ytInitialPlayerResponse` blobs, session tokens, cookies, or `responseContext`.
   - `ISOLATED -> MAIN`: sends only `OEY_REQUEST_METADATA_V1`, `OEY_FORCE_ORIGINAL_AUDIO_V1` (`{ videoId, preferredTrackId }`), and `OEY_NAVIGATE_VIDEO_V1` (`{ videoId }`).
2. **Strict validation on both sides:**
   - Verify `event.source === window` and `event.origin === 'https://www.youtube.com'`.
   - Verify fixed message type discriminators and explicit runtime type guards (`typeof`, `Array.isArray`, string length caps, bounded array lengths).
   - Validate `videoId` against `^[A-Za-z0-9_-]{11}$` and verify active `videoId` matches the current page URL's `v` parameter or `/shorts/<id>` path before acting on watch/Shorts state or audio track switching.
3. **No privileged actions triggered from `MAIN` world:** The `MAIN` world can never write settings, modify allowlists/blocklists, disable filtering, or invoke `chrome.*` extension APIs.

---

## DOM and XSS Safety

- Never assign untrusted strings to `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`.
- Construct all injected UI (player veil, inline replacement cards, skeletons) and the toolbar popup (`src/popup/popup.ts`) exclusively via `document.createElement`, `textContent`, static CSS classes, and DOM event listeners.
- Do not interpolate YouTube titles, channel names, or `displayName` strings into HTML or CSS selectors.

---

## Local Storage and Privacy Hygiene

If `chrome.storage.local` is used:

- **Stored data minimization:** Store only bounded local extension state:
  - `oey_settings_v1`: settings (`mode`, `enabled`, `enableInlineReplacements`, `forceOriginalEnglishAudio`, `autoSkipNonEnglishShorts`, `allowedChannelIds`, `blockedChannelIds`).
  - `oey_video_cache_v1`: bounded LRU `videoId` classification cache (`language`, `rawCode`, `source`, `channelId`, `topicKey`, `updatedAt`, max 2,000 entries).
  - `oey_channel_strikes_v1` and `oey_en_channel_hits_v1`: bounded channel strike/trust maps (max 500 channels, max 4 `videoId`s each).
  - `oey_topic_cache_v1`: 12 h English replacement candidate cache (max 40 topic buckets, max 15 candidates each, avatar URLs restricted to `yt3.ggpht.com` / `yt3.googleusercontent.com`).
  - `oey_recent_replacements_v1`: bounded LRU replacement rotation history (max 120 `videoId`s; 48 h shown TTL).
  - `oey_daily_metrics_v1`: rolling 30-day daily Homepage English vs. non-English counts plus today's deduplication IDs (max 500 `videoId`s).
  - `oey_unlock_state_v1`: Discipline Mode unlock state machine (active persisted challenge, step index, failed-attempt counter, 45 s retry cooldown timestamp, 8 min cooling-off timestamp, 10 min confirmation window, and 30 min temporary pause expiration timestamp). Excluded from JSON backup/restore; backup imports always keep `enabled: true` so importing a file cannot bypass the lock.
- **Local JSON backup/restore:** Export generates a local `Blob` download (`only-english-ytb-backup-YYYY-MM-DD.json`) containing only settings, learned English channel hits, and daily metrics (excluding caches). Import enforces a `512 KB` size cap, strict format/version validation, and full channel/metric sanitization.
- **Never store:** Cookies, authentication headers, personal account identifiers, or user watch history.
- **Bounded footprint:** Enforce a strict maximum cache entry count (e.g., 2,000 entries with oldest-first eviction) so local storage cannot grow unbounded or hit quota limits.
- **No sync leakage:** Use `chrome.storage.local` only — never `chrome.storage.sync` — so browsing metadata stays strictly on the local device.

---

## Threat Model Summary

| Threat | Impact | Mitigation |
|---|---|---|
| Page script spoofs `postMessage` to bypass filtering | A non-English video could be misclassified as `english` | Validate origin, source, schema, bounds, and exact `videoId` match with `location`; `MAIN` world cannot alter settings or allowlists |
| XSS via untrusted YouTube metadata in status/veil UI | Script execution in `ISOLATED` world / page context | Strict `textContent` and `createElement` only; zero `innerHTML` |
| Unintended credential or account access | Privacy breach of signed-in YouTube session | Never read `document.cookie`, `localStorage` auth tokens, or account profile data; no `cookies` permission |
| Unintended network calls or data exfiltration | Violates local-only guarantee; leaks watch behavior | Zero network APIs in codebase; MV3 CSP; DevTools Network audit |
| Unbounded `chrome.storage.local` growth | Storage quota errors and degraded performance | Hard LRU entry cap and minimal value schema |
| YouTube internal schema mutation | Extension throws errors or misclassifies | Optional chaining, runtime validation, fail closed to `unknown` |
