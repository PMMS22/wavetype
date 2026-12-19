# Wavetype

A browser-based Spanish typing arcade game where the player keeps a continuously rising body of water at bay by typing accurately and quickly.

## Language

### Core Gameplay

**Run**:
A single play session under a fixed **Accent Mode** that lasts from typing start until the **Wave** submerges the player.
_Avoid_: Game, Session, Match

**Wave**:
The rising body of water that climbs continuously over time, surges upward on a **Mistake**, and recedes on correct typing; when it reaches the top, the **Run** ends.
_Avoid_: Tide, Water, Flood

**Word Stream**:
The continuous multi-line sequence of Spanish words drawn from the **Word Bank** that the player types during a **Run**.
_Avoid_: Passage, Prompt, Text Box

**Word Target**:
An active word on screen that can receive keyboard input during a **Run**, either the current word in the **Word Stream** or a locked **Fish**.
Positional cursor fields inside the **Word Stream** (such as `activeLineIndex`, `activeWordIndex`, and `data-word-active`) denote stream position rather than the **Word Target** concept.
_Avoid_: Active Word, Prompt, Input Focus

**Word Bank**:
The curated Spanish vocabulary organized into difficulty bands by word length and orthographic complexity, supplying words to the **Word Stream** as a **Run** progresses.
_Avoid_: Dictionary, Word List, Corpus

**Mistake**:
An incorrect character input against the **Word Stream** that blocks cursor progress, surges the **Wave** upward, and resets the **Streak** to zero. A wrong character typed against a locked **Fish** spooks the **Fish** away without triggering a **Mistake**.
_Avoid_: Error, Typo, Miss

**Streak**:
The count of consecutive words completed with zero **Mistakes** during a **Run**; it scales the **Score** earned per word and resets on any **Mistake**.
_Avoid_: Combo, Chain

### Metrics & Modes

**Accent Mode**:
A **Run**-level rule determining whether Spanish vowel diacritics (`á é í ó ú ü`) are required (`Strict`) or optional (`Relaxed`), while `ñ` is always required; each mode tracks its own **High Score**.
_Avoid_: Difficulty Mode, Strictness, Tildes Setting

**Score**:
The primary numeric point total earned during a **Run**, scaled by **Streak**.
_Avoid_: Points, Rank

**High Score**:
The highest **Score** persisted locally across **Runs** for a given **Accent Mode**.
_Avoid_: Record, Best, PB

**WPM**:
Net typing speed in words per minute for a **Run**, measured as five-character word units per elapsed minute of correct input.
_Avoid_: Speed, CPS

**Accuracy**:
The percentage of correct game keystrokes out of total game keystrokes in a **Run**, excluding dead-key composition intermediates and modifier keys.
_Avoid_: Precision

### Fishing & Collection

**Fish**:
An optional bonus **Word Target** that swims beneath the **Wave** surface during a **Run** and can be locked manually with `Tab` to attempt a **Catch**.
_Avoid_: Bonus Word, Target Fish, Creature

**Fish Species**:
One of the named marine creatures with a distinct visual silhouette, description, and assigned **Fish Rarity** that a **Fish** belongs to.
_Avoid_: Fish Type, Variant, Breed

**Fish Rarity**:
The tier of a **Fish Species** (`Common`, `Rare`, `Epic`, or `Legendary`) governing its spawn probability, word difficulty, **Score** bonus, and **Wave** dip; only `Common` spawns under `Relaxed` **Accent Mode**.
_Avoid_: Fish Category, Tier, Class

**Catch**:
Completing a locked **Fish**'s word on its final character without error, awarding bonus **Score**, dipping the **Wave**, incrementing the **Streak**, and recording the **Fish Species** in the **Fish Collection**.
_Avoid_: Capture, Fishing Hit

**Fish Collection**:
The persistent log of discovered **Fish Species** and total **Catches** per species shared locally across **Runs** and **Accent Modes**.
_Avoid_: Bestiary, Encyclopedia, Album
