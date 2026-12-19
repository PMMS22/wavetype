import type { FishDirection, FishSpeciesId } from '../types';

export interface DrawFishOptions {
  readonly silhouette?: boolean;
  readonly silhouetteColor?: string;
}

interface DrawCtx {
  ctx: CanvasRenderingContext2D;
  tx(x: number): number;
  ty(y: number): number;
  r(value: number): number;
  tailWag: number;
  silhouette: boolean;
  silColor: string;
  fill(style: string | CanvasGradient): void;
  stroke(style: string, width: number): void;
  eye(x: number, y: number, radius: number, irisColor?: string): void;
}

function makeDrawCtx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  direction: FishDirection,
  swimPhase: number,
  options?: DrawFishOptions,
): DrawCtx {
  const silhouette = options?.silhouette ?? false;
  const silColor = options?.silhouetteColor ?? 'rgba(14, 34, 56, 0.9)';
  const d: DrawCtx = {
    ctx,
    tx: (x: number) => cx + x * scale * direction,
    ty: (y: number) => cy + y * scale,
    r: (value: number) => Math.max(0.5, value * scale),
    tailWag: Math.sin(swimPhase * 7.5) * 3.5,
    silhouette,
    silColor,
    fill(style) {
      ctx.fillStyle = silhouette ? silColor : style;
      ctx.fill();
    },
    stroke(style, width) {
      ctx.strokeStyle = silhouette ? silColor : style;
      ctx.lineWidth = Math.max(0.8, width * scale);
      ctx.stroke();
    },
    eye(x, y, radius, irisColor = '#0c1d2e') {
      if (silhouette) return;
      ctx.beginPath();
      ctx.arc(d.tx(x), d.ty(y), d.r(radius), 0, Math.PI * 2);
      ctx.fillStyle = '#f8fdff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(d.tx(x + radius * 0.25), d.ty(y), d.r(radius * 0.52), 0, Math.PI * 2);
      ctx.fillStyle = irisColor;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(d.tx(x + radius * 0.05), d.ty(y - radius * 0.25), d.r(radius * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    },
  };
  return d;
}

function drawStandardTail(
  d: DrawCtx,
  xBase: number,
  spread: number,
  length: number,
  style: string,
): void {
  const { ctx, tx, ty, tailWag } = d;
  ctx.beginPath();
  ctx.moveTo(tx(xBase), ty(0));
  ctx.lineTo(tx(xBase - length), ty(-spread + tailWag));
  ctx.quadraticCurveTo(
    tx(xBase - length * 0.65),
    ty(tailWag * 0.5),
    tx(xBase - length),
    ty(spread + tailWag),
  );
  ctx.closePath();
  d.fill(style);
}

function drawSardina(d: DrawCtx): void {
  const { ctx, tx, ty } = d;
  drawStandardTail(d, -19, 10, 12, '#7da7c4');

  // Sleek silver body
  ctx.beginPath();
  ctx.moveTo(tx(24), ty(0));
  ctx.quadraticCurveTo(tx(8), ty(-11), tx(-20), ty(-2));
  ctx.lineTo(tx(-20), ty(2));
  ctx.quadraticCurveTo(tx(8), ty(11), tx(24), ty(0));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(0), ty(-10), tx(0), ty(10));
  grad.addColorStop(0, '#5a8eb5');
  grad.addColorStop(0.45, '#cfe7f5');
  grad.addColorStop(1, '#f0f9ff');
  d.fill(grad);

  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(tx(4), ty(-8));
  ctx.lineTo(tx(-5), ty(-15));
  ctx.lineTo(tx(-9), ty(-6));
  ctx.closePath();
  d.fill('#7aa5c4');

  if (!d.silhouette) {
    // Shimmer line & speckles
    ctx.beginPath();
    ctx.moveTo(tx(14), ty(-2));
    ctx.quadraticCurveTo(tx(0), ty(-4), tx(-14), ty(-1));
    d.stroke('rgba(64, 120, 160, 0.55)', 1.2);
  }
  d.eye(14, -2, 2.8);
}

function drawPezPayaso(d: DrawCtx): void {
  const { ctx, tx, ty, tailWag } = d;
  // Rounded tail
  ctx.beginPath();
  ctx.moveTo(tx(-16), ty(0));
  ctx.quadraticCurveTo(tx(-31), ty(-12 + tailWag), tx(-29), ty(tailWag));
  ctx.quadraticCurveTo(tx(-31), ty(12 + tailWag), tx(-16), ty(0));
  ctx.closePath();
  d.fill('#f97316');

  // Plump oval body
  ctx.beginPath();
  ctx.moveTo(tx(21), ty(0));
  ctx.bezierCurveTo(tx(18), ty(-15), tx(-12), ty(-15), tx(-18), ty(0));
  ctx.bezierCurveTo(tx(-12), ty(15), tx(18), ty(15), tx(21), ty(0));
  ctx.closePath();
  d.fill('#fb7d1c');

  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(tx(10), ty(-11));
  ctx.quadraticCurveTo(tx(0), ty(-19), tx(-10), ty(-9));
  ctx.closePath();
  d.fill('#f97316');

  if (!d.silhouette) {
    // Three signature white stripes
    for (const sx of [9, -1, -11]) {
      ctx.beginPath();
      ctx.moveTo(tx(sx + 2.5), ty(-10));
      ctx.quadraticCurveTo(tx(sx + 4), ty(0), tx(sx + 2.5), ty(10));
      ctx.lineTo(tx(sx - 2.5), ty(10));
      ctx.quadraticCurveTo(tx(sx - 1), ty(0), tx(sx - 2.5), ty(-10));
      ctx.closePath();
      d.fill('#ffffff');
      d.stroke('#1f2937', 0.9);
    }
    // Pectoral fin
    ctx.beginPath();
    ctx.ellipse(tx(2), ty(5), d.r(5.5), d.r(3.2), 0.35, 0, Math.PI * 2);
    d.fill('#fd9f4a');
    d.stroke('#1f2937', 0.8);
  }
  d.eye(13.5, -2.5, 2.8);
}

function drawPezGlobo(d: DrawCtx): void {
  const { ctx, tx, ty, r, tailWag } = d;
  // Small stubby tail
  ctx.beginPath();
  ctx.moveTo(tx(-16), ty(0));
  ctx.lineTo(tx(-27), ty(-7 + tailWag));
  ctx.lineTo(tx(-27), ty(7 + tailWag));
  ctx.closePath();
  d.fill('#eab308');

  // Spikes around body
  const spikeCount = 12;
  for (let i = 0; i < spikeCount; i++) {
    const a = (i / spikeCount) * Math.PI * 2;
    const x1 = Math.cos(a) * 14;
    const y1 = Math.sin(a) * 13;
    const x2 = Math.cos(a) * 21;
    const y2 = Math.sin(a) * 19;
    ctx.beginPath();
    ctx.moveTo(tx(x1 - Math.sin(a) * 2.2), ty(y1 + Math.cos(a) * 2.2));
    ctx.lineTo(tx(x2), ty(y2));
    ctx.lineTo(tx(x1 + Math.sin(a) * 2.2), ty(y1 - Math.cos(a) * 2.2));
    ctx.closePath();
    d.fill('#f5d061');
  }

  // Round body
  ctx.beginPath();
  ctx.ellipse(tx(0), ty(0), r(17), r(15.5), 0, 0, Math.PI * 2);
  const grad = ctx.createLinearGradient(tx(0), ty(-15), tx(0), ty(15));
  grad.addColorStop(0, '#c89b2d');
  grad.addColorStop(0.55, '#fde047');
  grad.addColorStop(1, '#fef9c3');
  d.fill(grad);

  if (!d.silhouette) {
    // Little dorsal fin & spots
    ctx.beginPath();
    ctx.arc(tx(-2), ty(-6), r(2.2), 0, Math.PI * 2);
    ctx.arc(tx(-8), ty(-3), r(1.9), 0, Math.PI * 2);
    ctx.arc(tx(3), ty(-9), r(1.6), 0, Math.PI * 2);
    d.fill('rgba(120, 82, 16, 0.4)');
    // Lips
    ctx.beginPath();
    ctx.arc(tx(16.5), ty(2), r(2.2), 0, Math.PI * 2);
    d.fill('#fb923c');
  }
  d.eye(9, -4, 3.6);
}

function drawPezEspada(d: DrawCtx): void {
  const { ctx, tx, ty, tailWag } = d;
  // Crescent tail
  ctx.beginPath();
  ctx.moveTo(tx(-17), ty(0));
  ctx.quadraticCurveTo(tx(-26), ty(-11 + tailWag), tx(-33), ty(-16 + tailWag));
  ctx.quadraticCurveTo(tx(-24), ty(tailWag * 0.4), tx(-33), ty(16 + tailWag));
  ctx.quadraticCurveTo(tx(-26), ty(11 + tailWag), tx(-17), ty(0));
  ctx.closePath();
  d.fill('#1e5fa8');

  // Long sword bill
  ctx.beginPath();
  ctx.moveTo(tx(16), ty(-2.8));
  ctx.lineTo(tx(41), ty(0));
  ctx.lineTo(tx(16), ty(1.6));
  ctx.closePath();
  d.fill('#93c5fd');

  // Tall sharp dorsal fin
  ctx.beginPath();
  ctx.moveTo(tx(10), ty(-7));
  ctx.quadraticCurveTo(tx(-2), ty(-22), tx(-11), ty(-5));
  ctx.closePath();
  d.fill('#1d4ed8');

  // Torpedo body
  ctx.beginPath();
  ctx.moveTo(tx(20), ty(0));
  ctx.quadraticCurveTo(tx(4), ty(-10.5), tx(-19), ty(-2.2));
  ctx.lineTo(tx(-19), ty(2.2));
  ctx.quadraticCurveTo(tx(4), ty(10), tx(20), ty(0));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(0), ty(-10), tx(0), ty(10));
  grad.addColorStop(0, '#1e40af');
  grad.addColorStop(0.5, '#3b82f6');
  grad.addColorStop(1, '#dbeafe');
  d.fill(grad);

  if (!d.silhouette) {
    // Ventral fin
    ctx.beginPath();
    ctx.moveTo(tx(-5), ty(7));
    ctx.lineTo(tx(-12), ty(12));
    ctx.lineTo(tx(-13), ty(5));
    ctx.closePath();
    d.fill('#2563eb');
  }
  d.eye(11, -2.5, 2.7);
}

