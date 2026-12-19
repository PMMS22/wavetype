export type RunState = 'idle' | 'running' | 'ended';
export type AccentMode = 'strict' | 'relaxed';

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
}

export type WaveVisualEvent =
  | { type: 'correctChar' }
  | { type: 'mistake' }
  | { type: 'wordCompleted' }
  | { type: 'runStarted' }
  | { type: 'runEnded' }
  | { type: 'newHighScore' }
  | { type: 'runReset' };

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
