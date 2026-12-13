# YouTube Language Metadata Investigation

## Scope and Methodology

This document records how YouTube exposes video language metadata across desktop web contexts, using only data already delivered in the page HTML, embedded JSON payloads, or DOM.

- **Inspection date:** 2026-12-12
- **Client profile:** Unauthenticated HTTP requests with a desktop Microsoft Edge User-Agent (`Edg/131.0.0.0`), no personal account cookies, and no credentials.
- **Locale tests:** Tested with `Accept-Language: en-US,en;q=0.9` and verified auto-dubbing / auto-translation behavior against `Accept-Language: pt-BR,pt;q=0.9`.
- **Inspected public pages:**
  - Homepage: `https://www.youtube.com/`
  - Search (English query): `https://www.youtube.com/results?search_query=typescript+tutorial`
  - Search (Portuguese query): `https://www.youtube.com/results?search_query=curso+de+python+portugues`
  - Public browse grid reference (`richGridRenderer`): `https://www.youtube.com/@Fireship/videos`
  - Subscriptions feed: `https://www.youtube.com/feed/subscriptions`
  - Watch pages:
    - Multi-audio + AI auto-dubbed English video (`d56mG7DezGs`)
    - Multi-audio + creator-dubbed English video (`0e3GPea1Tyg`)
    - Single-audio Portuguese video with ASR captions (`-VeVq64Fgw0`)
    - Single-audio English video with ASR captions only (`JQ9DVTD6fGw`)
    - Single-audio English video with manual + ASR captions (`dQw4w9WgXcQ`)
    - Single-audio English video with manual captions only (`jNQXAC9IVRw`)
  - Shorts page: Portuguese Short with AI auto-dubbing (`https://www.youtube.com/shorts/77QG4eYW9s0`)

Verified findings are separated explicitly from assumptions throughout this document.

---

## Key Findings (Verified)

1. **`defaultAudioLanguage` is absent from YouTube web payloads.**
   `defaultAudioLanguage` is a YouTube Data API v3 (`videos.list` -> `snippet.defaultAudioLanguage`) field. It did not appear anywhere in `ytInitialData`, `ytInitialPlayerResponse`, `microformat`, `videoDetails`, `<meta>` tags, or `<script type="application/ld+json">` (`VideoObject`). `<html lang>` reflects the YouTube UI locale, not video audio language.

2. **No audio-language metadata exists before opening a video.**
   Across search results (`videoRenderer`, `lockupViewModel`, `shortsLockupViewModel`), watch-page related videos (`secondaryResults` -> `lockupViewModel`), and public browse grids (`richItemRenderer` -> `lockupViewModel`), zero audio-track or caption-language fields are included in `ytInitialData`.

3. **Opened watch pages and opened Shorts expose audio-language signals in `ytInitialPlayerResponse`, with important caveats:**
   - **Multi-audio / dubbed videos** expose `streamingData.adaptiveFormats[].audioTrack` (`id`, `displayName`, `audioIsDefault`, `isAutoDubbed`) and `captions.playerCaptionsTracklistRenderer.audioTracks[defaultAudioTrackIndex].audioTrackId`.
   - **Single-audio videos** omit the `audioTrack` object from `streamingData.adaptiveFormats` and omit `audioTrackId` from `captions.audioTracks`. In many cases, `captions.playerCaptionsTracklistRenderer.captionTracks` contains an Automatic Speech Recognition (ASR) track with `kind: "asr"` and `vssId: "a.<lang>"` (e.g., `a.en`, `a.pt`). However, videos with only manual captions (`jNQXAC9IVRw`) or no captions at all have no audio-language signal in `ytInitialPlayerResponse`.

4. **AI auto-dubbing flips `audioIsDefault` based on request locale (`Accept-Language`).**
   - Requesting English video `d56mG7DezGs` with `Accept-Language: pt-BR` set `audioIsDefault: true, isAutoDubbed: true` on `pt-BR.10` and `audioIsDefault: false` on original `en-US.4`.
   - Requesting Portuguese Short `77QG4eYW9s0` with `Accept-Language: en-US` set `audioIsDefault: true, isAutoDubbed: true` on `en-US.10` and `audioIsDefault: false` on original `pt-BR.4`.
   - In both cases, `captions.playerCaptionsTracklistRenderer.defaultAudioTrackIndex` still pointed to the original track (`en-US.4` and `pt-BR.4`), and the `.4` suffix identified the original audio track.
   - `audioTrack.displayName` is localized to the UI language (e.g., `"Inglês (US) original"` vs `"English (US) original"`), so string matching on `"original"` is locale-fragile.

