# Roadmap

## Active scope: AYRA avatar UI only

Focus on AYRA’s face, movement, local audio cues and exclusive Workspace UI. Preserve her identity and portrait crop (`object-fit: cover`, `object-position: 50% 4%`). Use local checks only; no server/DB/Rust/SKL/AMA/paid API work.

- [x] Clean avatar header, 6% crop, sidebar word wrapping, single-row chat controls and themed links; desktop/current viewport and phone screenshots reviewed.
- [x] Add exclusive Workspace with collapsible explorer, editor/preview and docked AYRA plus local-only browser fallback/history. Explorer, project creation, file editor, preview, browser history/reload and phone editor/AYRA toggle exercised in Chromium.
- [x] Add locally analyzed audio mouth cues with immediate end/stop cleanup; synthetic local WAV exercised through real Web Audio. 66 regression tests passed. Amplitude-based image cues are not phoneme-accurate lip sync; browser speech synthesis remains event/text-timed. No server or paid calls made.

- [x] Local speech/body timing checked in the earlier avatar request: queued/start/stop/error/mute behavior, late-event protection, desktop/phone crop and reduced motion. Seven timing regression tests and focused Chromium checks passed then; these are approximate image cues, not certified accurate audible lip sync.
- [x] Refined local blink scheduling, motion preference/visibility handling, word-boundary pauses and smoother listening/thinking/speaking body transitions. 64 tests passed, including 10 speech timing and 3 blink lifecycle tests; focused desktop/phone Chromium checks passed for start/pause/resume/stop/error/mute, transitions, reduced motion and unchanged cover / 50% 18% crop. Browser speech was mocked locally; audible lip-sync is not certified.
- [ ] Realistic live facial animation and accurate audible lip-sync validation: waiting on an approved live-face integration and an actual audio/video test. Do not present image overlays as genuine live facial animation.
- [ ] Tavus remains paused until a valid key is entered in the secure connection card. Do not retry or modify secrets; do not upload AYRA’s image or private conversations without separate permission.

## Current avatar refinement

- [x] Removed top title/dropdown/speaker controls; 4% cover framing and single-row KEY/Task/brain/mic checked at 1280×1800, 1022×577 and 390×844. Short frames scale the aligned portrait layer to preserve headphones and chin.
- [x] Dedicated scrollable reply/status box and local-only Task view verified, including KEY/BRAIN return, message submission and scrolling.
- [x] Softer breathing and pointer tilt, reduced motion, real Web Audio silence/onset/gaps/end/stop and local microphone cleanup verified. All 69 tests pass; focused lint clean. Microphone audio stays local and is not transcribed. Image/envelope cues are not phoneme-accurate visemes or genuine live facial expressions. No paid/server/Tavus calls observed.

## Extended local Q&A read test

- [x] Added the exact five Q&A pairs, editable/restore controls, strict parsing and installed-local-voice selection. Verified in desktop/phone Chromium; remote voice fixture excluded.
- [x] Per-answer diagnostics sample actual mouth overlay opacity, blink activations and rendered rotation; event-relative first-open onset/tail, cue peak and explicit silent-gap drift displayed. Question/answer remains visible below the avatar. One-second ellipsis pause verified. No waveform or physical jaw measurements claimed.
- [x] Full five-answer event rehearsal passed at 1280×1800 and 390×844, plus custom script, stop, validation, restore and return to replies. 85 tests pass, focused lint clean. Cover/4% framing and visible headphones/chin reviewed.
- [ ] Audible Q&A pronunciation, internal acoustic pauses and true audio onset/tail validation are blocked: sandbox Chromium reports no installed local voices. Native run correctly returns an error and no diagnostics; no remote fallback or external API/secret/server changes.

## Local voice setup and waveform rerun

- [x] Added local voice setup with official Windows/Mac guidance, detected voice count, refresh and strict local-only selection; native Chromium has no voices and correctly declines speech.
- [x] Optional single recording mapped to an answer plus no-file Web Audio calibration. Both use decoded PCM/AudioContext-clock timing, distinct from speech-event timing; no uploads or remote APIs.
- [x] Real Web Audio five-line calibration passed at 1280×1800, 1022×577 and 390×844, plus optional single file, stop, invalid file, script-edit clearing and return to replies. Current Factory Tasks screen setup also verified. Cover/4% framing and reply box unchanged. 91 tests pass, focused lint clean. Calibration is not spoken-script validation; user explicitly skipped recordings.

