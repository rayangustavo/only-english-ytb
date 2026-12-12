# Test Plan

## Strategy

All automated tests run offline against sanitized fixtures derived from real YouTube payloads and DOM structures. Automated tests must never make live network requests. Manual verification covers live Microsoft Edge behavior, SPA transitions, and authenticated feeds that automated tests cannot access.

---

## 1. Automated Unit Tests (`src/core/`)

Executed with a lightweight Node test runner (e.g., `vitest`).

### 1.1 Audio Signal Extraction (`extractor.ts`)

| Case | Fixture / Input | Expected Signal |
|---|---|---|
| Multi-audio English with AI auto-dubs (`en-US` locale) | Sanitized `d56mG7DezGs` (`defaultAudioTrackIndex` -> `en-US.4`, multiple `.10` auto-dubs) | `rawCode: "en-US"`, `source: "audio_track_original"` |
| Multi-audio English under `pt-BR` locale (`pt-BR.10` marked `audioIsDefault: true, isAutoDubbed: true`) | Sanitized `d56mG7DezGs` (`pt-BR` capture) | `rawCode: "en-US"`, `source: "audio_track_original"` (must NOT return `pt-BR`) |
| Multi-audio Portuguese Short under `en-US` locale (`en-US.10` auto-dubbed default, `pt-BR.4` original) | Sanitized `77QG4eYW9s0` | `rawCode: "pt-BR"`, `source: "audio_track_original"` (must NOT return `en-US`) |
| Multi-audio creator-dubbed video (`.3` dubs + `en-US.4` original) | Sanitized `0e3GPea1Tyg` | `rawCode: "en-US"`, `source: "audio_track_original"` |
| Single-audio Portuguese video (no `audioTrack`, single `a.pt` ASR caption) | Sanitized `-VeVq64Fgw0` | `rawCode: "pt"`, `source: "caption_asr_single"` |
| Single-audio English video (no `audioTrack`, single `a.en` ASR caption) | Sanitized `JQ9DVTD6fGw` | `rawCode: "en"`, `source: "caption_asr_single"` |
| Single-audio video with manual captions only (`.en`, `.de`, no `kind: "asr"`) | Sanitized `jNQXAC9IVRw` | `rawCode: null`, `source: "none"` (must NOT guess from manual captions) |
| Multiple distinct ASR tracks with no original `audioTrackId` | Synthetic edge case (`a.en` + `a.pt`, no `audioTracks[].audioTrackId`) | `rawCode: null`, `source: "none"` |
| Missing `captions` and missing `streamingData` | Empty / partial `PlayerResponse` | `rawCode: null`, `source: "none"` |
| Malformed / out-of-bounds `defaultAudioTrackIndex` | `defaultAudioTrackIndex: 99`, negative index, `NaN` | Falls back safely to `.4` scan or `none`, never throws |

### 1.2 Language Normalization (`language.ts`)

| Input | Expected `LanguageClass` |
|---|---|
| `"en"`, `"en-US"`, `"en-GB"`, `"EN_au"` | `"english"` |
| `"pt"`, `"pt-BR"`, `"pt-PT"`, `"PT"` | `"portuguese"` |
| `"es"`, `"es-419"`, `"fr-FR"`, `"de"`, `"ja"`, `"zh-Hans"`, `"hi"` | `"other"` |
| `null`, `undefined`, `""`, `"   "`, `"und"`, `"zxx"`, `"123"` | `"unknown"` |

### 1.3 Classifier Invariants (`classifier.ts`)

- Audio signal present -> returns corresponding `LanguageClass`, `source`, and `isReliableAudioSignal: true`.
- Audio signal absent (`source: "none"`) with English title `"TypeScript Tutorial"` -> MUST still return `language: "unknown"` (verifies no silent title-language fallback).
- Audio signal `pt-BR.4` paired with auto-translated English title -> returns `language: "portuguese"`.

### 1.4 Filter Engine (`filter.ts`)

| Classification | Mode | Channel Allowlisted | Expected Decision |
|---|---|---|---|
| `english` | `strict` | No | `show` |
| `portuguese` | `strict` | No | `hide` |
| `other` | `strict` | No | `hide` |
| `unknown` | `strict` | No | `hide` |
| `portuguese` | `strict` | Yes (by `channelId` or normalized handle) | `show` |
| `unknown` | `strict` | Yes | `show` |
| Any | Filter paused | No | `show` |

---