5. **YouTube auto-translates titles on unopened cards.**
   Portuguese Short `77QG4eYW9s0` (original audio `pt-BR.4`) appeared in search results under `Accept-Language: en-US` with the English title `"Your first Python program and the 2 mistakes every beginner makes"`. Titles cannot be treated as proof of spoken language.

6. **Modern `lockupViewModel` has largely replaced legacy renderers.**
   Watch-page `secondaryResults` returned 20 `lockupViewModel` entries and 0 `compactVideoRenderer` entries. Public `richGridRenderer` returned 30 `lockupViewModel` entries and 0 `videoRenderer` entries. Search returned a mix of `videoRenderer`, `lockupViewModel`, and `shortsLockupViewModel`.

---

## Context-by-Context Matrix

| Context | Verification Status | Audio-Language Metadata | `defaultAudioLanguage` or Equivalent | Title & Description | Accessible From | Available Before Opening | Reliability & Consistency |
|---|---|---|---|---|---|---|---|
| **1. Homepage recommendations** (`/`) | **Unauthenticated verified; authenticated feed assumed** (logged-out `/` returned only `feedNudgeRenderer` with 0 videos; compared against public `richGridRenderer` on `/@Fireship/videos`) | **Assumed: None** (public `richGridRenderer` `lockupViewModel` items have none) | None | Title: Yes (`lockupMetadataViewModel.title.content`). Description: No. | `ytInitialData` and DOM (`ytd-rich-item-renderer` / `yt-lockup-view-model`) | No audio metadata pre-open | **Low for spoken language:** no audio fields; titles may be auto-translated. |
| **2. Search results** (`/results?search_query=...`) | **Verified** (EN & PT queries) | **None** across `videoRenderer`, `lockupViewModel`, and `shortsLockupViewModel` | None | Title: Yes. Description: 1-line `detailedMetadataSnippets` on `videoRenderer` only; absent on `lockupViewModel` and `shortsLockupViewModel`. | `ytInitialData` and DOM (`ytd-video-renderer`, `yt-lockup-view-model`, `ytm-shorts-lockup-view-model`) | No audio metadata pre-open | **Low for spoken language:** no audio fields; description snippet is truncated and missing on `lockupViewModel`; titles may be auto-translated. |
| **3a. Shorts shelf cards** (in search / feeds) | **Verified** (30 `shortsLockupViewModel` items in search) | **None** (`inlinePlayerData.enableAudioControl` is a UI boolean only) | None | Title: Yes (`overlayMetadata.primaryText.content`). Description: No. | `ytInitialData` and DOM (`ytm-shorts-lockup-view-model`) | No audio metadata pre-open | **Very low:** no audio fields; verified auto-translated English title on a Portuguese Short (`77QG4eYW9s0`). |
| **3b. Opened Shorts player** (`/shorts/<id>`) | **Verified** (`77QG4eYW9s0`) | **Yes, for active Short** via `ytInitialPlayerResponse` (multi-audio `audioTrack` + `captions.defaultAudioTrackIndex` + ASR captions) | Equivalent: `audioTracks[defaultAudioTrackIndex].audioTrackId` / `.4` track in `streamingData.adaptiveFormats[].audioTrack` / ASR `captionTracks` | Full title (`videoDetails.title`) and full description (`videoDetails.shortDescription`, `microformat.description`). | Embedded `ytInitialPlayerResponse` (`MAIN` world) and runtime player API | Only once Short loads (not for unplayed shelf cards; queued `reelWatchEndpoint` items in `ytInitialData` contain no audio language) | **High for multi-audio `.4` / `defaultAudioTrackIndex`; medium-high for single-audio ASR; unavailable if neither exists.** |
| **4. Subscription feed** (`/feed/subscriptions`) | **Unauthenticated verified; authenticated feed assumed** (logged-out returned `backgroundPromoRenderer` sign-in wall) | **Assumed: None** (uses `twoColumnBrowseResultsRenderer` -> `richGridRenderer` / `shelfRenderer` card models without player payloads) | None | Assumed: Title yes; description absent in grid mode (present only as short snippet in legacy list view if enabled). | `ytInitialData` and DOM (`ytd-rich-item-renderer` / `yt-lockup-view-model`) | No audio metadata pre-open | **Assumed low for spoken language** (requires local user verification while signed in). |
| **5a. Related videos on watch page** (`secondaryResults`) | **Verified** (20 `lockupViewModel` items on `d56mG7DezGs`) | **None** | None | Title: Yes (`lockupMetadataViewModel.title.content`). Description: No. | `ytInitialData` and DOM (`yt-lockup-view-model` inside `#related`) | No audio metadata pre-open | **Low for spoken language:** no audio fields, no description. |
| **5b. Active video on watch page** (`/watch?v=...`) | **Verified** (6 diverse videos) | **Yes, conditional** via `ytInitialPlayerResponse` (multi-audio `audioTrack` + `defaultAudioTrackIndex`; single-audio ASR `captionTracks`) | Equivalent: `captions.audioTracks[defaultAudioTrackIndex].audioTrackId`, `streamingData.adaptiveFormats[].audioTrack` (`.4`), or ASR `captionTracks` (`kind: "asr"`) | Full title (`videoDetails.title`) and full description (`videoDetails.shortDescription`, `microformat.description`). | `window.ytInitialPlayerResponse` on initial load; `#movie_player.getPlayerResponse()` on SPA transitions (`MAIN` world) | Available only on the opened watch page (already loaded by YouTube) | **High when original track ID (`.4` / `defaultAudioTrackIndex`) is present; medium-high for single-audio ASR; absent for manual-only or uncaptioned single-audio videos.** |

