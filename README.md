# TypePilot

A Chrome MV3 extension that types text into Google Docs like a human, one keystroke at a time, using a log-normal timing model with digraph speed tables, word-boundary pauses, and sentence/paragraph delays.

## How it works

TypePilot has two delivery paths, both driven by the same lazy keystroke generator (`src/typing/engine.ts`):

1. **CDP (primary, default)** — the background service worker attaches `chrome.debugger` to the active Google Docs tab and dispatches real trusted input via `Input.dispatchKeyEvent` / `Input.insertText`. This is the same route Puppeteer's `keyboard.type` uses, so Google Docs accepts it even though it ignores synthetic DOM events. Shifted characters wrap the stroke in real Shift down/up key events; Enter, Tab, space, and all US-layout punctuation map to their physical key codes; non-ASCII characters (accents, em dashes, emoji) use `Input.insertText`.
2. **Iframe fallback** (`src/content/inputSimulator.ts`) — if the debugger cannot attach (for example, DevTools is open on the tab), the content script dispatches legacy key events into Google Docs' hidden `docs-texteventtarget-iframe`. This can be forced from the popup's Delivery selector.

The debugger detaches automatically when typing finishes or stops. Chrome shows a temporary "debugging this browser" notice while attached.

## Build

Requires Node 20+ and pnpm.

```bash
pnpm install
pnpm test     # unit tests (node:test, no deps)
pnpm build    # tsc + vite (popup/background) + vite (IIFE content script)
pnpm lint     # eslint
pnpm verify   # headless-Chrome E2E against dist/ (run build first; Node 22.18+)
```

`pnpm verify` loads the built extension in headless Chrome and checks the popup terms gate (with embedded EULA, Privacy Policy, and Website Disclaimer), typo slider, button colors, kill-switch hint, WPM inputs (clearing one empty and typing a replacement without a leading zero), and the practice typing view (shows the correction-speed note, autofocuses the typing field, hides the current-character underline when blurred, types the sentence-style passage, waits for the saved calibration profile with all 93 per-character timing ranges, and confirms My typing shows and survives reopening the popup); it then checks ten scenarios: CDP typing into a local contenteditable, CDP typing into a Docs-shaped hidden `docs-texteventtarget-iframe`, iframe-fallback typing through the content script, forced-typo (`errorRate: 1`) CDP and iframe-fallback runs that also assert the final stats, fast-mode CDP and iframe runs, and kill-switch runs from the page window and the hidden iframe for both CDP and iframe delivery. Set `CHROME_PATH` if Chrome is not in a standard location.

Build output goes to `dist/`. `background.js` is an ES module service worker, `popup.js` is loaded by the popup page, and `content.js` is a self-contained classic script.

## Install and use

1. Run `pnpm build`.
2. Open `chrome://extensions` in Chrome, enable **Developer mode**, click **Load unpacked**, and select the `dist/` folder.
3. Open a Google Doc and click inside the document body (place the cursor where text should go).
4. Click the TypePilot toolbar icon, read the terms notice, and click **I Agree** to continue.
5. Paste text, choose a profile or adjust WPM / pause frequency / typo percentage / correction speed / delivery mode, then click **Start typing**.
6. **Stop** (or press **Alt+Shift+X** while a Doc is focused, even with the popup closed) cancels at the next keystroke boundary. The popup shows progress, character/word counts, effective WPM, and elapsed time. Settings and the draft text are persisted in `chrome.storage.local`.

Timing compensates for pauses, typos, and new-line thinking pauses so effective speed stays close to the chosen WPM range. Symbols and quotes get a randomized extra delay over letters, with shifted symbols delayed more than unshifted punctuation. The practice test uses a sentence-style passage covering every printable ASCII character except `\` and `|` (dropped for simplicity), records each character's fastest and slowest interval and stores them as a per-character range; My typing samples a random delay inside that range for each character. Fix any typos with Backspace during practice so it can also gauge your correction speed. Typos include adjacent-key errors on letters and top-row digits (`1234567890`), never numpad neighbors; corrections always restore the exact source text.

If CDP attaches, the popup shows `CDP` and typing should land in the document. If the debugger is unavailable, TypePilot automatically falls back to the iframe path. To use CDP, close Chrome DevTools for the Docs tab before starting (only one debugger can attach to a tab at a time).

## Project layout

```
public/manifest.json         MV3 manifest: debugger/storage/activeTab, docs.google.com host permission,
                             module service worker, popup, content script, Alt+Shift+X stop command
legal/                       EULA, Privacy Policy, Website Disclaimer, legal review notes
src/background/index.ts      service worker: START/STOP/GET_STATUS, debugger attach/detach, typing loop, stats
src/background/cdpKeyboard.ts  Keystroke -> CDP Input.dispatchKeyEvent / Input.insertText actions (pure, tested)
src/content/index.ts         iframe fallback loop (START/STOP, stats/state broadcasts, kill switch listeners on page and hidden iframe)
src/content/killSwitch.ts    Alt+Shift+X kill-switch key matcher
src/content/inputSimulator.ts  Google Docs hidden-iframe synthetic key event target
src/popup/App.tsx            popup UI: terms gate (embedded legal docs), text, profiles, WPM, pause slider, typo-rate slider, correction speed, delivery mode, Start/Stop, progress/stats
src/popup/PracticeTest.tsx   practice typing view: passage, per-key timing capture, save status, profile summary
src/typing/calibration.ts    calibration profile build/normalize/apply, per-character ranges, practice reducer
src/typing/charTimings.ts    per-character min/max delay type and normalization
src/typing/delays.ts         timing model: intervalForWpm, keystrokeDelay, pauseBefore (incl. new-line thinking), gaussian, sampleWpm
src/typing/engine.ts         lazy keystrokes() generator + planTyping() + toKeystroke(), target-WPM compensation
src/typing/mistakes.ts       QWERTY neighbors for letters + top-row digits, chooseMistake()
src/profiles/index.ts        built-in profiles + normalizeSettings() validation/clamping
src/storage/api.ts           chrome.storage.local settings/draft/calibration persistence
src/types/index.ts           shared message/settings/stats types
tests/                       node:test unit tests (typing, CDP key actions, settings normalization, mistakes, kill switch)
```

## Notes

- `keystrokes(text, settings, { random, wpm })` is lazy and O(1) memory for any document length.
- Randomness is injected, so timing runs are reproducible from a seeded RNG in tests.
- Delivery-specific code stays behind `InputTarget` / the CDP action builder.
- Mistake generation and correction simulation (`src/typing/mistakes.ts`, `corrections.ts`) are emitted by the generator when `errorRate > 0`; `src/typing/strokeStats.ts` counts only final source characters and tracks mistakes/corrections for delivery.

## Disclaimer

TypePilot is an experimental project created strictly for UI automation testing, accessibility research, and human-computer interaction modeling.
This software is provided "as is" for educational and testing purposes only. The author does not endorse, encourage, or support using this tool to violate any platform's Terms of Service, academic integrity policies, or institutional rules. By using this software, you agree that you are solely responsible for how you use it and for ensuring your compliance with all applicable laws, policies, and guidelines.