function drawPezAngel(d: DrawCtx): void {
  const { ctx, tx, ty, tailWag } = d;
  // Trailing tail
  ctx.beginPath();
  ctx.moveTo(tx(-13), ty(0));
  ctx.lineTo(tx(-27), ty(-9 + tailWag));
  ctx.quadraticCurveTo(tx(-22), ty(tailWag * 0.4), tx(-27), ty(9 + tailWag));
  ctx.closePath();
  d.fill('#38bdf8');

  // Sweeping top & bottom sails
  ctx.beginPath();
  ctx.moveTo(tx(8), ty(-8));
  ctx.quadraticCurveTo(tx(-4), ty(-26), tx(-20), ty(-21));
  ctx.quadraticCurveTo(tx(-10), ty(-10), tx(-14), ty(-4));
  ctx.closePath();
  d.fill('#0284c7');

  ctx.beginPath();
  ctx.moveTo(tx(8), ty(8));
  ctx.quadraticCurveTo(tx(-4), ty(26), tx(-20), ty(21));
  ctx.quadraticCurveTo(tx(-10), ty(10), tx(-14), ty(4));
  ctx.closePath();
  d.fill('#0284c7');

  // Diamond body
  ctx.beginPath();
  ctx.moveTo(tx(20), ty(0));
  ctx.lineTo(tx(0), ty(-15));
  ctx.lineTo(tx(-15), ty(0));
  ctx.lineTo(tx(0), ty(15));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(0), ty(-15), tx(0), ty(15));
  grad.addColorStop(0, '#7dd3fc');
  grad.addColorStop(0.5, '#f0f9ff');
  grad.addColorStop(1, '#bae6fd');
  d.fill(grad);

  if (!d.silhouette) {
    // Bold vertical navy stripes
    for (const sx of [6, -2, -9]) {
      ctx.beginPath();
      ctx.moveTo(tx(sx + 2), ty(-11));
      ctx.lineTo(tx(sx + 1), ty(11));
      ctx.lineTo(tx(sx - 2), ty(10));
      ctx.lineTo(tx(sx - 1), ty(-10));
      ctx.closePath();
      d.fill('#0f172a');
    }
  }
  d.eye(11, -2, 2.7);
}