---

## Signal Reliability Analysis

### Verified Audio-Language Signals (Watch & Opened Shorts Only)

1. **Original Audio Track ID (Highest reliability — multi-audio / dubbed videos)**
   - **Sources:**
     - `ytInitialPlayerResponse.captions.playerCaptionsTracklistRenderer.audioTracks[defaultAudioTrackIndex].audioTrackId`
     - `ytInitialPlayerResponse.streamingData.adaptiveFormats[].audioTrack` (`id`, `isAutoDubbed`, `audioIsDefault`)
   - **Observed track ID format:** `<bcp47>.<typeCode>`, where verified type codes are:
     - `.4`: Original creator audio (`en-US.4`, `pt-BR.4`).
     - `.3`: Creator-uploaded / studio dub (`hi.3`, `pt.3`, `es.3`).
     - `.10`: YouTube AI auto-dub (`pt-BR.10`, `en-US.10`), paired with `isAutoDubbed: true`.
   - **Caveat:** Do not use `audioIsDefault === true` directly; YouTube sets `audioIsDefault: true` on auto-dubbed tracks matching the user's locale. Always resolve the non-auto-dubbed original track (preferring `audioTrackId` at `defaultAudioTrackIndex` when not `.10` / `isAutoDubbed`, or an `audioTrack` whose `id` ends with `.4` and has `!isAutoDubbed`).

2. **Automatic Speech Recognition Caption Track (Medium-high reliability — single-audio videos)**
   - **Source:** `ytInitialPlayerResponse.captions.playerCaptionsTracklistRenderer.captionTracks[]` where `kind === "asr"` (and `vssId` starts with `"a."`, e.g., `a.en`, `a.pt`).
   - **When present:** For single-audio videos without `audioTrack` metadata (`-VeVq64Fgw0`, `JQ9DVTD6fGw`), YouTube's speech pipeline generates an ASR track tagged with the detected spoken language (`languageCode`).
   - **Caveats:**
     - Multi-audio videos with auto-dubbing can carry multiple ASR tracks (e.g., `77QG4eYW9s0` had `a.en`, `a.pt`, and `a.es`). ASR must **only** be used as a fallback when no original `audioTrackId` is present and there is a single unambiguous ASR `languageCode`.
     - ASR can be absent on newly uploaded, uncaptioned, instrumental/music, or captions-disabled videos, and on older videos with manual captions only (`jNQXAC9IVRw`).
     - ASR language detection can occasionally mislabel short or heavily accented clips.

