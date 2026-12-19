import type { WaveRendererAdapter, WaveRenderState, WaveVisualEvent } from '../types';

/**
 * Basic DPR-aware Canvas 2D ocean wave renderer.
 * Ticket #5 upgrades this to the full multi-layer storm ocean.
 */
export function createCanvasWaveRenderer(): WaveRendererAdapter {
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let width = 0;
  let height = 0;
  let phase = 0;
  let lastState: WaveRenderState = {
    level: 0.15,
    danger: 0,
    runState: 'idle',
    elapsedMs: 0,
  };

  const resize = (): void => {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  const draw = (state: WaveRenderState): void => {
    if (!ctx || width === 0 || height === 0) return;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#0f2744');
    skyGrad.addColorStop(1, '#1e4d6b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    const surfaceY = height * (1 - Math.max(0, Math.min(1, state.level)));
    const amplitude = 8 + state.danger * 10;

    ctx.beginPath();
    ctx.moveTo(0, height);
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * width;
      const y = surfaceY + Math.sin(x * 0.012 + phase) * amplitude;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();

    const waterGrad = ctx.createLinearGradient(0, surfaceY, 0, height);
    waterGrad.addColorStop(0, '#1fa2b8');
    waterGrad.addColorStop(1, '#083a56');
    ctx.fillStyle = waterGrad;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * width;
      const y = surfaceY + Math.sin(x * 0.012 + phase) * amplitude;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(224, 248, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  return {
    mount(targetCanvas: HTMLCanvasElement): void {
      canvas = targetCanvas;
      ctx = canvas.getContext('2d');
      resize();
      draw(lastState);
    },
    render(state: WaveRenderState): void {
      lastState = state;
      phase += state.runState === 'running' ? 0.045 + state.danger * 0.03 : 0.02;
      draw(state);
    },
    onEvent(_event: WaveVisualEvent): void {
      // Visual surge/ripple effects added in Ticket #5.
    },
    resize,
    dispose(): void {
      canvas = null;
      ctx = null;
    },
  };
}
