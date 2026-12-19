import { clamp } from '../domain/math';
import type {
  FishRarity,
  FishRenderState,
  WaveRendererAdapter,
  WaveRenderState,
  WaveVisualEvent,
} from '../types';
import { drawFishSpecies } from './canvasFishArt';

const FISH_RARITY_GLOW_COLORS: Readonly<Record<FishRarity, RgbColor>> = {
  common: { r: 165, g: 243, b: 252 },
  rare: { r: 96, g: 165, b: 250 },
  epic: { r: 192, g: 132, b: 252 },
  legendary: { r: 253, g: 224, b: 71 },
};

export function computeFishAnchor(
  fish: Pick<FishRenderState, 'xNorm' | 'depthNorm'>,
  width: number,
  height: number,
  level: number,
): { x: number; y: number } {
  const surfaceY = height * (1 - clamp(level, 0, 1));
  const minSubmergedOffset = 48;
  const maxTravel = Math.max(0, Math.min(height - surfaceY - 110, 210));
  const rawY = surfaceY + minSubmergedOffset + fish.depthNorm * maxTravel;
  const y = clamp(rawY, Math.min(130, height * 0.5), Math.max(130, height - 52));
  return { x: fish.xNorm * width, y };
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface Bubble {
  xNorm: number; // 0..1 viewport width
  yNorm: number; // 0..1 submerged depth below surface
  radius: number;
  speed: number; // normalized depth per second
  wobblePhase: number;
  wobbleFreq: number;
  wobbleAmp: number;
  alpha: number;
}

interface SplashDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  tint: 'foam' | 'surge' | FishRarity;
}

interface CloudBand {
  xNorm: number;
  yNorm: number;
  widthNorm: number;
  heightNorm: number;
  speed: number;
  alpha: number;
}

interface WaveLayerSpec {
  offsetY: number;
  baseAmp: number;
  dangerAmp: number;
  freq1: number;
  freq2: number;
  speed1: number;
  speed2: number;
  phaseOffset: number;
  opacity: number;
  hasFoam: boolean;
  isPrimary: boolean;
  crestMix: number; // 0 = near deep, 1 = sunlit aqua crest
}

const SUNLIT_SKY_TOP: RgbColor = { r: 24, g: 98, b: 158 };
const MID_SKY_TOP: RgbColor = { r: 18, g: 52, b: 84 };
const STORM_SKY_TOP: RgbColor = { r: 7, g: 18, b: 34 };

const SUNLIT_SKY_MID: RgbColor = { r: 54, g: 154, b: 196 };
const MID_SKY_MID: RgbColor = { r: 34, g: 88, b: 116 };
const STORM_SKY_MID: RgbColor = { r: 15, g: 38, b: 62 };

const SUNLIT_SKY_HORIZON: RgbColor = { r: 168, g: 224, b: 238 };
const MID_SKY_HORIZON: RgbColor = { r: 74, g: 128, b: 146 };
const STORM_SKY_HORIZON: RgbColor = { r: 30, g: 60, b: 84 };

const SUNLIT_WATER_TOP: RgbColor = { r: 44, g: 196, b: 212 };
const STORM_WATER_TOP: RgbColor = { r: 28, g: 92, b: 124 };

const SUNLIT_WATER_MID: RgbColor = { r: 16, g: 122, b: 158 };
const STORM_WATER_MID: RgbColor = { r: 12, g: 52, b: 82 };

const SUNLIT_WATER_DEEP: RgbColor = { r: 6, g: 52, b: 84 };
const STORM_WATER_DEEP: RgbColor = { r: 4, g: 18, b: 36 };

const SUNLIT_FOAM: RgbColor = { r: 235, g: 252, b: 255 };
const STORM_FOAM: RgbColor = { r: 196, g: 222, b: 240 };
const SURGE_FOAM: RgbColor = { r: 255, g: 198, b: 196 };