3. **Manual Caption Tracks (Not reliable for spoken audio)**
   - **Source:** `captionTracks[]` where `kind` is omitted (`vssId: ".en"`, `".de"`, `".pt-BR"`).
   - **Why excluded from classification:** Manual tracks represent translated or creator-uploaded subtitles in arbitrary languages (e.g., `jNQXAC9IVRw` has `.en` and `.de`; `dQw4w9WgXcQ` has 6 manual languages). They do not reliably identify spoken language.

4. **Title and Description Text (Auxiliary only — never definitive)**
   - Verified empirically that YouTube auto-translates titles (`77QG4eYW9s0`) and creators frequently publish bilingual or English-titled non-English videos. Must never be used as a silent fallback when audio metadata is missing.

---

## Verified Findings vs. Assumptions

### Verified Directly Against Live Payloads (2026-12-12)
- `defaultAudioLanguage` is absent from all inspected web HTML/JSON payloads.
- Search `videoRenderer`, search/browse/related `lockupViewModel`, and `shortsLockupViewModel` contain zero audio-language or caption-language fields.
- Watch pages and opened Shorts pages embed `ytInitialPlayerResponse` containing `streamingData.adaptiveFormats[].audioTrack` (multi-audio) and `captions.playerCaptionsTracklistRenderer` (audio tracks + caption tracks).
- `Accept-Language` causes `audioIsDefault` to point to an AI auto-dubbed `.10` track while `defaultAudioTrackIndex` and the `.4` suffix preserve the original spoken language.
- Shorts shelf titles are subject to automatic translation based on `Accept-Language`.
- Watch `secondaryResults` and public channel grids use `lockupViewModel` rather than `compactVideoRenderer` / `videoRenderer`.

### Assumptions Requiring Local Authenticated Verification
- **Authenticated Homepage recommendations (`/`):** Assumed to use `richGridRenderer` -> `richItemRenderer` -> `lockupViewModel` (and Shorts shelves with `shortsLockupViewModel`), with the same absence of audio-language metadata verified on public `richGridRenderer` (`/@Fireship/videos`) and search.
- **Authenticated Subscription feed (`/feed/subscriptions`):** Assumed to use `richGridRenderer` / `lockupViewModel` (grid view) or `videoRenderer` (list view), also without pre-open audio-language metadata.
- **SPA runtime behavior in Microsoft Edge:** Based on documented Chromium/YouTube web behavior, `window.ytInitialData` and `window.ytInitialPlayerResponse` reflect only the initial full document load and become stale after client-side navigation, while `yt-navigate-finish` fires on SPA route changes and `#movie_player.getPlayerResponse()` returns the live active video's `playerResponse`. This must be verified in Microsoft Edge during Phase 2 manual testing.
- **Track ID code stability (`.4`, `.3`, `.10`):** Observed consistently across all inspected multi-audio videos, but undocumented by YouTube and subject to change without notice.

---

## Sanitized Example Metadata Structures

Tracking parameters, click tokens, URLs with signatures, and user/session identifiers have been removed.

### 1. Search Result — `videoRenderer` (No Audio-Language Fields)

```json
{
  "videoId": "d56mG7DezGs",
  "title": {
    "runs": [{ "text": "TypeScript Tutorial for Beginners" }]
  },
  "ownerText": {
    "runs": [
      {
        "text": "Programming with Mosh",
        "navigationEndpoint": {
          "browseEndpoint": {
            "browseId": "UCWv7vMbMWH4-V0ZXdmDpPBA",
            "canonicalBaseUrl": "/@programmingwithmosh"
          }
        }
      }
    ]
  },
  "detailedMetadataSnippets": [
    {
      "snippetText": {
        "runs": [
          { "text": "Write better, more scalable JavaScript with " },
          { "text": "TypeScript", "bold": true },
          { "text": "! This beginner-friendly " },
          { "text": "tutorial", "bold": true },
          { "text": " gets you started fast..." }
        ]
      }
    }
  ]
}
```

