import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCanvasWaveRenderer } from '../src/adapters/canvasWaveRenderer';
import { mountTestApp, type TestAppHandle } from './helpers/mountTestApp';

let handle: TestAppHandle | null = null;

interface RecordedGradient {
  stops: Array<{ offset: number; color: string }>;
}

interface CanvasRecording {
  transforms: number[][];
  gradientStops: string[];
  fillCount: number;
  strokeCount: number;
  arcCount: number;
  lastLineToPoints: Array<{ x: number; y: number }>;
  allGradients: RecordedGradient[];
  resetFrame(): void;
}

function createRecordingCanvasContext(): {
  ctx: CanvasRenderingContext2D;
  rec: CanvasRecording;
} {
  const rec: CanvasRecording = {
    transforms: [],
    gradientStops: [],
    fillCount: 0,
    strokeCount: 0,
    arcCount: 0,
    lastLineToPoints: [],
    allGradients: [],
    resetFrame() {
      rec.transforms = [];
      rec.gradientStops = [];
      rec.fillCount = 0;
      rec.strokeCount = 0;
      rec.arcCount = 0;
      rec.lastLineToPoints = [];
      rec.allGradients = [];
    },
  };

  const makeGradient = (): CanvasGradient => {
    const grad: RecordedGradient = { stops: [] };
    rec.allGradients.push(grad);
    return {
      addColorStop(offset: number, color: string) {
        grad.stops.push({ offset, color });
        rec.gradientStops.push(color);
      },
    } as CanvasGradient;
  };

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn((...args: number[]) => {
      rec.transforms.push(args);
    }),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(() => {
      rec.lastLineToPoints = [];
    }),
    closePath: vi.fn(),
    moveTo: vi.fn((x: number, y: number) => {
      rec.lastLineToPoints.push({ x, y });
    }),
    lineTo: vi.fn((x: number, y: number) => {
      rec.lastLineToPoints.push({ x, y });
    }),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(() => {
      rec.arcCount++;
    }),
    ellipse: vi.fn(() => {
      rec.arcCount++;
    }),
    fill: vi.fn(() => {
      rec.fillCount++;
    }),
    stroke: vi.fn(() => {
      rec.strokeCount++;
    }),
    createLinearGradient: vi.fn(makeGradient),
    createRadialGradient: vi.fn(makeGradient),
  } as unknown as CanvasRenderingContext2D;

  return { ctx, rec };
}

afterEach(() => {
  handle?.cleanup();
  handle = null;
  vi.restoreAllMocks();
});

