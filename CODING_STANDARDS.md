# Coding Standards

Judgement-call standards for `/code-review`. Mechanical checks (linting, strict TypeScript, unit and e2e tests) live in `npm run check` and `npm run test:e2e`.

## Architecture & Boundaries

- Keep `src/domain/` pure: game logic, orthography, scoring, wave physics, and word selection must not query/create DOM nodes or depend on `window`/`document`.
- Isolate browser APIs (`clock`, `storage`, `random`, `audio`, `canvas`) behind adapters in `src/adapters/`.
- Keep DOM creation and updates in `src/ui/`, and wire domain, adapters, and views together in `src/mountApp.ts`.
- Keep runtime dependencies at zero (ADR-0001).
- Attach one-shot CSS `@keyframes` animations to a persistent DOM container rather than child nodes recreated via `replaceChildren`/`innerHTML`, clear the trigger class on `animationend` (filtered by `event.target` and `event.animationName`), and cover browser-visible layout or animation transitions in `e2e/`.

## Input & Orthography

- Route typing input resolution through `WordTarget` (ADR-0004) rather than coupling the engine directly to the **Word Stream**.
- Preserve the hidden focused `[data-typing-input]` composition pipeline (ADR-0003): do not simplify back to `window` `keydown`-only input, and never call `preventDefault()` on `Space` for `typingInput` during idle or active play.

## Domain Language & Copy

- Use the canonical terms from `GLOSSARY.md` in code identifiers, tests, issues, and reviews; avoid synonyms the glossary flags.
- Write all player-facing UI copy in natural Spanish.

## Testing Seams

- Test game behavior through `mountTestApp`/`mountApp` (with boundary fake adapters) or real-browser Playwright specs in `e2e/` rather than mocking internal domain modules.
