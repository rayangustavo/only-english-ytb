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
- `dist/main-bridge.js` (`MAIN` world) makes zero network requests.
- `dist/controller.js` (`ISOLATED` world) permits only two bounded `fetch` call sites, both same-origin `https://www.youtube.com` with `credentials: "omit"` (no session cookies sent, zero watch/search history pollution):
  - `src/content/watch-metadata-fetcher.ts`: `GET https://www.youtube.com/watch?v=<11-char-id>` (max 3 concurrent, 120 ms pacing, streaming early abort after `ytInitialPlayerResponse`, 60 s circuit breaker on HTTP 429/403).
  - `src/content/replacement-engine.ts`: `GET https://www.youtube.com/results?search_query=...&hl=en&gl=US&sp=EgIIBA==` (max 2 searches per Homepage visit, 12 h topic cache, 60 s cooldown on HTTP 429/403).
- Rendered replacement card images are restricted strictly to YouTube's official image CDNs (`https://i.ytimg.com`, `https://yt3.ggpht.com`, `https://yt3.googleusercontent.com`).
- No remote code execution, no `eval`, no `new Function`, and no `unsafe-inline` scripts.
- Verified automatically by `npm run audit:static` against the built bundles in `dist/`.

---

## Cross-World Communication Hardening (`MAIN` <-> `ISOLATED`)

Because `main-bridge.ts` runs in the `MAIN` world alongside YouTube's own scripts (and any other page scripts), `window.postMessage` traffic is observable and spoofable by code running in the page.

### Bridge Contract Rules

1. **One-way minimal data flow:** The `MAIN` bridge only sends read-only, extracted audio/caption signal fields (`videoId`, `channelId`, `defaultAudioTrackIndex`, `audioTracks`, `streamingAudioTracks`, `asrCaptionLanguages`) — never full `ytInitialPlayerResponse` blobs, session tokens, cookies, or `responseContext`.
2. **Strict receiver validation in `ISOLATED` world:**
   - Verify `event.source === window`.
   - Verify `event.origin === 'https://www.youtube.com'`.
   - Verify fixed message type discriminator (`type === 'OEY_PLAYER_METADATA_V1'`).
   - Validate every field with explicit runtime type guards (`typeof`, `Array.isArray`, string length caps, bounded array lengths).
   - Validate `videoId` matches `^[A-Za-z0-9_-]{11}$` and matches the current page URL's `v` parameter or `/shorts/<id>` path before acting on watch/Shorts state.
3. **No privileged actions triggered from `MAIN` world:** The `MAIN` world can never write settings, modify allowlists, disable filtering, or invoke extension APIs.

---

## DOM and XSS Safety

- Never assign untrusted strings to `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`.
- Construct any injected UI (player veil, status pill) exclusively via `document.createElement`, `textContent`, static CSS classes, and inline event listeners.
- Do not interpolate YouTube titles, channel names, or `displayName` strings into HTML or CSS selectors.

---

## Local Storage and Privacy Hygiene

If `chrome.storage.local` is used:

- **Stored data minimization:** Store only:
  - Extension settings (`mode`, `enabled`, `allowedChannelIds`).
  - Bounded `videoId` classification cache (`{ [videoId]: { language, source, updatedAt } }`).
- **Never store:** Video titles, descriptions, full URLs, search queries, cookies, authentication headers, or user identity information.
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