### 2. Watch Related Video / Browse Card — `lockupViewModel` (No Audio-Language or Description Fields)

```json
{
  "contentId": "ZVnjOPwW4ZA",
  "contentType": "LOCKUP_CONTENT_TYPE_VIDEO",
  "metadata": {
    "lockupMetadataViewModel": {
      "title": {
        "content": "Next js Tutorial for Beginners | Nextjs 13 (App Router) with TypeScript"
      },
      "image": {
        "decoratedAvatarViewModel": {
          "rendererContext": {
            "commandContext": {
              "onTap": {
                "innertubeCommand": {
                  "browseEndpoint": {
                    "browseId": "UCWv7vMbMWH4-V0ZXdmDpPBA",
                    "canonicalBaseUrl": "/@programmingwithmosh"
                  }
                }
              }
            }
          }
        }
      },
      "metadata": {
        "contentMetadataViewModel": {
          "metadataRows": [
            { "metadataParts": [{ "text": { "content": "Programming with Mosh" } }] },
            { "metadataParts": [{ "text": { "content": "1.4M" } }, { "text": { "content": "3y ago" } }] }
          ]
        }
      }
    }
  }
}
```

### 3. Shorts Shelf Card — `shortsLockupViewModel` (Auto-Translated Title, No Audio Metadata)

```json
{
  "entityId": "shorts-shelf-item-77QG4eYW9s0",
  "overlayMetadata": {
    "primaryText": {
      "content": "Your first Python program and the 2 mistakes every beginner makes"
    },
    "secondRow": {
      "metadataParts": [{ "text": { "content": "1K views · 7h ago" } }]
    }
  },
  "onTap": {
    "innertubeCommand": {
      "reelWatchEndpoint": {
        "videoId": "77QG4eYW9s0"
      }
    }
  }
}
```

### 4. Opened Watch / Short — Multi-Audio `ytInitialPlayerResponse` (With AI Auto-Dubbing)

Excerpt from `77QG4eYW9s0` requested with `Accept-Language: en-US` (Portuguese original, English auto-dub marked `audioIsDefault: true`):

```json
{
  "videoDetails": {
    "videoId": "77QG4eYW9s0",
    "channelId": "UCxxxxxxxxxxxxxxxxxxxxxx",
    "author": "Channel Name",
    "title": "Your first Python program and the 2 mistakes every beginner makes",
    "shortDescription": "..."
  },
  "streamingData": {
    "adaptiveFormats": [
      {
        "itag": 251,
        "mimeType": "audio/webm; codecs=\"opus\"",
        "audioTrack": {
          "displayName": "English (US)",
          "id": "en-US.10",
          "audioIsDefault": true,
          "isAutoDubbed": true
        }
      },
      {
        "itag": 251,
        "mimeType": "audio/webm; codecs=\"opus\"",
        "audioTrack": {
          "displayName": "Portuguese (BR) original",
          "id": "pt-BR.4",
          "audioIsDefault": false
        }
      }
    ]
  },
  "captions": {
    "playerCaptionsTracklistRenderer": {
      "defaultAudioTrackIndex": 2,
      "audioTracks": [
        { "captionTrackIndices": [1, 0, 2], "audioTrackId": "es-US.10" },
        { "captionTrackIndices": [1, 0, 2], "audioTrackId": "en-US.10" },
        { "captionTrackIndices": [1, 0, 2], "audioTrackId": "pt-BR.4" }
      ],
      "captionTracks": [
        { "vssId": "a.en", "languageCode": "en", "kind": "asr" },
        { "vssId": "a.pt", "languageCode": "pt", "kind": "asr" },
        { "vssId": "a.es", "languageCode": "es", "kind": "asr" }
      ]
    }
  }
}
```

### 5. Opened Watch — Single-Audio `ytInitialPlayerResponse` (No `audioTrack` Field, ASR Only)

Excerpt from `-VeVq64Fgw0` (Portuguese single-audio tutorial):