describe('Wave visuals and mobile notice', () => {
  it('forwards wave level, monotonic danger progression, and semantic visual events through the waveRenderer seam', () => {
    handle = mountTestApp({ seed: 7 });
    const app = handle;

    expect(app.waveRenderer.latestState?.level).toBeCloseTo(0.15, 2);
    expect(app.waveRenderer.latestState?.danger).toBe(0);

    const firstWord = app.getActiveWordText();
    const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';

    // Start Run
    app.pressKey(firstWord[0]);
    expect(app.waveRenderer.events).toContainEqual({ type: 'runStarted' });
    expect(app.waveRenderer.events).toContainEqual({ type: 'correctChar' });

    // Let Wave climb -> danger rises smoothly above 0
    app.clock.advance(4000);
    const dangerAfterClimb = app.waveRenderer.latestState?.danger ?? 0;
    expect(dangerAfterClimb).toBeGreaterThan(0);
    expect(dangerAfterClimb).toBeLessThan(1);

    // Mistake surges Wave upward and emits mistake visual event
    app.pressKey(wrongChar);
    const dangerAfterMistake = app.waveRenderer.latestState?.danger ?? 0;
    expect(dangerAfterMistake).toBeGreaterThan(dangerAfterClimb);
    expect(app.waveRenderer.events).toContainEqual({ type: 'mistake' });

    // Finish word with Space -> calming ripple event and lower danger
    app.typeText(firstWord.slice(1));
    const dangerBeforeSpace = app.waveRenderer.latestState?.danger ?? 0;
    app.pressKey(' ');
    const dangerAfterWord = app.waveRenderer.latestState?.danger ?? 0;
    expect(dangerAfterWord).toBeLessThan(dangerBeforeSpace);
    expect(app.waveRenderer.events).toContainEqual({ type: 'wordCompleted' });

    // Advance to defeat -> danger reaches 1
    app.clock.advance(60000);
    expect(app.waveRenderer.latestState?.runState).toBe('ended');
    expect(app.waveRenderer.latestState?.danger).toBe(1);
    expect(app.waveRenderer.events).toContainEqual({ type: 'runEnded' });

    // Restart resets danger back to calm resting 0
    app.pressKey('Escape');
    expect(app.waveRenderer.latestState?.danger).toBe(0);
    expect(app.waveRenderer.events).toContainEqual({ type: 'runReset' });
  });

  it('renders DPR-aware multi-layer waves, foam, bubbles, storm palette shift, and splash/ripple reactions through mountApp', () => {
    const { ctx, rec } = createRecordingCanvasContext();
    const origDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3 });

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx);

    try {
      const renderer = createCanvasWaveRenderer();
      handle = mountTestApp({ seed: 11, adapters: { waveRenderer: renderer } });
      const app = handle;

      const canvas = app.container.querySelector<HTMLCanvasElement>('[data-wave-canvas]');
      expect(canvas).not.toBeNull();

      // DPR is capped at 2x for crisp 60fps performance
      expect(canvas?.width).toBe((canvas?.clientWidth || window.innerWidth) * 2);
      expect(canvas?.height).toBe((canvas?.clientHeight || window.innerHeight) * 2);
      expect(rec.transforms[rec.transforms.length - 1]).toEqual([2, 0, 0, 2, 0, 0]);

      // Calm frame has multiple translucent wave layers, crest foam strokes, and bubbles/particles
      rec.resetFrame();
      app.clock.advance(100, 16);
      const calmGradients = [...rec.gradientStops];
      expect(rec.fillCount).toBeGreaterThanOrEqual(4); // multi-layer waves + bubbles/reflections
      expect(rec.strokeCount).toBeGreaterThanOrEqual(2); // layered crest foam
      expect(rec.arcCount).toBeGreaterThan(0); // bubbles / foam beads

      // Start Run, measure baseline frame arcs, then make a Mistake to trigger splash droplets & surge
      const firstWord = app.getActiveWordText();
      const wrongChar = firstWord[1] === 'z' ? 'x' : 'z';
      app.pressKey(firstWord[0]);
      rec.resetFrame();
      app.clock.advance(16, 16);
      const arcsBeforeMistake = rec.arcCount;
      rec.resetFrame();
      app.pressKey(wrongChar);
      const arcsAfterMistake = rec.arcCount;
      expect(arcsAfterMistake).toBeGreaterThan(arcsBeforeMistake);

      // Advance clock so Wave climbs into storm danger zone; palette stops shift cleanly
      app.clock.advance(22000, 50);
      rec.resetFrame();
      app.clock.advance(50, 50);
      const stormGradients = [...rec.gradientStops];
      expect(stormGradients.length).toBeGreaterThan(0);
      expect(stormGradients[0]).not.toBe(calmGradients[0]);

      // Complete a word triggers a calming ripple frame cleanly without errors
      app.typeText(firstWord.slice(1));
      rec.resetFrame();
      app.pressKey(' ');
      expect(rec.fillCount).toBeGreaterThanOrEqual(4);

      // Resize updates DPR-aware backing store cleanly
      Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 1.5 });
      window.dispatchEvent(new Event('resize'));
      expect(canvas?.width).toBe(
        Math.round((canvas?.clientWidth || window.innerWidth) * 1.5),
      );
    } finally {
      if (origDpr) {
        Object.defineProperty(window, 'devicePixelRatio', origDpr);
      }
    }
  });

  it('syncs --storm-danger CSS custom property and storm state on the root app element across a Run', () => {
    handle = mountTestApp({ seed: 19 });
    const app = handle;

    const root = app.container.querySelector<HTMLElement>('.wavetype-app');
    expect(root).not.toBeNull();
    expect(Number(root?.style.getPropertyValue('--storm-danger'))).toBeCloseTo(0, 2);
    expect(root?.dataset.stormLevel).toBe('calm');

    const firstWord = app.getActiveWordText();
    app.pressKey(firstWord[0]);
    app.clock.advance(16000, 100);

    const midDanger = Number(root?.style.getPropertyValue('--storm-danger'));
    expect(midDanger).toBeGreaterThan(0.2);
    expect(midDanger).toBeLessThan(1);
    expect(root?.dataset.stormLevel).not.toBe('calm');

    app.clock.advance(45000, 100);
    expect(Number(root?.style.getPropertyValue('--storm-danger'))).toBeCloseTo(1, 2);
    expect(root?.dataset.stormLevel).toBe('storm');

    // Restart snaps storm theme back to calm
    app.pressKey('Escape');
    expect(Number(root?.style.getPropertyValue('--storm-danger'))).toBeCloseTo(0, 2);
    expect(root?.dataset.stormLevel).toBe('calm');
  });

  it('renders a polite Spanish desktop-first notice that responds to narrow/touch viewports', () => {
    let matches = false;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();

    const mockMatchMedia = vi.fn().mockImplementation((query: string) => ({
      media: query,
      get matches() {
        return matches;
      },
      onchange: null,
      addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        listeners.add(cb);
      },
      removeEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        listeners.delete(cb);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: mockMatchMedia,
    });

    try {
      handle = mountTestApp({ seed: 23 });
      const notice = handle.container.querySelector<HTMLElement>('[data-mobile-notice]');

      expect(notice).not.toBeNull();
      expect(notice?.getAttribute('role')).toBe('status');
      expect(notice?.textContent?.toLowerCase()).toContain('teclado físico');
      expect(notice?.dataset.visible).toBe('false');
      expect(notice?.getAttribute('aria-hidden')).toBe('true');

      // Switch to narrow/coarse-pointer touch viewport
      matches = true;
      for (const cb of listeners) {
        cb({ matches: true } as MediaQueryListEvent);
      }

      expect(notice?.dataset.visible).toBe('true');
      expect(notice?.getAttribute('aria-hidden')).toBe('false');

      // Keyboard input is suppressed while the mobile notice is visible
      const firstWord = handle.getActiveWordText();
      handle.pressKey(firstWord[0]);
      handle.pressKey('z');
      handle.pressKey('Escape');
      expect(handle.waveRenderer.latestState?.runState).toBe('idle');
      expect(handle.audio.calls.keystrokes).toBe(0);
      expect(handle.audio.calls.mistakes).toBe(0);

      // Returning to desktop viewport restores keyboard input
      matches = false;
      for (const cb of listeners) {
        cb({ matches: false } as MediaQueryListEvent);
      }
      expect(notice?.dataset.visible).toBe('false');
      handle.pressKey(firstWord[0]);
      expect(handle.waveRenderer.latestState?.runState).toBe('running');
      expect(handle.audio.calls.keystrokes).toBe(1);

      // Unmount cleans up media query listener cleanly
      handle.cleanup();
      handle = null;
      expect(listeners.size).toBe(0);
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it('redraws immediately without advancing simulation time when render() is called with unchanged elapsedMs, and handles newHighScore event', () => {
    const { ctx, rec } = createRecordingCanvasContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx);

    const renderer = createCanvasWaveRenderer();
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: 800 });
    Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: 600 });
    renderer.mount(canvas);

    // First render establishes baseline frame at elapsedMs = 100
    renderer.render({ level: 0.3, danger: 0.2, runState: 'running', elapsedMs: 100 });
    rec.resetFrame();
    renderer.render({ level: 0.3, danger: 0.2, runState: 'running', elapsedMs: 100 });
    const strokesOnFirstRepeat = rec.strokeCount;
    const firstGradientStops = [...rec.gradientStops];
    expect(strokesOnFirstRepeat).toBeGreaterThanOrEqual(2);

    // Calling render() again with the exact same elapsedMs must redraw without advancing sim phase
    rec.resetFrame();
    renderer.render({ level: 0.3, danger: 0.2, runState: 'running', elapsedMs: 100 });
    expect(rec.strokeCount).toBe(strokesOnFirstRepeat);
    expect(rec.gradientStops).toEqual(firstGradientStops);

    // newHighScore event is accepted and triggers an immediate celebratory redraw without error
    expect(() => renderer.onEvent({ type: 'newHighScore' })).not.toThrow();
    rec.resetFrame();
    renderer.render({ level: 0.3, danger: 0.2, runState: 'ended', elapsedMs: 100 });
    expect(rec.fillCount).toBeGreaterThanOrEqual(4);

    renderer.dispose();
  });
});
