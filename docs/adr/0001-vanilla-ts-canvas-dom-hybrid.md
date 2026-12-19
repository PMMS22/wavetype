# Vanilla TypeScript with Canvas 2D and DOM Hybrid Rendering

We are building Wavetype with Vanilla TypeScript and Vite, using Canvas 2D for the animated ocean and a lightweight DOM overlay for typography and UI rather than React or full-Canvas rendering.

## Considered Options

- **React + TypeScript + Vite**: adds framework overhead and state-sync friction with a 60fps wave loop for a two-screen game.
- **Full-Canvas rendering**: complicates crisp typography, text reflow across lines, and native browser handling of Spanish dead-key accent composition.

## Consequences

- Zero runtime dependencies, minimal bundle size, and direct control over the animation loop.
- If v2 adds a richer fish encyclopedia UI, it will be built with modular Vanilla TS DOM views (or a lightweight view layer introduced only when warranted).