## Retired scope

Previous server paths, Rust API contracts, core_factory tables, SKL/AMA routes, cross-domain readiness, deployment checks (#8), Franchise/Reseller demo and backup review (#9), and other Factory expansion tasks are no longer active. Retired does not mean completed or verified. Existing application code and data remain untouched.
## Q&A event rehearsal results

These are mocked speech events with actual DOM frame sampling, not audible speech or acoustic proof. First-open onset can include closed-lip consonants. Image-cue strength is normalized, not jaw displacement.

| Answer | Onset desktop / phone | Tail desktop / phone | Cue peak | Blinks desktop / phone | Tilt peak | Silent drift |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 182 ms / 183 ms | 12 ms / 9 ms | 1 | 1 / 1 | 0.16° | 0 ms |
| 2 | 10 ms / 10 ms | 12 ms / 14 ms | 1 | 1 / 0 | 0.16° | 0 ms |
| 3 | 12 ms / 13 ms | 15 ms / 12 ms | 1 | 1 / 1 | 0.16° | 0 ms |
| 4 | 14 ms / 12 ms | 11 ms / 12 ms | 1 | 1 / 1 | 0.16° | 0 ms |
| 5 | 11 ms / 13 ms | 18 ms / 15 ms | 1 | 1 / 1 | 0.16° | 0 ms |

Answer 5 ellipsis pause: 1000 ms in desktop and phone event rehearsals. Acoustic onset/tail: unmeasured for every line.

## Real Web Audio calibration results

No voices or recordings supplied; generated non-speech tones played through real Web Audio. These are PCM/audio-clock-to-render timings, not microphone/speaker acoustic measurements. Each line uses two tones separated by one second; 5 ms RMS windows and browser resampling yield approximately 1993 ms total silence in the 3000 ms file.

| Line | Onset desktop / compact / phone | Tail desktop / compact / phone | Silent drift desktop / compact / phone |
| --- | --- | --- | --- |
| 1 | 26 ms / 35 ms / 23 ms | 39 ms / 30 ms / 30 ms | 32 ms / 41 ms / 38 ms |
| 2 | 35 ms / 26 ms / 35 ms | 30 ms / 21 ms / 30 ms | 41 ms / 41 ms / 41 ms |
| 3 | 26 ms / 26 ms / 26 ms | 21 ms / 28 ms / 39 ms | 41 ms / 41 ms / 32 ms |
| 4 | 35 ms / 26 ms / 14 ms | 30 ms / 21 ms / 28 ms | 41 ms / 41 ms / 32 ms |
| 5 | 26 ms / 14 ms / 26 ms | 28 ms / 28 ms / 39 ms | 41 ms / 32 ms / 32 ms |

Cue peak 1, tilt peak 0.16°, 0–1 blinks per line. Measured sound-edge settling is nonzero and is not represented as perfect zero-tail lip sync. Spoken Hindi pronunciation, physical jaw motion and speaker/device latency remain unverified; no remote fallback used.

## Face-to-face voice call refinement

- [x] Added compact call controls and phases, continuous/PTT local capture, strict on-device recognition guard and typed fallback. Native local speech models are unavailable in sandbox; recognition events are fixture-tested.
- [x] Verified Low-GPU Audio-Only, real Web Audio calibration playback, synthetic-microphone VAD barge-in, interrupt, mute, keyboard PTT, natural end and return at 1280×1800, 1022×577 and 390×844. Reply/status stays visible and cover/4% framing retained. Native microphone-unavailable fallback, invalid recording and hidden-page cleanup also passed on the current Tasks route. All 100 tests passed, focused lint clean, latest build OK. No provider/server-function requests.
- Real Gemini streaming is deliberately inactive: user selected Local rehearsal only. BYOK slot is disabled and collects no keys; streaming text is a labeled scripted rehearsal, not an AI reply. Test Voice uses calibration or optional local recording, not synthesized speech. Physical microphone/voice accuracy and mobile screen-lock behavior remain unverified; warning is visible. No server, DB, Rust, paid API or secret changes.

## Gemini live test
- [x] Secure Gemini key connection created and linked; app credential model-list check HTTP 200.
- [ ] Add authenticated, constrained short-lived token issuance and real audio/transcript streaming with clean interruption.
- [ ] Verify token protection, UI, playback cleanup and one real live test. No automatic retry or local-rehearsal substitution for failed live calls.
