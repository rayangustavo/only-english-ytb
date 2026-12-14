# Extension Architecture (MVP)

## Design Constraints

- **Target platform:** Microsoft Edge (Chromium Manifest V3).
- **Language & tooling:** Strict TypeScript, minimal bundling (e.g., `esbuild`), zero UI frameworks, zero runtime dependencies.
- **Execution model:** 100% local in-browser execution; zero external APIs, backends, analytics, or telemetry. Visible uncached feed cards use throttled same-origin `GET https://www.youtube.com/watch?v=<id>` (`credentials: "omit"`) lookups to extract `ytInitialPlayerResponse` without cookies or watch-history pollution.
- **Metadata boundary:** Uses already-loaded player data on `/watch` and `/shorts` (`#movie_player.getPlayerResponse()`, `#shorts-player.getPlayerResponse()`, `ytd-watch-flexy.playerData`, `window.ytInitialPlayerResponse`) plus bounded same-origin watch-HTML parsing for visible uncached feed cards.
- **Classification invariant:** Audio-language metadata is the sole primary signal. Missing audio metadata yields `unknown` explicitly; title/description text is never silently used as a fallback.

---

## High-Level Component Overview

```mermaid
flowchart LR
    subgraph Page["YouTube Page (https://www.youtube.com/*)"]
        BRIDGE["main-bridge.ts\n(world: MAIN, read-only)"]
        DOM["YouTube DOM & SPA\n(yt-navigate-finish, cards, player)"]
    end

    subgraph Isolated["Content Script (world: ISOLATED)"]
        CTRL["controller.ts\n(SPA lifecycle & MutationObserver)"]
        CARDS["dom-cards.ts\n(Card extractor & CSS applier)"]
        CORE["core/\n(extractor, language, classifier, filter)"]
        STORE["local-store.ts\n(chrome.storage.local cache & settings)"]
    end

    DOM -- "ytInitialPlayerResponse /\n#movie_player.getPlayerResponse()" --> BRIDGE
    BRIDGE -- "window.postMessage\n(sanitized DTO)" --> CTRL
    DOM -- "DOM nodes & mutations" --> CTRL
    CTRL --> CARDS
    CTRL --> CORE
    CTRL <--> STORE
    CORE --> CTRL
    CTRL -- "CSS classes / player veil /\nstatus badge" --> DOM
```

### Why Two Execution Worlds (`MAIN` + `ISOLATED`)

Manifest V3 content scripts execute in an `ISOLATED` world that shares the DOM with YouTube but cannot read page-scoped JavaScript globals (`window.ytInitialPlayerResponse`) or custom-element methods (`#movie_player.getPlayerResponse()`).

- **`MAIN` world (`src/content/main-bridge.ts`):** Minimal script declared in `manifest.json` with `"world": "MAIN"`. It has no access to Chrome extension APIs (`chrome.storage`). On document readiness and `yt-navigate-finish` (plus bounded player-ready retries), it reads already-loaded player response fields and posts minimal sanitized DTOs via `window.postMessage`. It also accepts validated commands from the `ISOLATED` world to switch an auto-dubbed English video back to its original English audio track (`OEY_FORCE_ORIGINAL_AUDIO_V1`, once per `videoId`) and to dispatch native SPA `yt-navigate` transitions for inline replacement card clicks (`OEY_NAVIGATE_VIDEO_V1`).
- **`ISOLATED` world (`src/content/controller.ts`):** Owns DOM observation, card extraction, classification, filtering, UI indicators, daily Homepage immersion metrics, live `chrome.storage.onChanged` synchronization, and `chrome.storage.local` persistence. Validates every message received from the `MAIN` world before processing.
- **Toolbar Popup (`src/popup/popup.html`, `popup.css`, `popup.ts`):** Minimal MV3 action popup built with pure DOM APIs (`document.createElement` / `textContent`, zero `innerHTML`, zero `fetch`) reading/writing `chrome.storage.local` via `LocalStore` to manage the Discipline Mode unlock flow (`src/core/challenges.ts`, `src/core/discipline.ts`, `oey_unlock_state_v1`), auxiliary toggles, channel lists (`blockedChannelIds`, `allowedChannelIds`, learned English channels), cache maintenance, and 30-day local Homepage immersion metrics.