## 2. Automated Integration & Boundary Tests (`src/content/`, `src/storage/`)

Executed offline using a lightweight DOM environment (e.g., `happy-dom` or `jsdom`).

### 2.1 Cross-World Protocol Validation (`protocol.ts`)
- Accepts valid `OEY_PLAYER_METADATA_V1` payloads from `https://www.youtube.com` with matching `event.source === window`.
- Rejects messages with wrong `origin`, wrong `source`, invalid `videoId` format, unexpected field types, or oversized arrays.
- Rejects messages whose `videoId` does not match the current active page URL (prevents stale `ytInitialPlayerResponse` bleed-over across SPA transitions).

### 2.2 DOM Card Extraction & SPA Recycling (`dom-cards.ts`, `dom-actions.ts`)
- Extracts `videoId` and channel metadata from:
  - Modern `yt-lockup-view-model` (Homepage, Subscriptions, Watch related, Search)
  - Legacy `ytd-video-renderer` (Search)
  - Legacy `ytd-rich-item-renderer` / `ytd-compact-video-renderer`
  - Shorts shelf `ytm-shorts-lockup-view-model` (`href="/shorts/<id>"`)
- Re-evaluates correctly when YouTube recycles an existing card element with a new `videoId` (stale `oey-hidden` class is cleared if the recycled card is now `english`).
- Non-destructive hiding: toggling pause removes `oey-hidden` cleanly without reloading the page.

### 2.3 Bounded Local Cache (`local-store.ts`)
- Persists and retrieves `{ language, source, updatedAt }` by `videoId`.
- Evicts oldest entries when exceeding max cache cap.
- Handles corrupt or missing storage payloads without throwing.

---

## 3. Static & Security Verification Checks

Run before any release or Phase 2 sign-off:

1. `npm run typecheck` (`tsc --noEmit`) passes with zero errors under `strict: true`.
2. `npm test` passes with zero skipped or failing tests.
3. `npm run build` produces a valid unpacked MV3 extension directory with `manifest.json`.
4. Static audit of built output confirms:
   - `manifest.json` contains only minimal permissions (`https://www.youtube.com/*`, optional `storage`).
   - Zero occurrences of `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `innerHTML`, `outerHTML`, `eval(`, or `new Function`.

---

## 4. Manual Verification Matrix (Microsoft Edge)

Load the built `dist/` folder unpacked at `edge://extensions` (Developer mode enabled).

| # | Scenario | Steps | Expected Result |
|---|---|---|---|
| 1 | Zero network requests | Open Edge DevTools -> Network tab, browse Home, Search, Watch, Shorts | Zero requests initiated by the extension |
| 2 | Search results (unvisited) | Search `"typescript tutorial"` and `"curso de python"` | Unvisited cards classified as `unknown`, hidden under strict mode; status pill displays hidden count and pause toggle works |
| 3 | Watch page — English video | Open an English video (`d56mG7DezGs`) | Classified `english`, plays normally, cached locally |
| 4 | Watch page — Portuguese video | Open a Portuguese video (`-VeVq64Fgw0`) | Classified `portuguese`, playback paused, local veil displayed with reason and `"Show this video"` override |
| 5 | Watch page — Auto-dubbed video | Open a Portuguese video/Short with English AI auto-dub (`77QG4eYW9s0`) while browser locale is `en-US` | Classified `portuguese` (not fooled by English auto-dub or English translated title) |
| 6 | Watch page — Manual captions only | Open `jNQXAC9IVRw` (no `audioTrack`, no `asr`) | Classified `unknown`, veiled explicitly with `no audio metadata` reason |
| 7 | SPA navigation & stale response check | Navigate Watch (EN) -> click Related (PT) -> Browser Back -> Search -> Home without full reload | Each page re-evaluates cleanly; previous video's language never leaks to the next video |
| 8 | Cache reflection on feed | After opening an English video, return to Search/Related where that `videoId` appears | Cached English video card remains visible while unvisited cards remain hidden as `unknown` |
| 9 | Shorts navigation | Open `/shorts/<id>` and scroll to next/previous Short | Active Short re-classifies on each transition |
| 10 | Authenticated Homepage & Subscriptions (user-local) | Sign in locally and open `/` and `/feed/subscriptions`, scroll down for infinite load | Dynamic cards detected without console errors; confirm whether authenticated feed cards still omit audio metadata and update `docs/METADATA_INVESTIGATION.md` if YouTube changes behavior |
