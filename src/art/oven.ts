import { palette } from '../core/palette';
import { rr } from '../core/canvas';
import { clamp, lerp } from '../core/math';
import { shape, face, inkStroke, label, type Mood } from './style';
import { blend } from '../data/recipeLook';

/** Oven geometry, origin = floor, bottom-centre. */
export const OVEN = {
  w: 440, h: 560,
  knob: { x: -128, y: -478, r: 32 },
  lcd: { x: -58, y: -502, w: 160, h: 68 },
  door: { half: 190, top: -400, hinge: -62 },
  win: { x: -150, y: -366, w: 300, h: 230 },
  cavity: { x: -176, y: -396, w: 352, h: 330 },
  rackY: -150,
};

function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const pa = p(a), pb = p(b);
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t)))).join(',')})`;
}

import { isPastryPan, type PanType } from '../data/recipes';
import { drawPastryTray } from './pastry';
export type { PanType };
export interface CakeLook {
  rise: number; bake: number; sunk: boolean; mood: Mood; blink: number; pan?: PanType;
  /** Recipe colouring (e.g. cocoa) blended into the crust, and visible mix-ins (chips, berries). */
  tint?: { color: string; k: number } | null; speckles?: string[];
}

/** Crust colour for this cake, including any recipe tint. */
function cakeColor(c: CakeLook) {
  const base = crustColor(c.bake);
  return c.tint ? blend(base, c.tint.color, c.tint.k * 0.85) : base;
}

/** Chips/berries dotted over a dome centred at (x, y). */
function drawSpeckles(ctx: CanvasRenderingContext2D, colors: string[] | undefined, x: number, y: number, w: number, h: number) {
  if (!colors?.length) return;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39, r = 0.25 + ((i * 0.37) % 0.7);
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * w * r, y + Math.sin(a) * h * r * 0.6, 3.6, 2.8, a, 0, Math.PI * 2);
    ctx.fillStyle = colors[i % colors.length]; ctx.fill(); inkStroke(ctx, 1.2);
  }
}

/** Colour of the crust for a bake fraction (1 = perfectly done). */
export function crustColor(b: number) {
  if (b < 0.6) return '#FCEFD0';
  if (b < 1) return mix('#FCEFD0', '#F0BC5E', (b - 0.6) / 0.4);
  if (b < 1.25) return mix('#F0BC5E', '#C98B4C', (b - 1) / 0.25);
  return mix('#C98B4C', '#5E3B2B', (b - 1.25) / 0.2);
}

/** Muffin tray with a row of cupcakes. Same footprint as the round tin (~170 wide). */
function drawMuffinTin(ctx: CanvasRenderingContext2D, c: CakeLook) {
  const top = -40;
  const col = cakeColor(c);
  const xs = [-54, 0, 54];
  const cupTop = top - 2;
  // domes rising out of each cup
  xs.forEach((x, i) => {
    // Muffin top: wide and low, spilling just over the paper cup.
    const domeH = 5 + c.rise * 17 * (c.sunk ? 0.5 : 1);
    const w = 25 + c.rise * 4;
    ctx.beginPath();
    ctx.moveTo(x - w, cupTop + 3);
    ctx.bezierCurveTo(x - w - 3, cupTop - domeH * 0.9, x - w * 0.55, cupTop - domeH * 1.2, x, cupTop - domeH * 1.2);
    ctx.bezierCurveTo(x + w * 0.55, cupTop - domeH * 1.2, x + w + 3, cupTop - domeH * 0.9, x + w, cupTop + 3);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); inkStroke(ctx, 2.6);
    if (c.bake < 0.7) {
      ctx.beginPath(); ctx.ellipse(x - 9, cupTop - domeH * 0.8, 7, 2.5, -0.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
    }
    drawSpeckles(ctx, c.speckles, x, cupTop - domeH * 0.7, 18, 7);
    if (i === 1) face(ctx, x, cupTop - domeH * 0.55, 0.55, c.mood, c.blink);
  });
  // tray
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-86, top); ctx.lineTo(86, top); ctx.lineTo(80, -2); ctx.quadraticCurveTo(80, 0, 76, 0); ctx.lineTo(-76, 0); ctx.quadraticCurveTo(-80, 0, -80, -2); ctx.closePath(); },
    palette.pink, { shadeX: 44, hi: [-74, top + 6, 6, 26] });
  // paper liners peeking out of the cups
  for (const x of xs) {
    shape(ctx, () => { ctx.beginPath(); ctx.moveTo(x - 25, top); ctx.lineTo(x + 25, top); ctx.lineTo(x + 19, top + 26); ctx.lineTo(x - 19, top + 26); ctx.closePath(); },
      palette.white, { shadeX: x + 10, line: 2.4 });
    ctx.strokeStyle = 'rgba(90,58,46,0.28)'; ctx.lineWidth = 1.6;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * 9, top + 2); ctx.lineTo(x + k * 7, top + 24); ctx.stroke(); }
  }
  ctx.beginPath(); ctx.moveTo(-90, top); ctx.lineTo(90, top); inkStroke(ctx, 8, palette.ink);
  ctx.beginPath(); ctx.moveTo(-90, top); ctx.lineTo(90, top); inkStroke(ctx, 4, palette.pinkLight);
}

/** Baking sheet with two rows of cookies that spread and brown as they bake (~180 wide). */
function drawSheetPan(ctx: CanvasRenderingContext2D, c: CakeLook) {
  const col = cakeColor(c);
  const top = -16;
  // tray (seen from slightly above)
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-92, top - 34); ctx.lineTo(92, top - 34); ctx.lineTo(98, 0); ctx.lineTo(-98, 0); ctx.closePath(); },
    '#D9DEE6', { shadeX: 50, line: 3 });
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-98, 0); ctx.lineTo(98, 0); ctx.lineTo(98, 8); ctx.lineTo(-98, 8); ctx.closePath(); }, '#B8C0CC', { line: 3 });
  // cookies: blobs of dough that spread out and flatten
  const spread = 0.72 + c.rise * 0.38;
  const rows: [number, number, number][] = [[-56, top - 24, 0.82], [0, top - 24, 0.82], [56, top - 24, 0.82], [-62, top - 4, 1], [0, top - 4, 1], [62, top - 4, 1]];
  rows.forEach(([x, y, s], i) => {
    const rx = 21 * spread * s, ry = 9.5 * spread * s, h = (1 - c.rise * 0.55) * 7 * s;
    shape(ctx, () => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }, col, { shadeX: x + rx * 0.4, line: 2.2 });
    if (h > 3) { ctx.beginPath(); ctx.ellipse(x, y - h * 0.5, rx * 0.7, ry * 0.6, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill(); }
    if (c.bake > 0.7) { // crackly tops
      ctx.strokeStyle = 'rgba(90,58,46,0.25)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x - rx * 0.4, y - 1); ctx.quadraticCurveTo(x, y - ry * 0.5, x + rx * 0.35, y + 1); ctx.stroke();
    }
    if (c.speckles?.length) {
      for (let k = 0; k < 4; k++) {
        const a = i * 1.7 + k * 1.57;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * rx * 0.5, y + Math.sin(a) * ry * 0.45, 2.6 * s, 2 * s, a, 0, Math.PI * 2);
        ctx.fillStyle = c.speckles[k % c.speckles.length]; ctx.fill();
      }
    }
    if (i === 4) face(ctx, x, y, 0.42, c.mood, c.blink);
  });
}

/** Deep loaf tin; the loaf domes and splits along the top as it bakes (~170 wide). */
function drawLoafTin(ctx: CanvasRenderingContext2D, c: CakeLook) {
  const top = -58;
  const col = cakeColor(c);
  const domeH = 8 + c.rise * 30 * (c.sunk ? 0.45 : 1);
  const loaf = () => {
    ctx.beginPath();
    ctx.moveTo(-74, top + 6);
    ctx.bezierCurveTo(-76, top - domeH * 0.9, -40, top - domeH * 1.15, 0, top - domeH * 1.15);
    ctx.bezierCurveTo(40, top - domeH * 1.15, 76, top - domeH * 0.9, 74, top + 6);
    ctx.closePath();
  };
  shape(ctx, loaf, col, { shadeX: 30, line: 3 });
  if (c.bake > 0.55 && !c.sunk) {
    // the classic split down the middle of a loaf cake
    const k = clamp((c.bake - 0.55) / 0.45);
    ctx.beginPath(); ctx.ellipse(0, top - domeH * 1.02, 46 * k, 5 * k, 0, 0, Math.PI * 2);
    ctx.fillStyle = blend(col, '#FFF4DC', 0.45); ctx.fill(); inkStroke(ctx, 2);
  } else if (c.bake < 0.6) {
    ctx.beginPath(); ctx.ellipse(-30, top - domeH * 0.8, 16, 4, -0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
  }
  drawSpeckles(ctx, c.speckles, 0, top - domeH * 0.8, 52, 10);
  face(ctx, 0, top - domeH * 0.45, 0.7, c.mood, c.blink);
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-82, top); ctx.lineTo(82, top); ctx.lineTo(74, -2); ctx.quadraticCurveTo(74, 0, 70, 0); ctx.lineTo(-70, 0); ctx.quadraticCurveTo(-74, 0, -74, -2); ctx.closePath(); },
    palette.purple, { shadeX: 40, hi: [-68, top + 8, 6, 40] });
  ctx.beginPath(); ctx.moveTo(-86, top); ctx.lineTo(86, top); inkStroke(ctx, 8, palette.ink);
  ctx.beginPath(); ctx.moveTo(-86, top); ctx.lineTo(86, top); inkStroke(ctx, 4, palette.purpleDeep);
}

/** Round cake tin, loaf tin, muffin tray, baking sheet or pastry tray with the bake in it. Origin = bottom-centre, ~160 wide. */
export function drawTin(ctx: CanvasRenderingContext2D, c: CakeLook) {
  if (c.pan === 'muffin') { drawMuffinTin(ctx, c); return; }
  if (c.pan === 'sheet') { drawSheetPan(ctx, c); return; }
  if (c.pan === 'loaf') { drawLoafTin(ctx, c); return; }
  if (isPastryPan(c.pan)) { drawPastryTray(ctx, c.pan, { bake: c.bake, rise: c.rise, mood: c.mood, blink: c.blink, gloss: 0.7 }); return; }
  const top = -46;
  const domeH = 14 + c.rise * 40;
  const col = cakeColor(c);
  // A sunken cake keeps high edges but dips in the middle.
  const edge = c.sunk ? domeH * 0.9 : domeH * 0.6;
  const mid = c.sunk ? domeH * 0.35 : domeH * 1.15;
  ctx.beginPath();
  ctx.moveTo(-76, top + 4);
  ctx.bezierCurveTo(-78, top - edge, -42, top - mid, 0, top - mid);
  ctx.bezierCurveTo(42, top - mid, 78, top - edge, 76, top + 4);
  ctx.closePath();
  ctx.fillStyle = col; ctx.fill(); inkStroke(ctx, 3);
  const domeTop = Math.min(edge, mid);
  if (c.bake < 0.7) { // glossy raw batter
    ctx.beginPath(); ctx.ellipse(-28, top - domeTop * 0.8, 16, 4, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
  } else if (c.bake < 1.3) { // crumb cracks
    ctx.strokeStyle = 'rgba(90,58,46,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-22, top - mid * 0.92); ctx.quadraticCurveTo(0, top - mid * 1.02, 20, top - mid * 0.88); ctx.stroke();
  }
  drawSpeckles(ctx, c.speckles, 0, top - mid * 0.85, 56, 12);
  face(ctx, 0, top - domeTop * 0.5, 0.75, c.mood, c.blink);
  // tin
  shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-80, top); ctx.lineTo(80, top); ctx.lineTo(72, -2); ctx.quadraticCurveTo(72, 0, 68, 0); ctx.lineTo(-68, 0); ctx.quadraticCurveTo(-72, 0, -72, -2); ctx.closePath(); },
    palette.pink, { shadeX: 40, hi: [-66, top + 8, 6, 30] });
  ctx.beginPath(); ctx.moveTo(-84, top); ctx.lineTo(84, top); inkStroke(ctx, 8, palette.ink);
  ctx.beginPath(); ctx.moveTo(-84, top); ctx.lineTo(84, top); inkStroke(ctx, 4, palette.pinkLight);
  ctx.fillStyle = palette.white;
  for (const x of [-40, 0, 40]) { ctx.beginPath(); ctx.arc(x, -22, 4, 0, Math.PI * 2); ctx.fill(); }
}

/** Glowing interior of the oven (cavity), drawn in oven-local coords. */
export function drawOvenInterior(ctx: CanvasRenderingContext2D, heat: number, t: number, contents?: () => void) {
  const c = OVEN.cavity;
  ctx.save();
  rr(ctx, c.x, c.y, c.w, c.h, 18);
  ctx.fillStyle = '#5B4136'; ctx.fill();
  ctx.clip();
  const g = ctx.createRadialGradient(0, c.y + c.h * 0.55, 20, 0, c.y + c.h * 0.55, c.w * 0.75);
  g.addColorStop(0, `rgba(255,190,110,${0.15 + heat * 0.55})`);
  g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g; ctx.fillRect(c.x, c.y, c.w, c.h);
  // heating elements
  for (const y of [c.y + 22, c.y + c.h - 20]) {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) ctx.lineTo(c.x + 30 + (i / 12) * (c.w - 60), y + (i % 2 ? 6 : -6));
    ctx.strokeStyle = palette.ink; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
    const flick = 0.85 + Math.sin(t * 9 + y) * 0.15;
    ctx.strokeStyle = mix('#8A6A5B', '#FF8A4C', heat * flick); ctx.lineWidth = 4; ctx.stroke();
  }
  // rack
  ctx.strokeStyle = '#B9AFC8'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(c.x, OVEN.rackY); ctx.lineTo(c.x + c.w, OVEN.rackY); ctx.stroke();
  for (let x = c.x + 20; x < c.x + c.w; x += 26) { ctx.beginPath(); ctx.moveTo(x, OVEN.rackY - 3); ctx.lineTo(x, OVEN.rackY + 3); ctx.stroke(); }
  contents?.();
  ctx.restore();
  rr(ctx, c.x, c.y, c.w, c.h, 18); inkStroke(ctx, 3);
}

export interface OvenLook {
  heat: number; light: boolean; mood: Mood; blink: number; t: number;
  /** 0 closed … 1 fully open (hinged at the bottom). */
  open: number;
  setTemp: number; curTemp: number; tempOk: boolean;
  timer: string | null;
  knobGlow: number; handleGlow: number;
}

export function drawOven(ctx: CanvasRenderingContext2D, o: OvenLook, inside: () => void) {
  const { door, win } = OVEN;
  // feet
  for (const x of [-180, 180]) shape(ctx, () => rr(ctx, x - 18, -24, 36, 24, 8), palette.ink, { line: 2 });
  // body
  shape(ctx, () => rr(ctx, -220, -540, 440, 520, 34), palette.mint, { shadeX: 150, hi: [-205, -500, 12, 420] });
  // control panel
  shape(ctx, () => rr(ctx, -200, -522, 400, 104, 24), palette.cream, { line: 3 });
  drawKnob(ctx, OVEN.knob.x, OVEN.knob.y, OVEN.knob.r, o.setTemp / 250, o.knobGlow);
  label(ctx, 'TEMP', OVEN.knob.x, OVEN.knob.y + 48, 10, palette.inkSoft, 800);
  // LCD
  const L = OVEN.lcd;
  shape(ctx, () => rr(ctx, L.x, L.y, L.w, L.h, 12), o.tempOk ? '#2F5C47' : '#3E4A44', { line: 3 });
  ctx.fillStyle = o.tempOk ? palette.mint : '#E8F5EE';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (o.timer) {
    ctx.font = '700 30px Fredoka, Nunito, sans-serif';
    ctx.fillText(o.timer, L.x + L.w / 2, L.y + 28);
    ctx.font = '700 12px Fredoka, Nunito, sans-serif';
    ctx.fillText(`BAKING · ${Math.round(o.curTemp)}°C`, L.x + L.w / 2, L.y + 54);
  } else {
    ctx.font = '700 30px Fredoka, Nunito, sans-serif';
    ctx.fillText(`${Math.round(o.setTemp)}°C`, L.x + L.w / 2, L.y + 28);
    ctx.font = '700 12px Fredoka, Nunito, sans-serif';
    ctx.fillText(o.light ? `HEATING · NOW ${Math.round(o.curTemp)}°` : `OVEN · NOW ${Math.round(o.curTemp)}°`, L.x + L.w / 2, L.y + 54);
  }
  // indicator light + timer knob
  ctx.beginPath(); ctx.arc(150, -488, 10, 0, Math.PI * 2);
  ctx.fillStyle = o.light ? palette.coral : '#D8CFC8'; ctx.fill(); inkStroke(ctx, 2.6);
  if (o.light) { ctx.save(); ctx.globalAlpha = 0.35 + 0.2 * Math.sin(o.t * 6); ctx.beginPath(); ctx.arc(150, -488, 18, 0, Math.PI * 2); ctx.fillStyle = palette.coral; ctx.fill(); ctx.restore(); }
  drawKnob(ctx, 150, -446, 18, 0.5, 0);

  // cavity / door
  if (o.open < 0.02) {
    // closed: show inside through the window
    ctx.save(); rr(ctx, win.x, win.y, win.w, win.h, 22); ctx.clip();
    drawOvenInterior(ctx, o.heat, o.t, inside);
    ctx.restore();
    // glass sheen
    ctx.save(); rr(ctx, win.x, win.y, win.w, win.h, 22); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(win.x, win.y, win.w, win.h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(win.x + 30, win.y); ctx.lineTo(win.x + 70, win.y); ctx.lineTo(win.x + 10, win.y + win.h); ctx.lineTo(win.x - 30, win.y + win.h); ctx.closePath(); ctx.fill();
    ctx.restore();
    // door frame with window hole
    ctx.beginPath();
    ctx.roundRect(-door.half, door.top, door.half * 2, door.hinge - door.top, 26);
    ctx.roundRect(win.x, win.y, win.w, win.h, 22);
    ctx.fillStyle = palette.pinkLight; ctx.fill('evenodd');
    ctx.beginPath(); ctx.roundRect(-door.half, door.top, door.half * 2, door.hinge - door.top, 26); inkStroke(ctx, 3.5);
    ctx.beginPath(); ctx.roundRect(win.x, win.y, win.w, win.h, 22); inkStroke(ctx, 3.5);
    drawHandle(ctx, door.top + 16, o.handleGlow);
  } else {
    drawOvenInterior(ctx, o.heat, o.t, inside);
    // door folds down toward us
    const a = o.open * Math.PI / 2;
    const h = door.hinge - door.top;
    const upH = h * Math.cos(a);
    const downH = h * 0.32 * Math.sin(a);
    const top = door.hinge - upH;
    if (upH > 4) {
      shape(ctx, () => rr(ctx, -door.half, top, door.half * 2, upH, Math.min(26, upH / 2)), palette.pinkLight, { line: 3.5 });
      drawHandle(ctx, top + 16 * Math.cos(a), o.handleGlow);
    }
    if (downH > 2) {
      shape(ctx, () => { ctx.beginPath(); ctx.moveTo(-door.half, door.hinge); ctx.lineTo(door.half, door.hinge); ctx.lineTo(door.half + 18 * Math.sin(a), door.hinge + downH); ctx.lineTo(-door.half - 18 * Math.sin(a), door.hinge + downH); ctx.closePath(); }, '#F3DCE4', { line: 3.5 });
      ctx.save(); ctx.globalAlpha = Math.sin(a);
      drawHandle(ctx, door.hinge + downH - 8, o.handleGlow);
      ctx.restore();
    }
  }
  // kick plate with face
  shape(ctx, () => rr(ctx, -170, -54, 340, 30, 15), palette.white, { line: 3 });
  face(ctx, 0, -40, 0.9, o.mood, o.blink);
}

function drawHandle(ctx: CanvasRenderingContext2D, y: number, glow: number) {
  if (glow > 0.02) {
    ctx.save(); ctx.globalAlpha = glow * 0.6;
    ctx.beginPath(); ctx.moveTo(-140, y); ctx.lineTo(140, y); inkStroke(ctx, 30, palette.mint);
    ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(-140, y); ctx.lineTo(140, y); inkStroke(ctx, 16, palette.ink);
  ctx.beginPath(); ctx.moveTo(-140, y); ctx.lineTo(140, y); inkStroke(ctx, 10, palette.purpleDeep);
  ctx.beginPath(); ctx.moveTo(-130, y - 2); ctx.lineTo(40, y - 2); inkStroke(ctx, 2.5, 'rgba(255,255,255,0.6)');
}

export function drawKnob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, v: number, glow: number) {
  if (glow > 0.02) {
    ctx.save(); ctx.globalAlpha = glow * 0.55; ctx.beginPath(); ctx.arc(x, y, r + 14, 0, Math.PI * 2);
    ctx.fillStyle = palette.mint; ctx.fill(); ctx.restore();
  }
  // tick marks
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI * 1.25 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5)); ctx.lineTo(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10));
    ctx.strokeStyle = palette.inkSoft; ctx.lineWidth = 2; ctx.stroke();
  }
  shape(ctx, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }, palette.pinkDeep, { shadeX: x + r * 0.3, hi: [x - r * 0.6, y - r * 0.6, r * 0.3, r * 0.6] });
  const a = -Math.PI * 1.25 + clamp(v) * Math.PI * 1.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  inkStroke(ctx, Math.max(3, r * 0.16), palette.white);
  ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, Math.PI * 2); ctx.fillStyle = palette.white; ctx.fill();
}

/** Ring guide around the temperature knob while turning it. */
export function drawDialGuide(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, value: number, target: number, tol: number, max: number, a: number) {
  if (a < 0.02) return;
  const ang = (v: number) => -Math.PI * 1.25 + clamp(v / max) * Math.PI * 1.5;
  ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r, ang(0), ang(max)); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 16; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r, ang(target - tol), ang(target + tol)); ctx.strokeStyle = palette.green; ctx.lineWidth = 16; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r, ang(0), ang(value)); ctx.strokeStyle = value > target + tol ? palette.coral : palette.pinkDeep; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r + 8, ang(0), ang(max)); inkStroke(ctx, 2);
  ctx.beginPath(); ctx.arc(x, y, r - 8, ang(0), ang(max)); inkStroke(ctx, 2);
  // circular arrow hint
  const ea = ang(max) + 0.25;
  ctx.beginPath(); ctx.arc(x, y, r, ang(max) + 0.05, ea); inkStroke(ctx, 3);
  ctx.restore();
}

/** Wire cooling rack, origin = bottom-centre. */
export function drawCoolingRack(ctx: CanvasRenderingContext2D, glow: number) {
  if (glow > 0.02) {
    ctx.save(); ctx.globalAlpha = glow * 0.5; ctx.beginPath(); ctx.ellipse(0, -14, 120, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.green; ctx.fill(); ctx.restore();
  }
  for (const x of [-90, 90]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -14); inkStroke(ctx, 4); }
  ctx.beginPath(); ctx.ellipse(0, -14, 104, 16, 0, 0, Math.PI * 2); inkStroke(ctx, 7, palette.ink);
  ctx.beginPath(); ctx.ellipse(0, -14, 104, 16, 0, 0, Math.PI * 2); inkStroke(ctx, 3, '#C9C3D8');
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, -14, 102, 15, 0, 0, Math.PI * 2); ctx.clip();
  ctx.strokeStyle = '#C9C3D8'; ctx.lineWidth = 2.5;
  for (let x = -100; x <= 100; x += 16) { ctx.beginPath(); ctx.moveTo(x, -32); ctx.lineTo(x, 4); ctx.stroke(); }
  ctx.restore();
}

/** Bamboo skewer, origin = tip. `wet` coats the tip with batter. */
export function drawSkewer(ctx: CanvasRenderingContext2D, len: number, wet: number) {
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len); inkStroke(ctx, 7, palette.ink);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len); inkStroke(ctx, 4, palette.crust);
  if (wet > 0.02) {
    ctx.save(); ctx.globalAlpha = wet;
    ctx.beginPath(); ctx.ellipse(0, -18, 6, 18, 0, 0, Math.PI * 2); ctx.fillStyle = '#FCEFD0'; ctx.fill(); inkStroke(ctx, 2);
    ctx.restore();
  }
}

/** Right-hand counter (front view) for the oven scene. */
export function drawSideCounter(ctx: CanvasRenderingContext2D, x0: number, top: number, W: number, H: number, s: number) {
  const depth = 26 * s;
  ctx.fillStyle = '#FBE7CF'; ctx.fillRect(x0, top - depth, W - x0, depth);
  ctx.beginPath(); ctx.moveTo(x0, top - depth); ctx.lineTo(W, top - depth); inkStroke(ctx, 3);
  ctx.fillStyle = palette.white; ctx.fillRect(x0, top, W - x0, 14 * s);
  ctx.beginPath(); ctx.rect(x0, top, W - x0 + 4, 14 * s); inkStroke(ctx, 3);
  ctx.fillStyle = palette.pink; ctx.fillRect(x0, top + 14 * s, W - x0, H);
  ctx.beginPath(); ctx.moveTo(x0, top - depth); ctx.lineTo(x0, H); inkStroke(ctx, 3);
  const dw = (W - x0) / 2;
  for (let i = 0; i < 2; i++) {
    rr(ctx, x0 + i * dw + 10 * s, top + 26 * s, dw - 20 * s, H, 16 * s);
    ctx.fillStyle = palette.pinkLight; ctx.fill(); inkStroke(ctx, 3);
    rr(ctx, x0 + i * dw + dw / 2 - 30 * s, top + 40 * s, 60 * s, 12 * s, 6 * s);
    ctx.fillStyle = palette.yellowDeep; ctx.fill(); inkStroke(ctx, 2.4);
  }
}

/** Simple checker floor for the front view. */
export function drawFloorStrip(ctx: CanvasRenderingContext2D, y: number, W: number, H: number, s: number) {
  ctx.fillStyle = palette.creamDeep; ctx.fillRect(0, y, W, H - y);
  const t = 60 * s;
  ctx.fillStyle = palette.pinkLight;
  for (let r = 0; r * t * 0.5 < H - y; r++) for (let c = 0; c * t < W + t; c++) {
    if ((r + c) % 2) ctx.fillRect(c * t - (r % 2) * t * 0.5, y + r * t * 0.5, t, t * 0.5);
  }
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); inkStroke(ctx, 3);
}