function drawMantaRaya(d: DrawCtx): void {
  const { ctx, tx, ty, tailWag } = d;
  const wingLift = tailWag * 0.9;

  // Whip tail
  ctx.beginPath();
  ctx.moveTo(tx(-14), ty(0));
  ctx.quadraticCurveTo(tx(-28), ty(2 + tailWag * 0.5), tx(-40), ty(-2 + tailWag * 1.1));
  d.stroke('#1e3a5f', 2.2);

  // Broad wings
  ctx.beginPath();
  ctx.moveTo(tx(20), ty(-4));
  ctx.quadraticCurveTo(tx(4), ty(-10), tx(-8), ty(-23 + wingLift));
  ctx.quadraticCurveTo(tx(-16), ty(-8), tx(-18), ty(0));
  ctx.quadraticCurveTo(tx(-16), ty(8), tx(-8), ty(23 - wingLift));
  ctx.quadraticCurveTo(tx(4), ty(10), tx(20), ty(4));
  ctx.quadraticCurveTo(tx(14), ty(0), tx(20), ty(-4));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(-18), ty(-20), tx(20), ty(20));
  grad.addColorStop(0, '#0f2942');
  grad.addColorStop(0.55, '#1d4f7a');
  grad.addColorStop(1, '#38bdf8');
  d.fill(grad);

  if (!d.silhouette) {
    // Pale belly highlight
    ctx.beginPath();
    ctx.ellipse(tx(1), ty(0), d.r(12), d.r(6.5), 0, 0, Math.PI * 2);
    d.fill('rgba(224, 242, 254, 0.55)');
  }
  d.eye(12, -5.5, 2.2);
}

