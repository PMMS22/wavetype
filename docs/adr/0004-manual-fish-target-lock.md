# Manual Tab Lock-On for Fish Targets

Wavetype keeps the `WordTarget` input abstraction from v1, but switches **Fish** targeting from automatic first-letter lock-on (dropped ADR-0002) to explicit manual lock/unlock via `Tab`. Players can lock onto a swimming **Fish** at any moment—even mid-word in the **Word Stream**, preserving stream cursor position—and toggle back cleanly with `Tab`.

## Considered Options

- **Automatic first-letter lock-on (dropped ADR-0002)**: removed the extra key, but prevented locking a **Fish** mid-word, risked accidental hijacking when the player's typing collided with a **Fish**, and forced the spawner to reject any **Fish** word sharing an initial letter with the active **Word Stream** word.
- **Separate dedicated target per key binding**: adds unnecessary key bindings compared to a single `Tab` toggle for the sole active **Fish**.

## Consequences

- `fishSpawner` no longer needs to avoid initial-letter collisions with the **Word Stream**.
- Pressing `Tab` must always call `event.preventDefault()` during active/idle play so browser focus never leaves `[data-typing-input]` (ADR-0003).
- Locking a **Fish** mid-word pauses the **Word Stream** word and cursor untouched until the **Fish** is caught, spooked, escapes, or unlocked via `Tab`.
- Typing a wrong character while locked on a **Fish** spooks it away immediately without triggering a **Mistake**, surging the **Wave**, or resetting the **Streak**.