```json
{
  "videoDetails": {
    "videoId": "-VeVq64Fgw0",
    "channelId": "UCxxxxxxxxxxxxxxxxxxxxxx",
    "author": "Channel Name",
    "title": "Curso de Python ...",
    "shortDescription": "..."
  },
  "streamingData": {
    "adaptiveFormats": [
      {
        "itag": 251,
        "mimeType": "audio/webm; codecs=\"opus\""
      }
    ]
  },
  "captions": {
    "playerCaptionsTracklistRenderer": {
      "defaultAudioTrackIndex": 0,
      "audioTracks": [
        { "captionTrackIndices": [0] }
      ],
      "captionTracks": [
        { "vssId": "a.pt", "languageCode": "pt", "kind": "asr" }
      ]
    }
  }
}
```

---

## Implications for MVP Design

1. **Unopened cards lack pre-bundled audio metadata:** Cards in Homepage, Search, Subscriptions, Watch Related, and Shorts shelves contain zero audio-language fields in `ytInitialData`.
2. **Same-origin `GET /watch?v=<id>` (`credentials: "omit"`) vs. `/youtubei/v1/player` (Verified on 2026-12-12):**
   - Unauthenticated `POST /youtubei/v1/player` (`WEB` client, even with live `clientVersion` and `visitorData`) returned `status: "UNPLAYABLE"` with zero `captions` and zero `streamingData` (YouTube requires PO-token/BotGuard attestation).
   - Unauthenticated `GET https://www.youtube.com/watch?v=<id>` (with `credentials: "omit"`) returned `200 OK` (~330–390 KB gzip) containing full `ytInitialPlayerResponse` (`defaultAudioTrackIndex`, `.4` original audio tracks, and ASR captions) for both standard videos (`d56mG7DezGs`, `-VeVq64Fgw0`) and Shorts (`77QG4eYW9s0`), without sending session cookies or recording watch history.
3. **Opened `/watch` and `/shorts` pages can be classified directly on-page:** Because YouTube already loads `ytInitialPlayerResponse`, `ytd-watch-flexy.playerData`, and `#movie_player.getPlayerResponse()`, opened videos can be classified directly and cached locally by `videoId` alongside local channel lists (`allowedChannelIds`, `blockedChannelIds`).
4. **No `/youtubei/v1/*` endpoints are called:** Only bounded, throttled, viewport-scoped same-origin `GET https://www.youtube.com/watch?v=<id>` (`credentials: "omit"`) lookups are used for uncached visible feed cards, backed by a circuit breaker on HTTP 429/403/network errors.

---

## Additional Undocumented Player & SPA Dependencies (v2)

The following internal YouTube DOM APIs are undocumented and subject to change across YouTube web deployments. All call sites guard for presence, validate inputs, and degrade safely when absent.

1. **Player audio track switching (`#movie_player` / `#shorts-player`):**
   - Methods: `getAvailableAudioTracks()`, `getAudioTrack()`, `setAudioTrack(track)`.
   - Track object property names vary across YouTube JS bundles (fields such as `id`, `audioTrackId`, `xtags`, `displayName`, `name`, `isAutoDubbed`, `isOriginal` may live at top-level or nested 1 level deep inside a minified property).
   - `src/core/audio-track-selector.ts` inspects track objects defensively, prioritizes the exact original English track ID resolved from `PlayerMetadataDTO` (`.4` suffix, `!isAutoDubbed`), passes back the exact unmodified object reference to `setAudioTrack`, and enforces at most once per `videoId` per navigation so manual user track changes are respected.
2. **Client-side SPA navigation (`ytd-app` `yt-navigate` event):**
   - Dispatching `new CustomEvent('yt-navigate', { bubbles: true, composed: true, detail: { endpoint: { commandMetadata: { webCommandMetadata: { url: '/watch?v=<id>', webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 } }, watchEndpoint: { videoId: '<id>' } } } })` on `ytd-app` triggers YouTube's client-side router without a full page reload.
   - Used strictly on unmodified primary-button clicks on inline replacement cards (`videoId` validated against `/^[A-Za-z0-9_-]{11}$/`), with an automatic `400 ms` fallback to `window.location.assign('/watch?v=<id>')` if the URL does not transition.
