export type RunState = 'idle' | 'running' | 'ended';
export type AccentMode = 'strict' | 'relaxed';

export type FishRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type FishSpeciesId =
  | 'sardina'
  | 'pez-payaso'
  | 'pez-globo'
  | 'pez-espada'
  | 'pez-angel'
  | 'manta-raya'
  | 'pez-linterna'
  | 'pez-luna'
  | 'pez-remo'
  | 'celacanto'
  | 'dragon-de-mar'
  | 'koi-celestial';

export type FishPhase = 'swimming' | 'fleeing';
export type FishDirection = 1 | -1;

export interface FishRenderState {
  readonly id: string;
  readonly speciesId: FishSpeciesId;
  readonly rarity: FishRarity;
  readonly xNorm: number; // viewport horizontal position (can start/end slightly outside [0, 1])
  readonly depthNorm: number; // 0..1 relative depth within upper water zone
  readonly direction: FishDirection;
  readonly isLocked: boolean;
  readonly phase: FishPhase;
}

export interface ClockAdapter {
  now(): number;
  requestFrame(cb: (nowMs: number) => void): number;
  cancelFrame(id: number): void;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RandomAdapter {
  next(): number; // returns [0, 1)
}

export interface AudioAdapter {
  playKeystroke(): void;
  playMistake(): void;
  playWordComplete(): void;
  playDefeat(): void;
  playFishCatch(rarity: FishRarity): void;
  playFishFlee(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  unlock?(): void;
  dispose?(): void;
}

export interface WaveRenderState {
  level: number; // normalized 0.0 - 1.0 (resting floor ~0.15, defeat at 1.0)
  danger: number; // normalized 0.0 - 1.0 storm danger factor
  runState: RunState;
  elapsedMs: number;
  readonly fish?: FishRenderState | null;
}

export type WaveVisualEvent =
  | { type: 'correctChar' }
  | { type: 'mistake' }
  | { type: 'wordCompleted' }
  | { type: 'runStarted' }
  | { type: 'runEnded' }
  | { type: 'newHighScore' }
  | { type: 'runReset' }
  | { type: 'fishSpawned'; speciesId: FishSpeciesId; rarity: FishRarity; word: string }
  | { type: 'fishLocked'; speciesId: FishSpeciesId; rarity: FishRarity }
  | { type: 'fishUnlocked'; speciesId: FishSpeciesId; rarity: FishRarity }
  | {
      type: 'fishCaught';
      speciesId: FishSpeciesId;
      rarity: FishRarity;
      word: string;
      scoreAwarded: number;
      isNewDiscovery: boolean;
    }
  | { type: 'fishSpooked'; speciesId: FishSpeciesId; rarity: FishRarity }
  | { type: 'fishEscaped'; speciesId: FishSpeciesId; rarity: FishRarity };

export interface WaveRendererAdapter {
  mount(canvas: HTMLCanvasElement): void;
  render(state: WaveRenderState): void;
  onEvent(event: WaveVisualEvent): void;
  resize?(): void;
  dispose(): void;
}

export interface AppAdapters {
  clock: ClockAdapter;
  storage: StorageAdapter;
  random: RandomAdapter;
  audio: AudioAdapter;
  waveRenderer: WaveRendererAdapter;
}

export interface MountedApp {
  unmount(): void;
}