---

## Proposed Repository Layout (Phase 2)

```text
src/
  core/
    types.ts           # Domain types: LanguageClass, SignalSource, ClassificationResult, FilterPolicy
    language.ts        # BCP-47 tag normalization -> english | portuguese | other | unknown
    extractor.ts       # Extracts raw audio/ASR language signals from PlayerResponse DTO
    classifier.ts      # Maps extracted signals -> ClassificationResult (explicit unknown)
    filter.ts          # Strict-mode decision logic + channel allowlist hook
  content/
    protocol.ts        # Cross-world postMessage types and runtime validators
    main-bridge.ts     # MAIN-world read-only reader for already-loaded playerResponse
    dom-cards.ts       # Feed/search/related/Shorts card discovery and ID/channel extraction
    dom-actions.ts     # Non-destructive CSS hiding, watch/Shorts player veil, status badge
    controller.ts      # SPA lifecycle, MutationObserver batching, orchestration
  storage/
    local-store.ts     # Bounded LRU videoId cache + settings/allowlist wrapper for chrome.storage.local
  manifest.json        # MV3 manifest (content_scripts in MAIN + ISOLATED, minimal permissions)
tests/
  fixtures/            # Sanitized real YouTube JSON & HTML fixtures
  core/                # Unit tests for extraction, normalization, classification, filtering
  content/             # DOM extraction, protocol validation, and SPA idempotency tests
```

All logic under `src/core/` is pure TypeScript with zero DOM or `chrome.*` dependencies so it runs directly in Node-based unit tests.

---

## Classification Pipeline

### Types

```ts
export type LanguageClass = 'english' | 'portuguese' | 'other' | 'unknown';

export type SignalSource =
  | 'audio_track_original'
  | 'audio_track_default_index'
  | 'caption_asr_single'
  | 'none';

export interface ClassificationResult {
  language: LanguageClass;
  rawCode: string | null;
  source: SignalSource;
  isReliableAudioSignal: boolean;
}
```

### Signal Extraction Precedence (`src/core/extractor.ts`)

Given an already-loaded `PlayerResponse` (available on `/watch` and `/shorts/<id>`):

1. **Original Audio Track from `captions.playerCaptionsTracklistRenderer.audioTracks[defaultAudioTrackIndex]`:**
   - Read `audioTrackId` (e.g., `"en-US.4"`, `"pt-BR.4"`).
   - Cross-check against `streamingData.adaptiveFormats[].audioTrack` when present: reject if flagged `isAutoDubbed === true` or ending in `.10`.
   - Extract BCP-47 prefix before `.` -> source `audio_track_default_index` (or `audio_track_original` when track suffix is `.4`).
2. **Original Audio Track from `streamingData.adaptiveFormats[].audioTrack`:**
   - Look for an entry with `!isAutoDubbed` whose `id` ends with `.4`.
   - Explicitly ignore `audioIsDefault === true` when `isAutoDubbed === true` to prevent locale-driven auto-dub misclassification.
   - Extract BCP-47 prefix -> source `audio_track_original`.
3. **Single Unambiguous ASR Caption Track (single-audio videos without `audioTrack`):**
   - Inspect `captions.playerCaptionsTracklistRenderer.captionTracks` for entries with `kind === 'asr'` (or `vssId` starting with `'a.'`).
   - Collect unique normalized primary languages across ASR tracks.
   - If **exactly one** unique ASR language exists (common on single-audio videos such as `-VeVq64Fgw0` and `JQ9DVTD6fGw`), use its `languageCode` -> source `caption_asr_single`.
   - If zero ASR tracks exist, or multiple distinct ASR languages exist without a resolved original audio track, do **not** guess -> fall through to `none`.