const WAVE_LAYERS: WaveLayerSpec[] = [
  {
    offsetY: -26,
    baseAmp: 7,
    dangerAmp: 12,
    freq1: 0.0055,
    freq2: 0.011,
    speed1: 0.55,
    speed2: -0.35,
    phaseOffset: 0.4,
    opacity: 0.42,
    hasFoam: false,
    isPrimary: false,
    crestMix: 0.9,
  },
  {
    offsetY: -15,
    baseAmp: 8,
    dangerAmp: 14,
    freq1: 0.0075,
    freq2: 0.0155,
    speed1: -0.78,
    speed2: 0.48,
    phaseOffset: 2.1,
    opacity: 0.58,
    hasFoam: false,
    isPrimary: false,
    crestMix: 0.65,
  },
  {
    offsetY: -6,
    baseAmp: 9,
    dangerAmp: 16,
    freq1: 0.0098,
    freq2: 0.0195,
    speed1: 1.05,
    speed2: -0.62,
    phaseOffset: 3.9,
    opacity: 0.74,
    hasFoam: true,
    isPrimary: false,
    crestMix: 0.35,
  },
  {
    offsetY: 0,
    baseAmp: 10,
    dangerAmp: 19,
    freq1: 0.0115,
    freq2: 0.0235,
    speed1: 1.32,
    speed2: -0.84,
    phaseOffset: 0,
    opacity: 0.93,
    hasFoam: true,
    isPrimary: true,
    crestMix: 0,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(a: RgbColor, b: RgbColor, t: number): RgbColor {
  return {
    r: Math.round(lerp(a.r, b.r, t)),
    g: Math.round(lerp(a.g, b.g, t)),
    b: Math.round(lerp(a.b, b.b, t)),
  };
}

function lerpColor3(a: RgbColor, mid: RgbColor, b: RgbColor, t: number): RgbColor {
  if (t <= 0.5) {
    return lerpColor(a, mid, t * 2);
  }
  return lerpColor(mid, b, (t - 0.5) * 2);
}

function rgba(color: RgbColor, alpha: number): string {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha.toFixed(3)})`;
}

function seededValue(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function createBubblePool(count: number): Bubble[] {
  const pool: Bubble[] = [];
  for (let i = 0; i < count; i++) {
    pool.push({
      xNorm: seededValue(i * 3 + 1),
      yNorm: seededValue(i * 3 + 2),
      radius: 1.8 + seededValue(i * 5 + 3) * 4.4,
      speed: 0.045 + seededValue(i * 7 + 4) * 0.085,
      wobblePhase: seededValue(i * 11 + 5) * Math.PI * 2,
      wobbleFreq: 1.4 + seededValue(i * 13 + 6) * 1.8,
      wobbleAmp: 4 + seededValue(i * 17 + 7) * 10,
      alpha: 0.14 + seededValue(i * 19 + 8) * 0.28,
    });
  }
  return pool;
}

function createCloudPool(): CloudBand[] {
  return [
    { xNorm: 0.12, yNorm: 0.14, widthNorm: 0.42, heightNorm: 0.09, speed: 0.008, alpha: 0.24 },
    { xNorm: 0.62, yNorm: 0.2, widthNorm: 0.48, heightNorm: 0.11, speed: 0.011, alpha: 0.28 },
    { xNorm: 0.34, yNorm: 0.08, widthNorm: 0.56, heightNorm: 0.08, speed: 0.006, alpha: 0.2 },
    { xNorm: 0.85, yNorm: 0.28, widthNorm: 0.38, heightNorm: 0.09, speed: 0.013, alpha: 0.22 },
  ];
}

/**
 * DPR-aware multi-layered Canvas 2D stylized ocean wave renderer.
 * Interpolates smoothly from sunlit coastal calm to deep storm tones
 * and reacts to typing events with splashes, surges, and calming ripples.
 */
export function createCanvasWaveRenderer(): WaveRendererAdapter {
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let width = 0;
  let height = 0;

  let phase = 0;
  let lastElapsedMs = 0;
  let hasRendered = false;
  let displayLevel = 0.15;
  let displayDanger = 0;

  let surgeImpulse = 0;
  let rippleImpulse = 0;
  let rippleProgress = 1;
  let charPulse = 0;
  let highScoreShimmer = 0;
  let splashSeedCounter = 1;

  const bubbles = createBubblePool(32);
  const clouds = createCloudPool();
  const splashDroplets: SplashDroplet[] = [];

  let lastState: WaveRenderState = {
    level: 0.15,
    danger: 0,
    runState: 'idle',
    elapsedMs: 0,
  };

  const sampleSurfaceY = (
    layer: WaveLayerSpec,
    x: number,
    baseSurfaceY: number,
    danger: number,
  ): number => {
    const amp = lerp(layer.baseAmp, layer.dangerAmp, danger);
    const surgeBoost = layer.isPrimary ? surgeImpulse * 16 : surgeImpulse * 8;
    const w1 = Math.sin(x * layer.freq1 + phase * layer.speed1 + layer.phaseOffset);
    const w2 = Math.sin(x * layer.freq2 + phase * layer.speed2 - layer.phaseOffset * 0.7);

    let y = baseSurfaceY + layer.offsetY + (w1 * 0.7 + w2 * 0.3) * (amp + surgeBoost * 0.45);

    if (layer.isPrimary) {
      // Turbulent chop during Mistake surge
      if (surgeImpulse > 0.01) {
        const chop =
          Math.sin(x * 0.055 + phase * 4.5) * Math.cos(x * 0.021 - phase * 2.2) * surgeImpulse * 14;
        y += chop - surgeImpulse * 11;
      }

      // Outward-traveling calming ripple on word completion
      if (rippleImpulse > 0.01 && width > 0) {
        const centerDist = Math.abs(x - width * 0.5) / (width * 0.5);
        const waveFront = rippleProgress;
        const distFromFront = centerDist - waveFront;
        const envelope = Math.exp(-(distFromFront * distFromFront) * 18);
        y += Math.sin(distFromFront * 24) * envelope * rippleImpulse * 11;
      }
    }

    return y;
  };

  const spawnMistakeSplash = (): void => {
    if (width <= 0 || height <= 0) return;
    const surfaceY = height * (1 - clamp(displayLevel, 0, 1));
    const count = 14;
    for (let i = 0; i < count; i++) {
      splashSeedCounter++;
      const r1 = seededValue(splashSeedCounter * 7 + i * 3);
      const r2 = seededValue(splashSeedCounter * 11 + i * 5);
      const r3 = seededValue(splashSeedCounter * 13 + i * 7);
      const spreadX = (r1 - 0.5) * Math.min(width * 0.65, 520);
      const startX = clamp(width * 0.5 + spreadX, 16, width - 16);
      const startY = sampleSurfaceY(WAVE_LAYERS[3], startX, surfaceY, displayDanger);
      splashDroplets.push({
        x: startX,
        y: startY,
        vx: (r2 - 0.5) * 210,
        vy: -(110 + r3 * 190),
        radius: 2 + r1 * 4.2,
        life: 0,
        maxLife: 0.45 + r2 * 0.45,
        tint: i % 3 === 0 ? 'surge' : 'foam',
      });
    }

    // Keep droplet pool bounded during rapid repeated mistakes
    if (splashDroplets.length > 48) {
      splashDroplets.splice(0, splashDroplets.length - 48);
    }
  };

  const advanceSimulation = (state: WaveRenderState): void => {
    let dtSec: number;
    if (state.runState === 'running' && state.elapsedMs > lastElapsedMs) {
      dtSec = clamp((state.elapsedMs - lastElapsedMs) / 1000, 0.001, 0.05);
    } else {
      dtSec = 1 / 60;
    }
    lastElapsedMs = state.elapsedMs;

    const targetLevel = clamp(state.level, 0, 1);
    const targetDanger = clamp(state.danger, 0, 1);

    const smoothFactor = 1 - Math.exp(-dtSec * 8);
    displayLevel = lerp(displayLevel, targetLevel, smoothFactor);
    displayDanger = lerp(displayDanger, targetDanger, smoothFactor);

    const phaseRate = state.runState === 'ended' ? 0.65 : 1.05 + displayDanger * 1.45;
    phase += dtSec * phaseRate + surgeImpulse * dtSec * 2.2;

    surgeImpulse *= Math.exp(-dtSec * 4.4);
    if (surgeImpulse < 0.002) surgeImpulse = 0;

    rippleImpulse *= Math.exp(-dtSec * 2.2);
    if (rippleImpulse < 0.002) rippleImpulse = 0;
    rippleProgress = clamp(rippleProgress + dtSec * 1.15, 0, 1.4);

    charPulse *= Math.exp(-dtSec * 9);
    if (charPulse < 0.002) charPulse = 0;

    highScoreShimmer *= Math.exp(-dtSec * 1.6);
    if (highScoreShimmer < 0.002) highScoreShimmer = 0;

    for (const bubble of bubbles) {
      const speedMult = 1 + displayDanger * 0.8 + surgeImpulse * 0.9;
      bubble.yNorm -= bubble.speed * speedMult * dtSec;
      if (bubble.yNorm < 0) {
        bubble.yNorm = 1 + seededValue(bubble.wobblePhase * 100) * 0.1;
      }
    }

    for (const cloud of clouds) {
      const windMult = 0.6 + displayDanger * 2.4;
      cloud.xNorm += cloud.speed * windMult * dtSec;
      if (cloud.xNorm - cloud.widthNorm * 0.6 > 1.15) {
        cloud.xNorm = -cloud.widthNorm * 0.6;
      }
    }

    for (let i = splashDroplets.length - 1; i >= 0; i--) {
      const drop = splashDroplets[i];
      drop.life += dtSec;
      if (drop.life >= drop.maxLife) {
        splashDroplets.splice(i, 1);
        continue;
      }
      drop.vy += 460 * dtSec;
      drop.x += drop.vx * dtSec;
      drop.y += drop.vy * dtSec;
    }
  };

  const drawSky = (danger: number): void => {
    if (!ctx) return;

    const skyTop = lerpColor3(SUNLIT_SKY_TOP, MID_SKY_TOP, STORM_SKY_TOP, danger);
    const skyMid = lerpColor3(SUNLIT_SKY_MID, MID_SKY_MID, STORM_SKY_MID, danger);
    const skyHorizon = lerpColor3(SUNLIT_SKY_HORIZON, MID_SKY_HORIZON, STORM_SKY_HORIZON, danger);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, rgba(skyTop, 1));
    skyGrad.addColorStop(0.55, rgba(skyMid, 1));
    skyGrad.addColorStop(1, rgba(skyHorizon, 1));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Sunlit halo in calm weather, softening into cool storm glow as danger rises
    const sunX = width * 0.72;
    const sunY = height * lerp(0.26, 0.18, danger);
    const sunRadius = Math.max(width, height) * lerp(0.28, 0.2, danger);
    const sunCore = lerpColor({ r: 255, g: 245, b: 204 }, { r: 164, g: 196, b: 222 }, danger);
    const sunAlpha = lerp(0.55, 0.12, danger);

    const sunGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, sunRadius);
    sunGrad.addColorStop(0, rgba(sunCore, sunAlpha));
    sunGrad.addColorStop(0.32, rgba(sunCore, sunAlpha * 0.35));
    sunGrad.addColorStop(1, rgba(sunCore, 0));
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);

    // Soft drifting cloud / storm mist bands
    const cloudColor = lerpColor({ r: 238, g: 250, b: 255 }, { r: 22, g: 40, b: 60 }, danger);
    for (const band of clouds) {
      const cx = band.xNorm * width;
      const cy = band.yNorm * height;
      const rx = band.widthNorm * width * 0.5;
      const ry = band.heightNorm * height * 0.5;
      const bandAlpha = band.alpha * lerp(0.45, 1.35, danger);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(cloudColor, clamp(bandAlpha, 0, 0.55));
      ctx.fill();
      ctx.restore();
    }
  };

  const drawWaterReflections = (surfaceY: number, danger: number): void => {
    if (!ctx) return;
    const submergedHeight = Math.max(0, height - surfaceY);
    if (submergedHeight < 20) return;

    const rayColor = lerpColor({ r: 186, g: 248, b: 255 }, { r: 112, g: 166, b: 204 }, danger);
    const rayAlpha = lerp(0.11, 0.045, danger) + charPulse * 0.04;
    const rayCount = 4;

    ctx.save();
    for (let i = 0; i < rayCount; i++) {
      const baseX = width * (0.18 + i * 0.22) + Math.sin(phase * 0.45 + i * 1.9) * 28;
      const topWidth = 28 + i * 12;
      const spread = 85 + i * 18;
      const depth = Math.min(submergedHeight * 0.88, 360);

      const rayGrad = ctx.createLinearGradient(baseX, surfaceY, baseX + 40, surfaceY + depth);
      rayGrad.addColorStop(0, rgba(rayColor, rayAlpha));
      rayGrad.addColorStop(1, rgba(rayColor, 0));

      ctx.beginPath();
      ctx.moveTo(baseX, surfaceY);
      ctx.lineTo(baseX + topWidth, surfaceY);
      ctx.lineTo(baseX + topWidth + spread, surfaceY + depth);
      ctx.lineTo(baseX + spread * 0.45, surfaceY + depth);
      ctx.closePath();
      ctx.fillStyle = rayGrad;
      ctx.fill();
    }
    ctx.restore();
  };

  const drawBubbles = (surfaceY: number, danger: number): void => {
    if (!ctx) return;
    const submergedHeight = Math.max(0, height - surfaceY);
    if (submergedHeight < 16) return;

    const bubbleColor = lerpColor({ r: 224, g: 252, b: 255 }, { r: 176, g: 214, b: 236 }, danger);

    ctx.save();
    for (const bubble of bubbles) {
      const y = surfaceY + 12 + bubble.yNorm * (submergedHeight - 10);
      if (y > height + 8 || y < surfaceY + 4) continue;

      const x =
        bubble.xNorm * width +
        Math.sin(phase * bubble.wobbleFreq + bubble.wobblePhase) * bubble.wobbleAmp;
      const surfaceFade = clamp((y - surfaceY) / 48, 0, 1);
      const alpha = bubble.alpha * surfaceFade;

      ctx.beginPath();
      ctx.arc(x, y, bubble.radius, 0, Math.PI * 2);
      ctx.fillStyle = rgba(bubbleColor, alpha);
      ctx.fill();
    }
    ctx.restore();
  };

  const drawCrestFoam = (
    layer: WaveLayerSpec,
    points: Array<{ x: number; y: number }>,
    surfaceY: number,
    danger: number,
  ): void => {
    if (!ctx || points.length < 2) return;

    const baseFoam = lerpColor(SUNLIT_FOAM, STORM_FOAM, danger);
    const tintedFoam =
      highScoreShimmer > 0.05
        ? lerpColor(baseFoam, { r: 255, g: 232, b: 150 }, highScoreShimmer * 0.65)
        : baseFoam;
    const foamColor =
      surgeImpulse > 0.05 ? lerpColor(tintedFoam, SURGE_FOAM, surgeImpulse * 0.45) : tintedFoam;
    const shimmer = layer.isPrimary
      ? rippleImpulse * 0.25 + charPulse * 0.14 + highScoreShimmer * 0.3
      : 0;

    // Soft sea-spray glow along crest
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = rgba(foamColor, clamp((layer.isPrimary ? 0.34 : 0.18) + shimmer, 0, 0.72));
    ctx.lineWidth = layer.isPrimary ? 9 + surgeImpulse * 5 : 4;
    ctx.stroke();

    // Crisp crest highlight line
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = rgba(foamColor, clamp((layer.isPrimary ? 0.88 : 0.42) + shimmer, 0, 1));
    ctx.lineWidth = layer.isPrimary ? 3.2 : 1.6;
    ctx.stroke();

    // Lacy foam beads hovering on local peaks of the foreground wave
    if (layer.isPrimary) {
      const peakThreshold = surfaceY - lerp(3.5, 6, danger);
      for (let i = 2; i < points.length - 2; i += 3) {
        const pt = points[i];
        if (pt.y < peakThreshold) {
          const beadRadius = 1.6 + (peakThreshold - pt.y) * 0.12 + surgeImpulse * 1.2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 2, clamp(beadRadius, 1.5, 4.5), 0, Math.PI * 2);
          ctx.fillStyle = rgba(foamColor, clamp(0.45 + surgeImpulse * 0.3, 0, 0.85));
          ctx.fill();
        }
      }
    }

    ctx.restore();
  };

  const drawWaveLayer = (layer: WaveLayerSpec, surfaceY: number, danger: number): void => {
    if (!ctx) return;

    const steps = 64;
    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * width;
      const y = sampleSurfaceY(layer, x, surfaceY, danger);
      points.push({ x, y });
    }

    const topBase = lerpColor(SUNLIT_WATER_TOP, STORM_WATER_TOP, danger);
    const midBase = lerpColor(SUNLIT_WATER_MID, STORM_WATER_MID, danger);
    const deepBase = lerpColor(SUNLIT_WATER_DEEP, STORM_WATER_DEEP, danger);

    const layerTop = lerpColor(
      topBase,
      { r: 92, g: 214, b: 232 },
      layer.crestMix * (1 - danger * 0.6),
    );
    const layerMid = lerpColor(midBase, layerTop, layer.crestMix * 0.25);

    ctx.beginPath();
    ctx.moveTo(0, height + 2);
    for (const pt of points) {
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.lineTo(width, height + 2);
    ctx.closePath();

    const waterGrad = ctx.createLinearGradient(0, surfaceY + layer.offsetY - 12, 0, height);
    waterGrad.addColorStop(0, rgba(layerTop, layer.opacity));
    waterGrad.addColorStop(0.42, rgba(layerMid, Math.min(1, layer.opacity + 0.04)));
    waterGrad.addColorStop(1, rgba(deepBase, Math.min(1, layer.opacity + 0.07)));

    ctx.fillStyle = waterGrad;
    ctx.fill();

    if (layer.hasFoam) {
      drawCrestFoam(layer, points, surfaceY + layer.offsetY, danger);
    }
  };

  const spawnFishCatchBurst = (rarity: FishRarity): void => {
    if (width <= 0 || height <= 0) return;
    const anchor = lastState.fish
      ? computeFishAnchor(lastState.fish, width, height, displayLevel)
      : { x: width * 0.5, y: height * (1 - clamp(displayLevel, 0, 1)) + 48 };
    const count =
      rarity === 'legendary' ? 28 : rarity === 'epic' ? 22 : rarity === 'rare' ? 18 : 14;
    for (let i = 0; i < count; i++) {
      splashSeedCounter++;
      const angle = (i / count) * Math.PI * 2 + seededValue(splashSeedCounter * 3 + i) * 0.4;
      const speed =
        70 + seededValue(splashSeedCounter * 7 + i * 2) * (rarity === 'legendary' ? 220 : 150);
      splashDroplets.push({
        x: anchor.x,
        y: anchor.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        radius: 2.2 + seededValue(splashSeedCounter * 11 + i) * 3.8,
        life: 0,
        maxLife: 0.55 + seededValue(splashSeedCounter * 13 + i) * 0.45,
        tint: rarity,
      });
    }
    if (splashDroplets.length > 64) {
      splashDroplets.splice(0, splashDroplets.length - 64);
    }
  };

  const spawnFishFleeBubbles = (): void => {
    if (width <= 0 || height <= 0 || !lastState.fish) return;
    const anchor = computeFishAnchor(lastState.fish, width, height, displayLevel);
    for (let i = 0; i < 8; i++) {
      splashSeedCounter++;
      splashDroplets.push({
        x: anchor.x + (seededValue(splashSeedCounter + i) - 0.5) * 28,
        y: anchor.y + (seededValue(splashSeedCounter * 2 + i) - 0.5) * 14,
        vx: -lastState.fish.direction * (25 + seededValue(splashSeedCounter * 3 + i) * 55),
        vy: -(45 + seededValue(splashSeedCounter * 5 + i) * 75),
        radius: 2 + seededValue(splashSeedCounter * 7 + i) * 3,
        life: 0,
        maxLife: 0.35 + seededValue(splashSeedCounter * 9 + i) * 0.25,
        tint: 'foam',
      });
    }
    if (splashDroplets.length > 64) {
      splashDroplets.splice(0, splashDroplets.length - 64);
    }
  };

  const drawFish = (fish: FishRenderState, level: number): void => {
    if (!ctx) return;
    const anchor = computeFishAnchor(fish, width, height, level);
    const bob = fish.phase === 'swimming' ? Math.sin(phase * 2.2 + fish.depthNorm * 6) * 5.5 : 0;
    const cx = anchor.x;
    const cy = anchor.y + bob;
    const scale =
      fish.rarity === 'legendary'
        ? 1.28
        : fish.rarity === 'epic'
          ? 1.18
          : fish.rarity === 'rare'
            ? 1.1
            : 1.02;

    const glowColor = FISH_RARITY_GLOW_COLORS[fish.rarity];
    const glowRadius = fish.isLocked ? 66 * scale : (fish.rarity === 'common' ? 38 : 52) * scale;
    const glowAlpha = fish.isLocked
      ? 0.42
      : fish.rarity === 'legendary'
        ? 0.34
        : fish.rarity === 'epic'
          ? 0.26
          : fish.rarity === 'rare'
            ? 0.18
            : 0.1;

    ctx.save();
    const glowGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowRadius);
    glowGrad.addColorStop(0, rgba(glowColor, glowAlpha));
    glowGrad.addColorStop(1, rgba(glowColor, 0));
    ctx.beginPath();
    ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
    ctx.fillStyle = glowGrad;
    ctx.fill();

    if (fish.isLocked) {
      const pulse = 1 + Math.sin(phase * 6) * 0.06;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 44 * scale * pulse, 28 * scale * pulse, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(glowColor, 0.85);
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    const swimSpeed = fish.phase === 'fleeing' ? 2.8 : fish.isLocked ? 0.85 : 1.1;
    drawFishSpecies(ctx, fish.speciesId, cx, cy, scale, fish.direction, phase * swimSpeed);
    ctx.restore();
  };

  const drawSplashDroplets = (danger: number): void => {
    if (!ctx || splashDroplets.length === 0) return;
    const foamColor = lerpColor(SUNLIT_FOAM, STORM_FOAM, danger);

    ctx.save();
    for (const drop of splashDroplets) {
      const progress = drop.life / drop.maxLife;
      const alpha = clamp(1 - progress, 0, 1) * 0.9;
      let color = foamColor;
      if (drop.tint === 'surge') {
        color = lerpColor(foamColor, SURGE_FOAM, 0.5);
      } else if (drop.tint !== 'foam') {
        color = lerpColor(foamColor, FISH_RARITY_GLOW_COLORS[drop.tint], 0.78);
      }
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, Math.max(0.8, drop.radius * (1 - progress * 0.35)), 0, Math.PI * 2);
      ctx.fillStyle = rgba(color, alpha);
      ctx.fill();
    }
    ctx.restore();
  };

  const draw = (state: WaveRenderState): void => {
    if (!ctx || width <= 0 || height <= 0) return;

    const danger = clamp(displayDanger, 0, 1);
    const level = clamp(displayLevel, 0, 1);
    const surfaceY = height * (1 - level);

    drawSky(danger);

    // Back wave layers
    drawWaveLayer(WAVE_LAYERS[0], surfaceY, danger);
    drawWaveLayer(WAVE_LAYERS[1], surfaceY, danger);
    drawWaveLayer(WAVE_LAYERS[2], surfaceY, danger);

    // Foreground wave + underwater reflections & bubbles
    drawWaveLayer(WAVE_LAYERS[3], surfaceY, danger);
    drawWaterReflections(surfaceY, danger);
    drawBubbles(surfaceY, danger);

    // Swimming Fish target beneath the crest
    if (state.fish) {
      drawFish(state.fish, level);
    }

    // Dynamic mistake splash spray above foreground crest
    drawSplashDroplets(danger);

    // Subtle atmospheric storm vignette near edges when danger rises
    if (danger > 0.25 && state.runState !== 'idle') {
      const vigAlpha = (danger - 0.25) * 0.34;
      const vigGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        Math.min(width, height) * 0.35,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72,
      );
      vigGrad.addColorStop(0, 'rgba(4, 12, 24, 0)');
      vigGrad.addColorStop(1, `rgba(4, 12, 24, ${vigAlpha.toFixed(3)})`);
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, width, height);
    }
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

  return {
    mount(targetCanvas: HTMLCanvasElement): void {
      canvas = targetCanvas;
      ctx = canvas.getContext('2d');
      resize();
      draw(lastState);
    },
    render(state: WaveRenderState): void {
      lastState = state;
      if (!hasRendered || state.elapsedMs !== lastElapsedMs) {
        advanceSimulation(state);
        hasRendered = true;
      }
      draw(state);
    },
    onEvent(event: WaveVisualEvent): void {
      switch (event.type) {
        case 'correctChar':
          charPulse = Math.min(1, charPulse + 0.55);
          break;
        case 'mistake':
          surgeImpulse = Math.min(1.4, surgeImpulse + 1.0);
          spawnMistakeSplash();
          break;
        case 'wordCompleted':
          rippleImpulse = 1.0;
          rippleProgress = 0;
          surgeImpulse *= 0.45;
          break;
        case 'newHighScore':
          highScoreShimmer = 1.0;
          break;
        case 'fishCaught':
          rippleImpulse = 1.0;
          rippleProgress = 0;
          surgeImpulse *= 0.35;
          spawnFishCatchBurst(event.rarity);
          break;
        case 'fishSpooked':
          spawnFishFleeBubbles();
          break;
        case 'fishSpawned':
        case 'fishLocked':
        case 'fishUnlocked':
        case 'fishEscaped':
          break;
        case 'runReset':
          surgeImpulse = 0;
          rippleImpulse = 0;
          rippleProgress = 1;
          charPulse = 0;
          highScoreShimmer = 0;
          lastElapsedMs = 0;
          displayLevel = 0.15;
          displayDanger = 0;
          splashDroplets.length = 0;
          break;
        case 'runStarted':
        case 'runEnded':
          break;
      }
    },
    resize,
    dispose(): void {
      splashDroplets.length = 0;
      canvas = null;
      ctx = null;
    },
  };
}