function drawPezLinterna(d: DrawCtx): void {
  const { ctx, tx, ty, r } = d;
  drawStandardTail(d, -16, 10, 12, '#3b2d6b');

  // Deep-sea rounded body
  ctx.beginPath();
  ctx.moveTo(tx(19), ty(2));
  ctx.bezierCurveTo(tx(16), ty(-17), tx(-14), ty(-15), tx(-19), ty(0));
  ctx.bezierCurveTo(tx(-14), ty(15), tx(14), ty(16), tx(19), ty(2));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(-15), ty(-15), tx(15), ty(15));
  grad.addColorStop(0, '#2e1065');
  grad.addColorStop(0.6, '#4c1d95');
  grad.addColorStop(1, '#1e1b4b');
  d.fill(grad);

  // Bioluminescent lure stalk
  ctx.beginPath();
  ctx.moveTo(tx(6), ty(-12));
  ctx.bezierCurveTo(tx(14), ty(-28), tx(30), ty(-21), tx(28), ty(-8));
  d.stroke('#a78bfa', 1.8);

  // Glowing bulb
  if (!d.silhouette) {
    const glow = ctx.createRadialGradient(tx(28), ty(-8), r(1), tx(28), ty(-8), r(11));
    glow.addColorStop(0, 'rgba(165, 243, 252, 0.95)');
    glow.addColorStop(0.4, 'rgba(56, 189, 248, 0.45)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.beginPath();
    ctx.arc(tx(28), ty(-8), r(11), 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(tx(28), ty(-8), r(3.4), 0, Math.PI * 2);
  d.fill('#cffafe');

  if (!d.silhouette) {
    // Underbite & tiny sharp teeth
    ctx.beginPath();
    ctx.moveTo(tx(19), ty(4));
    ctx.lineTo(tx(14), ty(1));
    ctx.lineTo(tx(11), ty(6));
    ctx.lineTo(tx(8), ty(2));
    d.stroke('#f8fafc', 1.2);
  }
  d.eye(9, -4, 2.9, '#22d3ee');
}

function drawPezLuna(d: DrawCtx): void {
  const { ctx, tx, ty, r } = d;
  // Tall dorsal & anal fins
  ctx.beginPath();
  ctx.moveTo(tx(-2), ty(-13));
  ctx.quadraticCurveTo(tx(-8), ty(-31), tx(-13), ty(-25));
  ctx.quadraticCurveTo(tx(-12), ty(-12), tx(-12), ty(-7));
  ctx.closePath();
  d.fill('#7c3aed');

  ctx.beginPath();
  ctx.moveTo(tx(-2), ty(13));
  ctx.quadraticCurveTo(tx(-8), ty(31), tx(-13), ty(25));
  ctx.quadraticCurveTo(tx(-12), ty(12), tx(-12), ty(7));
  ctx.closePath();
  d.fill('#7c3aed');

  // Massive disk body with wavy clavus tail
  ctx.beginPath();
  ctx.moveTo(tx(18), ty(0));
  ctx.bezierCurveTo(tx(18), ty(-20), tx(-14), ty(-20), tx(-19), ty(-6));
  ctx.quadraticCurveTo(tx(-14), ty(0), tx(-19), ty(6));
  ctx.bezierCurveTo(tx(-14), ty(20), tx(18), ty(20), tx(18), ty(0));
  ctx.closePath();
  const grad = ctx.createRadialGradient(tx(4), ty(-5), r(2), tx(0), ty(0), r(20));
  grad.addColorStop(0, '#ddd6fe');
  grad.addColorStop(0.55, '#8b5cf6');
  grad.addColorStop(1, '#3b0764');
  d.fill(grad);

  if (!d.silhouette) {
    // Silver moonlit cheek glow
    ctx.beginPath();
    ctx.arc(tx(5), ty(4), r(5.5), 0, Math.PI * 2);
    d.fill('rgba(243, 232, 255, 0.35)');
  }
  d.eye(9.5, -4, 3);
}

function drawPezRemo(d: DrawCtx): void {
  const { ctx, tx, ty, tailWag } = d;
  // Crimson crown crest
  ctx.beginPath();
  ctx.moveTo(tx(19), ty(-5));
  ctx.lineTo(tx(24), ty(-19));
  ctx.lineTo(tx(17), ty(-12));
  ctx.lineTo(tx(13), ty(-17));
  ctx.lineTo(tx(10), ty(-7));
  ctx.closePath();
  d.fill('#ef4444');

  // Long ribbon body
  ctx.beginPath();
  ctx.moveTo(tx(24), ty(0));
  ctx.quadraticCurveTo(tx(10), ty(-9), tx(-10), ty(-6 + tailWag * 0.4));
  ctx.quadraticCurveTo(tx(-26), ty(-4 + tailWag * 0.8), tx(-38), ty(tailWag * 1.2));
  ctx.quadraticCurveTo(tx(-26), ty(5 + tailWag * 0.8), tx(-10), ty(6 + tailWag * 0.4));
  ctx.quadraticCurveTo(tx(10), ty(9), tx(24), ty(0));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(-34), ty(-6), tx(20), ty(6));
  grad.addColorStop(0, '#a78bfa');
  grad.addColorStop(0.5, '#e2e8f0');
  grad.addColorStop(1, '#c4b5fd');
  d.fill(grad);

  if (!d.silhouette) {
    // Continuous dorsal crimson ribbon
    ctx.beginPath();
    ctx.moveTo(tx(12), ty(-6));
    ctx.quadraticCurveTo(tx(-10), ty(-10 + tailWag * 0.4), tx(-32), ty(-2 + tailWag));
    d.stroke('#f43f5e', 2.2);
  }
  d.eye(16, -1.5, 2.7);
}

function drawCelacanto(d: DrawCtx): void {
  const { ctx, tx, ty, r, tailWag } = d;
  // Iconic lobed prehistoric tail
  ctx.beginPath();
  ctx.moveTo(tx(-16), ty(0));
  ctx.quadraticCurveTo(tx(-28), ty(-12 + tailWag), tx(-33), ty(-5 + tailWag));
  ctx.lineTo(tx(-36), ty(tailWag));
  ctx.lineTo(tx(-33), ty(5 + tailWag));
  ctx.quadraticCurveTo(tx(-28), ty(12 + tailWag), tx(-16), ty(0));
  ctx.closePath();
  d.fill('#0d9488');

  // Armored lobe fins
  for (const [fx, fy] of [
    [-4, -12],
    [-11, -10],
    [-5, 12],
    [-12, 10],
  ]) {
    ctx.beginPath();
    ctx.ellipse(tx(fx), ty(fy), r(5.5), r(3.4), fy < 0 ? -0.4 : 0.4, 0, Math.PI * 2);
    d.fill('#14b8a6');
  }

  // Heavy ancient body
  ctx.beginPath();
  ctx.moveTo(tx(24), ty(1));
  ctx.bezierCurveTo(tx(18), ty(-14), tx(-10), ty(-14), tx(-19), ty(0));
  ctx.bezierCurveTo(tx(-10), ty(14), tx(18), ty(14), tx(24), ty(1));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(0), ty(-14), tx(0), ty(14));
  grad.addColorStop(0, '#1e3a8a');
  grad.addColorStop(0.5, '#0f766e');
  grad.addColorStop(1, '#facc15');
  d.fill(grad);

  if (!d.silhouette) {
    // Golden ancestral speckles
    for (const [sx, sy] of [
      [5, -5],
      [0, -2],
      [-5, -5],
      [-9, 1],
      [2, 4],
      [-3, 5],
      [9, 2],
    ]) {
      ctx.beginPath();
      ctx.arc(tx(sx), ty(sy), r(1.7), 0, Math.PI * 2);
      d.fill('#fef08a');
    }
    d.stroke('rgba(254, 240, 138, 0.5)', 1.2);
  }
  d.eye(14.5, -2.5, 3, '#fbbf24');
}

