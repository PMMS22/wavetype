# Abstract Typing Input Around WordTarget for Future Fish Targets

Even though v1 only has a single **Word Stream**, we model keyboard input resolution around a generic `WordTarget` interface so a future v2 fish swimming across the screen can claim input focus at the start of a word without rewriting the typing engine.

## Considered Options

- **Direct coupling to `Word Stream`**: slightly simpler in v1, but would require re-architecting keystroke routing and cursor state when v2 introduces simultaneous fish targets.
- **Manual target switching (e.g., `Tab`)**: adds an extra control key that interrupts typing rhythm compared to automatic first-letter lock-on.

## Consequences

- In v1, the target resolver simply delegates to the current word of the **Word Stream**.
- When v2 spawns fish targets, the spawner must avoid choosing a word whose initial letter collides with the active **Word Stream** word (under the active **Accent Mode**).