4. **No Audio Signal (`none`):**
   - Ignore manual caption tracks (`kind` absent) because they represent translated subtitles rather than spoken language.
   - Ignore title and description text for primary classification.
   - Return `{ language: 'unknown', rawCode: null, source: 'none', isReliableAudioSignal: false }`.

### Language Normalization (`src/core/language.ts`)

Normalize BCP-47 primary language subtag (lowercased, split on `-` or `_`):

- `en` (e.g., `en`, `en-US`, `en-GB`, `en-AU`) -> `'english'`
- `pt` (e.g., `pt`, `pt-BR`, `pt-PT`) -> `'portuguese'`
- Any other valid ISO 639-1 / 639-2 / BCP-47 primary subtag (`es`, `fr`, `de`, `ja`, `hi`, `zh`, etc.) -> `'other'`
- Empty, null, `und`, `zxx`, or malformed -> `'unknown'`

---

## Filtering Behavior & Explicit `unknown` Handling

### Default Policy (`strict`)

| Classification | Default Action (`strict`) | Override via Future Channel Allowlist |
|---|---|---|
| `english` | Show | Show |
| `portuguese` | Hide / Veil | Show if channel allowlisted |
| `other` | Hide / Veil | Show if channel allowlisted |
| `unknown` | Hide / Veil | Show if channel allowlisted |

### Behavior by Surface

1. **Feed, Search, Subscriptions, Related Sidebar, and Shorts Shelf Cards:**
   - `styles.css` (injected at `document_start`) hides all video card elements by default (`display: none !important`) until explicitly marked `data-oey-visible="true"`, eliminating flash-of-unfiltered-content and blurred placeholders.
   - `main-bridge.ts` extracts the initial batch of `{ videoId, channelKeys }` from `window.ytInitialData` / `ytd-app.data` (memoized via `WeakSet`) and posts `OEY_FEED_VIDEO_IDS_V1` so classification starts before Polymer finishes rendering cards.
   - `surface-stage.ts` + `skeletons.ts` + `controller.ts` stage the initial batch (16 cards on grid/search, 12 on Watch `#related` sidebar) behind delayed native YouTube shimmer skeletons (`120 ms` delay so cached pages render instantaneously; `2200 ms` max ceiling) and reveal the entire resolved batch atomically in a single animation frame.
   - After initial commit, a strict monotonic DOM-order frontier ensures newly loaded scroll cards only appear below already-visible cards, preventing layout shifts and position jumps across Homepage, Subscriptions, Search, Channel feeds, and Watch `#related`.
   - On Homepage (`/`) and Watch right sidebar (`#related`), audio-verified analogous English replacement cards (`replacement-engine.ts` + `inline-cards.ts`) are mounted once before reveal in locked positions (auto-detecting flex vs. CSS Grid on Homepage, compact `168×94` horizontal cards on `#related`), with 48 h anti-repetition rotation and native SPA `yt-navigate` left-click transitions.
   - Empty Shorts shelves collapse automatically once all their cards resolve hidden.
   - No floating on-page toggle badge or keyboard pause shortcut is injected; effective filter state is controlled strictly by `isFilterEffectivelyEnabled(unlockState, now)` (`oey_unlock_state_v1`) with automatic relock when `pausedUntil` expires.

2. **Opened Watch Page (`/watch?v=...`) and Opened Shorts (`/shorts/<id>`):**
   - Receive the already-loaded `PlayerResponse` DTO from `main-bridge.ts`.
   - Classify the active video and store `{ videoId, language, source, updatedAt }` in the bounded local cache (e.g., max 2,000 entries, LRU eviction).
   - If the active video is classified as `english` (or its channel is allowlisted): show normally.
   - If classified as `portuguese`, `other`, or `unknown` under `strict` mode:
     - Pause `<video>` playback locally.
     - Render a non-destructive local veil over the player container displaying the classification result and signal source (e.g., `Hidden: Portuguese (audio_track_original)` or `Hidden: Unknown (no audio metadata)`), a `"Hide this channel"` action when `channelId` is known, and guidance pointing to the toolbar popup's Discipline Mode unlock flow (no one-click `"Show this video"` bypass).