function drawDragonDeMar(d: DrawCtx): void {
  const { ctx, tx, ty, r, tailWag } = d;
  // Floating golden leaf appendages
  const leaves: Array<[number, number, number]> = [
    [-22, -10 + tailWag, -0.6],
    [-12, -14, -0.3],
    [0, -15, 0.1],
    [-18, 10 + tailWag * 0.6, 0.6],
    [-6, 13, 0.4],
    [7, 11, 0.25],
  ];
  for (const [lx, ly, angle] of leaves) {
    ctx.beginPath();
    ctx.ellipse(tx(lx), ty(ly), r(7), r(3), angle, 0, Math.PI * 2);
    d.fill('#f59e0b');
  }

  // Arched dragon-like body
  ctx.beginPath();
  ctx.moveTo(tx(24), ty(-3));
  ctx.lineTo(tx(32), ty(-4)); // snout
  ctx.lineTo(tx(32), ty(-1));
  ctx.lineTo(tx(23), ty(1));
  ctx.quadraticCurveTo(tx(10), ty(11), tx(-6), ty(5));
  ctx.quadraticCurveTo(tx(-20), ty(1 + tailWag), tx(-32), ty(-4 + tailWag * 1.2));
  ctx.quadraticCurveTo(tx(-20), ty(-6 + tailWag * 0.7), tx(-6), ty(-8));
  ctx.quadraticCurveTo(tx(10), ty(-12), tx(24), ty(-3));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(-28), ty(-10), tx(28), ty(10));
  grad.addColorStop(0, '#ea580c');
  grad.addColorStop(0.5, '#facc15');
  grad.addColorStop(1, '#fef08a');
  d.fill(grad);

  if (!d.silhouette) {
    // Glowing crest highlight
    ctx.beginPath();
    ctx.moveTo(tx(14), ty(-9));
    ctx.lineTo(tx(18), ty(-16));
    ctx.lineTo(tx(10), ty(-11));
    ctx.closePath();
    d.fill('#fde68a');
  }
  d.eye(20.5, -4, 2.5, '#78350f');
}

