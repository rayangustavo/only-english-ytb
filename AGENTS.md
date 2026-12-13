# AGENTS.md

## Project Overview

Local-only Microsoft Edge extension (Manifest V3, TypeScript) that filters YouTube videos using language metadata already present in the YouTube page or its already-loaded page data.

## Non-Negotiable Constraints

- **Local execution only:** Zero backend services, zero external APIs, zero analytics, zero telemetry. The only permitted network calls are same-origin `GET https://www.youtube.com/watch?v=<11-char-id>` (`src/content/watch-metadata-fetcher.ts`) and `GET https://www.youtube.com/results?...` (`src/content/replacement-engine.ts`), both strictly with `credentials: "omit"`, bounded/throttled, and cached in `chrome.storage.local` so neither watch history nor search history is polluted.
- **No undocumented internal APIs:** Never call `/youtubei/v1/*` or other internal YouTube endpoints unless documented and explicitly approved first.
- **No media processing:** No speech recognition, audio capture, or video downloading.
- **Minimal permissions:** Restrict `content_scripts` to `https://www.youtube.com/*`. Use `chrome.storage.local` (never `sync`) only when persistence is needed. Do not add broad permissions (`tabs`, `cookies`, `webRequest`, `<all_urls>`).
- **Minimalist stack:** Strict TypeScript with minimal tooling. Avoid UI frameworks and unnecessary runtime dependencies.

## Classification and Filtering Rules

- Language classes are strictly: `english`, `portuguese`, `other`, `unknown`.
- Default mode is `strict`: show `english`; hide `portuguese`, `other`, and `unknown`.
- Prioritize reliable audio-language metadata (original non-auto-dubbed audio track, then unambiguous single-audio ASR caption track).
- **Guard against AI auto-dubbing:** Never rely on `audioIsDefault === true` without checking `isAutoDubbed` / original track resolution (`defaultAudioTrackIndex` and `.4` track suffix).
- **Never silently fall back to title/description language detection** when audio-language metadata is missing. Missing audio metadata must yield `unknown` explicitly.
- Maintain local channel lists (`allowedChannelIds` and `blockedChannelIds`, including automatic local blocking after 2 distinct confirmed non-English videos from a non-allowlisted channel).

## Architecture and Security Boundaries

- Keep pure classification, extraction, normalization, and filtering logic under `src/core/` with zero DOM or `chrome.*` dependencies.
- Keep the `MAIN`-world script (`src/content/main-bridge.ts`) minimal and read-only. Validate all `window.postMessage` payloads in the `ISOLATED` world (`event.source === window`, `event.origin === "https://www.youtube.com"`, schema checks, and `videoId` match against current URL).
- Never use `innerHTML`, `outerHTML`, `eval`, or `new Function`. Build injected DOM elements using `document.createElement` and `textContent`.
- Never remove YouTube's recycled Polymer/Lit card nodes from the DOM; hide reversibly via CSS classes and track per-element state cleanly across SPA navigations.

## Documentation Maintenance

- Any dependency on undocumented YouTube JSON fields, player methods, custom events, or DOM tags must be documented in `docs/METADATA_INVESTIGATION.md` and `docs/ARCHITECTURE.md`.
- Always distinguish verified empirical findings from assumptions in investigation docs.
- Never commit cookies, session tokens, tracking tokens, or personal account data in fixtures or documentation.

## Verification Before Completion

Before completing any implementation change in Phase 2+:

1. Run typechecking (`npm run typecheck`).
2. Run automated offline unit and integration tests (`npm test`).
3. Run the extension build (`npm run build`).
4. Confirm no prohibited network APIs or unnecessary manifest permissions were introduced.