### Channel Exception Readiness

The `FilterPolicy` and `LocalSettings` schema include `allowedChannelIds: string[]` (canonical `UC...` IDs when available, plus normalized `/@handle` fallback). The filter function evaluates `allowedChannelIds` before applying language-based hiding. MVP ships with the schema and pure evaluation logic tested, keeping UI minimal (no complex settings dashboard required in MVP).

---

## SPA Lifecycle & Dynamic DOM Handling

YouTube navigates client-side without full page reloads and recycles custom elements across routes.

1. **Route Changes:**
   - Listen for `yt-navigate-finish` in both `MAIN` and `ISOLATED` worlds (plus initial bootstrap if already loaded).
   - On navigation, clear transient session overrides for the previous `videoId`, re-read active player metadata on `/watch` and `/shorts`, and re-scan visible cards.
2. **Infinite Scroll & Dynamic Injection:**
   - Attach a single `MutationObserver` on `ytd-app` (fallback `document.body`) watching `childList` and `subtree`.
   - Batch observed mutations with `requestAnimationFrame` / short debounce (e.g., 100 ms) so scrolling remains smooth.
   - Track processed state per DOM element (`data-oey-video-id`, `data-oey-status`) and re-evaluate whenever YouTube recycles a card element with a different `videoId`.
3. **Stale `window.ytInitialPlayerResponse` Mitigation:**
   - On initial hard load, `window.ytInitialPlayerResponse` matches the current URL's `videoId`.
   - On subsequent SPA navigations, `window.ytInitialPlayerResponse` can remain stale; `main-bridge.ts` must verify `playerResponse.videoDetails.videoId === currentUrlVideoId` and prefer `#movie_player.getPlayerResponse()` (or Shorts player element's `getPlayerResponse()`) before emitting. If IDs do not match after bounded retries, emit `null` so the video fails closed to `unknown` rather than inheriting the previous video's language.

---

## Undocumented YouTube Dependencies & Degradation

| Dependency | Type | Used For | Failure / Change Mode |
|---|---|---|---|
| `window.ytInitialPlayerResponse` | Page global | Initial `/watch` & `/shorts` audio/caption metadata | Fails closed to `unknown` |
| `#movie_player.getPlayerResponse()` | Player DOM method | Live SPA `/watch` & `/shorts` player metadata | Bounded retry; fails closed to `unknown` |
| `streamingData.adaptiveFormats[].audioTrack` (`id`, `isAutoDubbed`) | Internal JSON schema | Multi-audio original track resolution (`.4` vs `.10`) | Falls back to `defaultAudioTrackIndex` or single ASR; else `unknown` |
| `captions.playerCaptionsTracklistRenderer` (`defaultAudioTrackIndex`, `audioTracks`, `captionTracks`) | Internal JSON schema | Original track index & single-audio ASR language (`kind: "asr"`) | Fails closed to `unknown` |
| `yt-navigate-finish` | Custom DOM event | Detecting YouTube SPA route transitions | Backup URL change check inside `MutationObserver` |
| `yt-navigate` on `ytd-app` | Custom DOM event | Native SPA watch navigation from inline replacement cards | Automatic `400 ms` fallback to `window.location.assign('/watch?v=<id>')` |
| `#movie_player` / `#shorts-player` `getAvailableAudioTracks()`, `getAudioTrack()`, `setAudioTrack()` | Player DOM methods | Switching AI auto-dubbed English videos back to original English audio track | Bounded retry; silent no-op if unavailable or already on original English |
| `yt-lockup-view-model`, `ytd-video-renderer`, `ytd-rich-item-renderer`, `ytd-compact-video-renderer`, `ytm-shorts-lockup-view-model` | Custom DOM tags | Locating feed/search/related/Shorts cards & `videoId` links | Unmatched cards remain untouched until selectors are updated |

All DOM and JSON accesses use defensive optional chaining and runtime type checks so YouTube schema changes never throw uncaught errors or break page playback.