function drawKoiCelestial(d: DrawCtx): void {
  const { ctx, tx, ty, r, tailWag } = d;
  // Flowing celestial veil tail
  ctx.beginPath();
  ctx.moveTo(tx(-17), ty(0));
  ctx.bezierCurveTo(
    tx(-28),
    ty(-16 + tailWag),
    tx(-40),
    ty(-14 + tailWag * 1.2),
    tx(-36),
    ty(tailWag),
  );
  ctx.bezierCurveTo(tx(-40), ty(14 + tailWag * 1.2), tx(-28), ty(16 + tailWag), tx(-17), ty(0));
  ctx.closePath();
  const tailGrad = ctx.createLinearGradient(tx(-17), ty(0), tx(-38), ty(0));
  tailGrad.addColorStop(0, '#fef08a');
  tailGrad.addColorStop(0.5, '#f59e0b');
  tailGrad.addColorStop(1, '#fff7ed');
  d.fill(tailGrad);

  // Flowing pectoral fins
  ctx.beginPath();
  ctx.ellipse(tx(2), ty(9), r(9), r(3.6), 0.45, 0, Math.PI * 2);
  d.fill('#fde68a');

  // Graceful body
  ctx.beginPath();
  ctx.moveTo(tx(23), ty(0));
  ctx.bezierCurveTo(tx(16), ty(-13), tx(-10), ty(-12), tx(-19), ty(0));
  ctx.bezierCurveTo(tx(-10), ty(12), tx(16), ty(13), tx(23), ty(0));
  ctx.closePath();
  const grad = ctx.createLinearGradient(tx(-18), ty(-10), tx(22), ty(10));
  grad.addColorStop(0, '#fbbf24');
  grad.addColorStop(0.5, '#fffbeb');
  grad.addColorStop(1, '#fde047');
  d.fill(grad);

  if (!d.silhouette) {
    // Vermilion & gold koi markings
    ctx.beginPath();
    ctx.ellipse(tx(8), ty(-4), r(5.5), r(3.4), -0.3, 0, Math.PI * 2);
    ctx.ellipse(tx(-5), ty(-2), r(4.8), r(3), 0.25, 0, Math.PI * 2);
    d.fill('#f97316');

    // Whiskers (barbels)
    ctx.beginPath();
    ctx.moveTo(tx(21), ty(2));
    ctx.quadraticCurveTo(tx(27), ty(6), tx(29), ty(10));
    d.stroke('#fde047', 1.3);

    // Subtle halo ring above crown
    ctx.beginPath();
    ctx.ellipse(tx(12), ty(-13), r(6.5), r(2.2), 0, 0, Math.PI * 2);
    d.stroke('rgba(254, 240, 138, 0.85)', 1.5);
  }
  d.eye(14.5, -2.5, 2.8, '#b45309');
}

export function drawFishSpecies(
  ctx: CanvasRenderingContext2D,
  speciesId: FishSpeciesId,
  cx: number,
  cy: number,
  scale: number,
  direction: FishDirection,
  swimPhase: number,
  options?: DrawFishOptions,
): void {
  const d = makeDrawCtx(ctx, cx, cy, scale, direction, swimPhase, options);
  ctx.save();
  switch (speciesId) {
    case 'sardina':
      drawSardina(d);
      break;
    case 'pez-payaso':
      drawPezPayaso(d);
      break;
    case 'pez-globo':
      drawPezGlobo(d);
      break;
    case 'pez-espada':
      drawPezEspada(d);
      break;
    case 'pez-angel':
      drawPezAngel(d);
      break;
    case 'manta-raya':
      drawMantaRaya(d);
      break;
    case 'pez-linterna':
      drawPezLinterna(d);
      break;
    case 'pez-luna':
      drawPezLuna(d);
      break;
    case 'pez-remo':
      drawPezRemo(d);
      break;
    case 'celacanto':
      drawCelacanto(d);
      break;
    case 'dragon-de-mar':
      drawDragonDeMar(d);
      break;
    case 'koi-celestial':
      drawKoiCelestial(d);
      break;
  }
  ctx.restore();
}
