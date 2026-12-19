# Capture Typing Through a Hidden Focused Input for Cross-Browser Dead Keys

Wavetype routes desktop typing through a visually hidden, focused `<input type="text" data-typing-input>` and reads committed characters from `compositionend` and `input`, rather than listening only to `window` `keydown` events. Firefox on Linux/Wayland does not activate dead-key composition outside a focused editable control, and when it does activate inside an `<input>`, it delivers composed Spanish characters (`á é í ó ú ü`) via `input` (`insertText`) after `compositionend("")` and `keydown("Process", keyCode: 229)` rather than in `keydown.key` or `compositionend.data`.

## Considered Options

- **`window` `keydown` only**: simplest setup, but breaks dead-key accents completely on Firefox Linux/Wayland because composition never starts on `body`.
- **Hidden `<input>` reading only `keydown` or `compositionend.data`**: fixes composition activation, but still drops accented characters in Firefox Linux/Wayland where both `keydown` and `compositionend.data` omit the composed character.

## Consequences

- `gameView` must keep `[data-typing-input]` focused on mount and restore focus after HUD button clicks, stage clicks, restarts, and window focus, while skipping focus when the mobile notice is active or a **Run** has ended.
- Never call `event.preventDefault()` on `Space` during `keydown` when `event.target === typingInput` in active/idle play, or the browser will suppress the `input` event that submits spaces.
- Flush and clear `typingInput.value` on `compositionend` and non-composing `input` events, filter out standalone dead-key diacritics and control chars, ignore `insertFromPaste`/`insertFromDrop`, and avoid falling back to `input.data` for `insertCompositionText` so Chromium/macOS trailing events never double-count.
- The `window` `keydown` fallback path remains for unfocused state and synthetic keyboard tests dispatching directly on `window`.
