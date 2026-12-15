// THE SECOND HAND THIEF — renderer. One shared painter library, twelve palettes:
// every object is multi-part with a dark outline, three-value shading, a rim light
// and a contact shadow; every large surface carries procedural texture (speckle,
// grain, plank seams, star charts) so no flat field fills the frame. Panels render
// to 2x offscreen canvases and blit down — supersampled edges, and the twin loupe
// simply re-blits a magnified region of each panel.

import {
  BUTTONS, CATEGORIES, CATEGORY_KEYS, H, LAYOUT, PHASE_LOOP, SCENES, TOTAL_DIFFS, W, chipRect,
} from './config.js';
import {
  activePhaseCount, diffAnchor, foundCount, meltsIn, nextPhaseEvents, objectPos,
  phaseActive, phaseFade, rngFrom,
} from './world.js';

const INK = '#362b4f';
const GOLD = '#ffd34d';
const CREAM = '#fff6e0';
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${Math.round(s * 0.9)}%,${l}%,${a})`;
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function ell(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function fillStroke(ctx, fill, lw = 0.036) {
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
}
function text(ctx, str, x, y, size, color, align = 'left', font = SANS, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function shadowText(ctx, str, x, y, size, color, align = 'left', font = SERIF, weight = 800) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,6,20,0.4)';
  ctx.fillText(str, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function pill(ctx, x, y, w, h, fill, stroke = GOLD, lw = 2) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
}
const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtScore = (n) => Math.round(n).toLocaleString('en-US');

// Procedural speckle: seeded, so a backdrop is identical every frame and both panels.
function speckle(ctx, rng, x, y, w, h, n, colors, rMax = 2.2, alpha = 0.5) {
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.35 + rng() * 0.65);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    circ(ctx, x + rng() * w, y + rng() * h, 0.6 + rng() * rMax);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- backdrop (cached per scene, drawn once at 2x) ----------
const backdropCache = new Map();
function backdrop(scene) {
  if (backdropCache.has(scene.index)) return backdropCache.get(scene.index);
  const { def } = scene;
  const pw = LAYOUT.panelL.w; const ph = LAYOUT.panelL.h;
  const cv = document.createElement('canvas');
  cv.width = pw * 2; cv.height = ph * 2;
  const ctx = cv.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const rng = rngFrom(1234 + scene.index * 999);

  // Four-stop sky with a warm horizon glow and god-rays from the hero.
  const sky = ctx.createLinearGradient(0, 0, 0, ph);
  sky.addColorStop(0, def.sky[0]); sky.addColorStop(0.38, def.sky[1]);
  sky.addColorStop(0.72, def.sky[2]); sky.addColorStop(1, def.sky[3]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, pw, ph);
  const glow = ctx.createRadialGradient(pw / 2, ph * 0.44, 20, pw / 2, ph * 0.44, pw * 0.62);
  glow.addColorStop(0, 'rgba(255,214,120,0.34)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, pw, ph);
  ctx.save();
  ctx.globalAlpha = 0.0; ctx.fillStyle = '#ffe9b0';
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    poly(ctx, [[pw / 2, ph * 0.4],
      [pw / 2 + Math.cos(a) * pw * 0.75, ph * 0.4 + Math.sin(a) * pw * 0.75],
      [pw / 2 + Math.cos(a + 0.13) * pw * 0.75, ph * 0.4 + Math.sin(a + 0.13) * pw * 0.75]]);
    ctx.fill();
  }
  ctx.restore();
  // Star-chart speckle + constellation threads in the sky.
  speckle(ctx, rng, 0, 0, pw, ph * 0.66, 6, ['#ffffff', def.accent, def.accent2], 1.5, 0.18);
  ctx.strokeStyle = 'rgba(255,246,224,0.045)'; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    let x = rng() * pw; let y = rng() * ph * 0.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (rng() - 0.3) * 90; y += (rng() - 0.5) * 46; ctx.lineTo(x, y); }
    ctx.stroke();
    circ(ctx, x, y, 1.8); ctx.fillStyle = 'rgba(255,246,224,0.55)'; ctx.fill();
  }

  // Distant silhouette family — each scene reads differently at thumbnail size.
  ctx.fillStyle = 'rgba(16,10,32,0.11)';
  const horizon = ph * 0.70;
  if (def.silhouette === 'domes') {
    for (let i = 0; i < 4; i++) {
      const x = i * pw / 3.6 - 20; const w = 90 + rng() * 70; const h = 60 + rng() * 80;
      ctx.fillRect(x, horizon - h, w, h);
      ctx.beginPath(); ctx.arc(x + w / 2, horizon - h, w / 2, Math.PI, 0); ctx.fill();
      ctx.fillRect(x + w / 2 - 3, horizon - h - w / 2 - 16, 6, 20);
    }
  } else if (def.silhouette === 'arches') {
    for (let i = 0; i < 4; i++) {
      const x = i * pw / 3.7; const w = 118; const h = 130 + rng() * 60;
      ctx.fillRect(x, horizon - h, 16, h); ctx.fillRect(x + w - 16, horizon - h, 16, h);
      ctx.beginPath(); ctx.arc(x + w / 2, horizon - h, w / 2, Math.PI, 0);
      ctx.lineTo(x + w / 2 + w / 2 - 16, horizon - h);
      ctx.arc(x + w / 2, horizon - h, w / 2 - 16, 0, Math.PI, true);
      ctx.closePath(); ctx.fill();
    }
  } else if (def.silhouette === 'shelves') {
    for (let r = 0; r < 3; r++) {
      const y = ph * 0.18 + r * ph * 0.19;
      ctx.fillRect(0, y + 44, pw, 8);
      for (let x = 6; x < pw - 20; x += 16 + rng() * 14) {
        ctx.globalAlpha = 0.5 + rng() * 0.4;
        ctx.fillStyle = hsl(def.hues[Math.floor(rng() * def.hues.length)], 55, 26 + rng() * 22);
        ctx.fillRect(x, y + 44 - (26 + rng() * 18), 11 + rng() * 8, 26 + rng() * 18);
      }
      ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(16,10,32,0.17)';
    }
  } else if (def.silhouette === 'masts') {
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * pw / 5.6; const h = 120 + rng() * 90;
      ctx.fillRect(x, horizon - h, 5, h);
      poly(ctx, [[x + 4, horizon - h + 6], [x + 54 + rng() * 30, horizon - h + 44], [x + 4, horizon - h + 78]]);
      ctx.fill();
      line(ctx, x, horizon - h, x - 44, horizon); ctx.strokeStyle = 'rgba(16,10,32,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    }
  } else if (def.silhouette === 'roofs') {
    for (let i = 0; i < 6; i++) {
      const x = i * pw / 5.5 - 14; const w = 110 + rng() * 40; const h = 56 + rng() * 66;
      ctx.fillRect(x, horizon - h, w, h);
      poly(ctx, [[x - 8, horizon - h], [x + w / 2, horizon - h - 42 - rng() * 26], [x + w + 8, horizon - h]]);
      ctx.fill();
      ctx.fillRect(x + w * 0.68, horizon - h - 52, 14, 40);
    }
  } else if (def.silhouette === 'reefs') {
    for (let i = 0; i < 9; i++) {
      const x = rng() * pw; const h = 40 + rng() * 110;
      poly(ctx, [[x - 26, horizon], [x, horizon - h], [x + 30, horizon]]);
      ctx.fill();
      circ(ctx, x, horizon - h, 9 + rng() * 10); ctx.fill();
    }
  } else { // hills
    for (let layer = 0; layer < 2; layer++) {
      ctx.beginPath(); ctx.moveTo(0, horizon);
      for (let x = 0; x <= pw; x += 44) {
        ctx.lineTo(x, horizon - 34 - layer * 30 - Math.sin(x * 0.011 + layer * 2 + scene.index) * 30 - rng() * 12);
      }
      ctx.lineTo(pw, horizon); ctx.closePath(); ctx.fill();
    }
  }
  // Lit windows / portholes in the silhouette band.
  for (let i = 0; i < 2; i++) {
    ctx.globalAlpha = 0.15 + rng() * 0.18;
    ctx.fillStyle = rng() < 0.7 ? '#ffd98a' : def.accent2;
    const wx = rng() * pw; const wy = horizon - 12 - rng() * ph * 0.34;
    rr(ctx, wx, wy, 5, 7, 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // ---- set dressing: no flat field survives. Identical in both panels (it is
  // backdrop, never a difference), large soft shapes first so density reads as
  // architecture and wallpaper, not as candidate objects. ----
  // Diamond wallpaper in the scene hues, same lightness so it tints without shouting.
  for (let row = 0; row < 6; row++) {
    for (let col = -1; col < 10; col++) {
      const cx = col * 76 + (row % 2 ? 38 : 0) + 38;
      const cy = row * 52 + 26;
      poly(ctx, [[cx, cy - 21], [cx + 32, cy], [cx, cy + 21], [cx - 32, cy]]);
      ctx.fillStyle = hsl(def.hues[(row + col + 12) % def.hues.length], 50, 58, 0.03);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,224,0.04)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  // Curtain folds for the arch scenes (puppet theatre, glasshouse): smooth
  // gradient bands, so the wall reads as drape, not flat paint.
  if (def.silhouette === 'arches') {
    for (let x = 0; x < pw; x += 52) {
      const fold = ctx.createLinearGradient(x, 0, x + 52, 0);
      fold.addColorStop(0, 'rgba(8,4,18,0)');
      fold.addColorStop(0.5, 'rgba(8,4,18,0.12)');
      fold.addColorStop(1, 'rgba(255,214,150,0.05)');
      ctx.fillStyle = fold; ctx.fillRect(x, 0, 52, horizon);
    }
    for (let x = 26; x < pw; x += 52) { // scalloped valance along the top
      ctx.beginPath(); ctx.arc(x, 2, 27, 0, Math.PI);
      ctx.fillStyle = hsl(def.hues[0], 55, 34, 0.32); ctx.fill();
    }
  }
  // Star-chart orbit rings for the observatory domes.
  if (def.silhouette === 'domes') {
    for (let i = 0; i < 3; i++) {
      ell(ctx, pw / 2, ph * 0.4, pw * (0.3 + i * 0.11), ph * (0.17 + i * 0.07), -0.16 + i * 0.09);
      ctx.strokeStyle = hsl(def.hues[(i + 1) % def.hues.length], 80, 68, 0.1);
      ctx.lineWidth = 2; ctx.stroke();
    }
    for (let i = 0; i < 24; i++) { // meridian ticks around the dial
      const a = (i / 24) * Math.PI * 2;
      const r1 = ph * 0.455; const r2 = ph * (i % 6 === 0 ? 0.5 : 0.478);
      line(ctx, pw / 2 + Math.cos(a) * r1, ph * 0.4 + Math.sin(a) * r1,
        pw / 2 + Math.cos(a) * r2, ph * 0.4 + Math.sin(a) * r2);
      ctx.strokeStyle = 'rgba(255,211,77,0.15)'; ctx.lineWidth = i % 6 === 0 ? 2.4 : 1.2; ctx.stroke();
    }
  }
  // Four arch niches with keystones and hanging bead strings.
  for (let i = 0; i < 4; i++) {
    const cx = pw * (0.135 + i * 0.243);
    const aw = 118; const top = 40;
    for (const [inset, alpha, lw] of [[0, 0.12, 2.4]]) {
      ctx.beginPath();
      ctx.moveTo(cx - aw / 2 + inset, horizon);
      ctx.lineTo(cx - aw / 2 + inset, top + aw / 2);
      ctx.arc(cx, top + aw / 2, aw / 2 - inset, Math.PI, 0);
      ctx.lineTo(cx + aw / 2 - inset, horizon);
      ctx.strokeStyle = hsl(def.hues[i % def.hues.length], 58, 70, alpha);
      ctx.lineWidth = lw; ctx.stroke();
    }
    poly(ctx, [[cx, top - 4], [cx + 8, top + 7], [cx, top + 18], [cx - 8, top + 7]]);
    ctx.fillStyle = 'rgba(255,211,77,0.35)'; ctx.fill();
    line(ctx, cx, top + 16, cx, top + 52);
    ctx.strokeStyle = 'rgba(255,246,224,0.18)'; ctx.lineWidth = 1.2; ctx.stroke();
    for (let b = 0; b < 2; b++) {
      circ(ctx, cx, top + 26 + b * 13, 3.6 - b * 0.5);
      ctx.fillStyle = hsl(def.hues[(i + b + 1) % def.hues.length], 85, 64, 0.5); ctx.fill();
    }
    // Tiny in-world plaque under alternate arches, same words both panels.
    if (i !== 2) continue;
    ctx.save(); ctx.translate(cx, horizon - 14); ctx.scale(46, 46);
    tagLabel(ctx, def.labels[i % def.labels.length], 0);
    ctx.restore();
  }
  // Garland swags across the top: string, pennants and gold beads.
  for (let s = 0; s < 2; s++) {
    const x0 = s * pw / 2; const x1 = (s + 1) * pw / 2;
    ctx.beginPath(); ctx.moveTo(x0, 4);
    ctx.quadraticCurveTo((x0 + x1) / 2, 62, x1, 4);
    ctx.strokeStyle = 'rgba(255,246,224,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const gx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * (x0 + x1) / 2 + t * t * x1;
      const gy = (1 - t) * (1 - t) * 4 + 2 * (1 - t) * t * 62 + t * t * 4;
      if (i % 2) {
        poly(ctx, [[gx - 6, gy], [gx + 6, gy], [gx, gy + 13]]);
        ctx.fillStyle = hsl(def.hues[(i + s * 2) % def.hues.length], 62, 56, 0.5); ctx.fill();
      } else {
        circ(ctx, gx, gy + 5, 3.2); ctx.fillStyle = 'rgba(255,211,77,0.65)'; ctx.fill();
      }
    }
  }

  // Textured ground: gradient, plank seams, grain speckle, scattered glints.
  const gy = ph * 0.70;
  const ground = ctx.createLinearGradient(0, gy, 0, ph);
  ground.addColorStop(0, def.ground2); ground.addColorStop(1, def.ground);
  ctx.fillStyle = ground; ctx.fillRect(0, gy, pw, ph - gy);
  ctx.strokeStyle = 'rgba(0,0,0,0.055)'; ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) { line(ctx, 0, gy + i * (ph - gy) / 5, pw, gy + i * (ph - gy) / 5); ctx.stroke(); }
  for (let x = 20; x < pw; x += 96) { line(ctx, x + rng() * 10, gy, x - 30 + rng() * 10, ph); ctx.stroke(); }
  // Diamond floor tiles + a warm pool of light under the hero, so the ground
  // band is patterned floor, never a flat strip.
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col < 11; col++) {
      const cx = col * 64 + (row % 2 ? 32 : 0) + 32;
      const cy = gy + 14 + row * ((ph - gy) / 4);
      poly(ctx, [[cx, cy - 11], [cx + 30, cy], [cx, cy + 11], [cx - 30, cy]]);
      ctx.fillStyle = hsl(def.hues[(row + col + 12) % def.hues.length], 48, 52, 0.028);
      ctx.fill();
    }
  }
  const pool = ctx.createRadialGradient(pw / 2, ph * 0.86, 10, pw / 2, ph * 0.86, pw * 0.42);
  pool.addColorStop(0, 'rgba(255,214,120,0.26)'); pool.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = pool; ctx.fillRect(0, gy, pw, ph - gy);
  ell(ctx, pw / 2, ph * 0.88, pw * 0.3, ph * 0.075);
  ctx.strokeStyle = 'rgba(255,211,77,0.2)'; ctx.lineWidth = 2.5; ctx.stroke();
  ell(ctx, pw / 2, ph * 0.88, pw * 0.22, ph * 0.052);
  ctx.strokeStyle = 'rgba(255,211,77,0.12)'; ctx.lineWidth = 2; ctx.stroke();
  speckle(ctx, rng, 0, gy, pw, ph - gy, 8, ['#000000', '#ffffff', def.accent], 1.8, 0.1);
  ctx.strokeStyle = def.accent; ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
  line(ctx, 0, gy, pw, gy); ctx.stroke(); ctx.globalAlpha = 1;

  // Vignette to seat the layers.
  const vig = ctx.createRadialGradient(pw / 2, ph / 2, ph * 0.42, pw / 2, ph / 2, pw * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(8,4,18,0.42)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, pw, ph);

  backdropCache.set(scene.index, cv);
  return cv;
}

// ---------- object painters (local space: -0.5..0.5, hue = object colour) ----------
// Shared parts first: shaded orb, gear, tag. Three values everywhere:
// shadow (l-16), body (l), highlight (l+18), plus a gold rim arc.
function orbBody(ctx, hue, r = 0.36, sat = 74, light = 56) {
  circ(ctx, 0, 0, r); fillStroke(ctx, hsl(hue, sat, light));
  ctx.save(); circ(ctx, 0, 0, r - 0.02); ctx.clip();
  ell(ctx, r * 0.42, r * 0.5, r * 0.85, r * 0.7); ctx.fillStyle = hsl(hue, sat, light - 17, 0.85); ctx.fill();
  ell(ctx, -r * 0.38, -r * 0.42, r * 0.52, r * 0.34, -0.6); ctx.fillStyle = hsl(hue, sat - 8, light + 20, 0.9); ctx.fill();
  ctx.strokeStyle = hsl(hue, sat, light - 24, 0.3); ctx.lineWidth = 0.035;
  ell(ctx, 0, 0, r * 0.98, r * 0.30); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, r - 0.015, Math.PI * 0.95, Math.PI * 1.55);
  ctx.strokeStyle = 'rgba(255,217,138,0.95)'; ctx.lineWidth = 0.05; ctx.stroke();
}
function gearShape(ctx, hue, r = 0.38, teeth = 7, sat = 62, light = 52) {
  ctx.save();
  for (let i = 0; i < teeth; i++) {
    ctx.save(); ctx.rotate((i / teeth) * Math.PI * 2);
    rr(ctx, -0.075, -r - 0.085, 0.15, 0.17, 0.03); fillStroke(ctx, hsl(hue, sat, light - 6), 0.035);
    ctx.restore();
  }
  circ(ctx, 0, 0, r); fillStroke(ctx, hsl(hue, sat, light));
  circ(ctx, 0, 0, r * 0.68); ctx.fillStyle = hsl(hue, sat, light - 14); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    circ(ctx, Math.cos(a) * r * 0.47, Math.sin(a) * r * 0.47, r * 0.14);
    ctx.fillStyle = hsl(hue, sat, light + 16); ctx.fill(); ctx.stroke();
  }
  circ(ctx, 0, 0, r * 0.24); fillStroke(ctx, hsl(hue, sat, light + 22), 0.035);
  ctx.beginPath(); ctx.arc(0, 0, r - 0.02, Math.PI * 0.9, Math.PI * 1.5);
  ctx.strokeStyle = 'rgba(255,217,138,0.9)'; ctx.lineWidth = 0.045; ctx.stroke();
  ctx.restore();
}
function tagLabel(ctx, label, y = 0.46) {
  if (!label) return;
  ctx.font = `800 0.13px ${SANS}`;
  const w = ctx.measureText(label).width + 0.12;
  rr(ctx, -w / 2, y - 0.085, w, 0.17, 0.05);
  ctx.fillStyle = 'rgba(22,15,36,0.88)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 0.022; ctx.stroke();
  ctx.fillStyle = CREAM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, y + 0.008);
}
function rivets(ctx, pts, r = 0.028) {
  for (const [x, y] of pts) {
    circ(ctx, x, y, r); ctx.fillStyle = '#ffe9b0'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.016; ctx.stroke();
  }
}

const PAINTERS = {
  planet(ctx, o, phase) { orbBody(ctx, o.hue, 0.34); ell(ctx, 0, 0.05, 0.52, 0.13, -0.32); ctx.strokeStyle = hsl(o.hue + 40, 85, 68); ctx.lineWidth = 0.055; ctx.stroke();  },
  orb(ctx, o) { orbBody(ctx, o.hue, 0.33); circ(ctx, -0.1, -0.12, 0.07); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill(); },
  star(ctx, o, phase) {
    ctx.save(); ctx.rotate(Math.sin(phase + o.bob) * 0.2);
    poly(ctx, Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 0.19 : 0.44;
      return [Math.cos(a) * r, Math.sin(a) * r];
    }));
    fillStroke(ctx, hsl(o.hue, 92, 60));
    circ(ctx, 0, 0, 0.13); fillStroke(ctx, hsl(o.hue, 95, 74), 0.03);
    ctx.restore();
  },
  gear(ctx, o, phase) { ctx.save(); ctx.rotate(phase * 0.5 + o.bob); gearShape(ctx, o.hue); ctx.restore(); },
  gauge(ctx, o, phase) {
    circ(ctx, 0, 0, 0.4); fillStroke(ctx, hsl(o.hue, 58, 46));
    circ(ctx, 0, 0, 0.32); fillStroke(ctx, '#fff3d6', 0.03);
    for (let i = 0; i <= 6; i++) { const a = Math.PI * 0.75 + i * Math.PI / 4; line(ctx, Math.cos(a) * 0.24, Math.sin(a) * 0.24, Math.cos(a) * 0.30, Math.sin(a) * 0.30); ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke(); }
    const na = Math.PI * 0.75 + (0.5 + 0.5 * Math.sin(phase * 1.3 + o.bob)) * Math.PI * 1.5;
    line(ctx, 0, 0, Math.cos(na) * 0.26, Math.sin(na) * 0.26); ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 0.045; ctx.stroke();
    circ(ctx, 0, 0, 0.055); fillStroke(ctx, GOLD, 0.025);
  },
  key(ctx, o) {
    ctx.save(); ctx.rotate(-0.5);
    circ(ctx, -0.24, 0, 0.2); ctx.strokeStyle = hsl(o.hue, 80, 58); ctx.lineWidth = 0.11; ctx.stroke();
    circ(ctx, -0.24, 0, 0.2); ctx.strokeStyle = INK; ctx.lineWidth = 0.02; ctx.stroke();
    rr(ctx, -0.08, -0.05, 0.52, 0.1, 0.04); fillStroke(ctx, hsl(o.hue, 80, 58), 0.03);
    rr(ctx, 0.26, 0.04, 0.09, 0.17, 0.02); fillStroke(ctx, hsl(o.hue, 80, 48), 0.03);
    rr(ctx, 0.4, 0.04, 0.09, 0.24, 0.02); fillStroke(ctx, hsl(o.hue, 80, 64), 0.03);
    circ(ctx, -0.24, 0, 0.07); fillStroke(ctx, hsl(o.hue, 85, 72), 0.025);
    ctx.restore();
  },
  crystal(ctx, o, phase) {
    const sway = Math.sin(phase * 1.1 + o.bob) * 0.04;
    poly(ctx, [[-0.3, 0.42], [-0.16, -0.1], [0, -0.46 + sway], [0.14, -0.06], [0.3, 0.42]]);
    fillStroke(ctx, hsl(o.hue, 82, 62));
    poly(ctx, [[0, -0.46 + sway], [0.14, -0.06], [0.05, 0.42], [-0.08, 0.42], [-0.16, -0.1]]);
    ctx.fillStyle = hsl(o.hue, 88, 76, 0.85); ctx.fill();
    poly(ctx, [[-0.3, 0.42], [-0.16, -0.1], [-0.08, 0.42]]); ctx.fillStyle = hsl(o.hue, 82, 44, 0.9); ctx.fill();
    line(ctx, -0.16, -0.1, 0.14, -0.06); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.03; ctx.stroke();
    circ(ctx, 0.02, -0.2, 0.045); ctx.fillStyle = '#fff'; ctx.fill();
  },
  comet(ctx, o, phase) {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(0.12, -0.05 + i * 0.05);
      ctx.quadraticCurveTo(-0.2, -0.18 + i * 0.1, -0.52, -0.34 + i * 0.16 + Math.sin(phase * 2 + i) * 0.03);
      ctx.strokeStyle = hsl(o.hue, 90, 66 - i * 7, 0.75); ctx.lineWidth = 0.07 - i * 0.012; ctx.stroke();
    }
    orbBody(ctx, o.hue, 0.24, 86, 66);
  },
  telescope(ctx, o) {
    ctx.save(); ctx.rotate(-0.62);
    rr(ctx, -0.46, -0.11, 0.72, 0.22, 0.06); fillStroke(ctx, hsl(o.hue, 64, 50));
    rr(ctx, 0.2, -0.14, 0.24, 0.28, 0.05); fillStroke(ctx, hsl(o.hue, 70, 64), 0.035);
    rr(ctx, -0.52, -0.07, 0.1, 0.14, 0.03); fillStroke(ctx, GOLD, 0.03);
    for (const x of [-0.05]) { rr(ctx, x, -0.13, 0.05, 0.26, 0.02); ctx.fillStyle = hsl(o.hue, 70, 34); ctx.fill(); }
    ctx.restore();
    line(ctx, -0.05, 0.16, -0.3, 0.48); line(ctx, -0.05, 0.16, 0.22, 0.48); line(ctx, -0.05, 0.16, -0.02, 0.48);
    ctx.strokeStyle = hsl(o.hue, 40, 30); ctx.lineWidth = 0.055; ctx.stroke();
    circ(ctx, -0.05, 0.16, 0.07); fillStroke(ctx, GOLD, 0.03);
  },
  puppet(ctx, o, phase) {
    const sway = Math.sin(phase * 1.6 + o.bob) * 0.06;
    ctx.strokeStyle = 'rgba(255,246,224,0.4)'; ctx.lineWidth = 0.018;
    line(ctx, -0.3, -0.52, -0.34, 0.02); ctx.stroke(); line(ctx, 0.3, -0.52, 0.34, 0.02); ctx.stroke();
    line(ctx, 0, -0.52, sway, -0.3); ctx.stroke();
    poly(ctx, [[-0.2 + sway, 0.44], [-0.13 + sway, -0.02], [0.13 + sway, -0.02], [0.2 + sway, 0.44]]);
    fillStroke(ctx, hsl(o.hue, 78, 52));
    for (let i = 0; i < 3; i++) { circ(ctx, sway, 0.08 + i * 0.13, 0.035); ctx.fillStyle = GOLD; ctx.fill(); }
    line(ctx, -0.12 + sway, 0.02, -0.36, 0.16); line(ctx, 0.12 + sway, 0.02, 0.36, -0.06);
    ctx.strokeStyle = hsl(o.hue, 78, 40); ctx.lineWidth = 0.075; ctx.stroke();
    circ(ctx, -0.37, 0.17, 0.055); circ(ctx, 0.37, -0.07, 0.055); ctx.fillStyle = '#ffd9b3'; ctx.fill();
    circ(ctx, sway, -0.2, 0.17); fillStroke(ctx, '#ffd9b3', 0.035);
    poly(ctx, [[-0.18 + sway, -0.3], [sway, -0.52], [0.18 + sway, -0.3]]); fillStroke(ctx, hsl(o.hue + 50, 85, 55), 0.03);
    circ(ctx, sway - 0.06, -0.21, 0.025); circ(ctx, sway + 0.06, -0.21, 0.025); ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(sway, -0.16, 0.06, 0.15, Math.PI - 0.15); ctx.strokeStyle = '#c9184a'; ctx.lineWidth = 0.028; ctx.stroke();
  },
  mask(ctx, o) {
    ell(ctx, 0, 0, 0.3, 0.42); fillStroke(ctx, hsl(o.hue, 70, 88));
    ell(ctx, 0, 0.05, 0.24, 0.35); ctx.fillStyle = hsl(o.hue, 65, 74, 0.7); ctx.fill();
    ell(ctx, -0.12, -0.08, 0.075, 0.045, -0.3); ell(ctx, 0.12, -0.08, 0.075, 0.045, 0.3);
    ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0.1, 0.14, 0.2, Math.PI - 0.2); ctx.strokeStyle = '#c9184a'; ctx.lineWidth = 0.045; ctx.stroke();
    circ(ctx, -0.2, 0.06, 0.05); circ(ctx, 0.2, 0.06, 0.05); ctx.fillStyle = 'rgba(255,122,160,0.75)'; ctx.fill();
    for (let i = -2; i <= 2; i++) { circ(ctx, i * 0.11, -0.4 - Math.abs(i) * -0.02, 0.035); ctx.fillStyle = GOLD; ctx.fill(); }
  },
  fish(ctx, o, phase) {
    const wig = Math.sin(phase * 3 + o.bob) * 0.05;
    poly(ctx, [[0.28, 0], [0.5, -0.24 + wig], [0.5, 0.24 + wig]]); fillStroke(ctx, hsl(o.hue, 82, 48));
    ell(ctx, -0.02, 0, 0.36, 0.22); fillStroke(ctx, hsl(o.hue, 84, 58));
    ctx.save(); ell(ctx, -0.02, 0, 0.35, 0.21); ctx.clip();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = hsl(o.hue + 60, 85, 62, 0.8); ctx.fillRect(-0.16 + i * 0.16, -0.24, 0.07, 0.48); }
    ell(ctx, -0.05, 0.13, 0.3, 0.12); ctx.fillStyle = hsl(o.hue, 84, 40, 0.75); ctx.fill();
    ctx.restore();
    poly(ctx, [[-0.05, -0.18], [0.08, -0.36], [0.16, -0.16]]); fillStroke(ctx, hsl(o.hue + 60, 85, 55), 0.03);
    circ(ctx, -0.24, -0.05, 0.05); ctx.fillStyle = '#fff'; ctx.fill(); circ(ctx, -0.25, -0.05, 0.026); ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(-0.3, 0.05, 0.05, -0.6, 1.2); ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke();
  },
  pipe(ctx, o, phase) {
    rr(ctx, -0.16, -0.46, 0.32, 0.72, 0.05); fillStroke(ctx, hsl(o.hue, 52, 48));
    rr(ctx, -0.22, -0.5, 0.44, 0.13, 0.04); fillStroke(ctx, hsl(o.hue, 58, 62), 0.035);
    rr(ctx, -0.22, 0.12, 0.44, 0.13, 0.04); fillStroke(ctx, hsl(o.hue, 58, 36), 0.035);
    rr(ctx, -0.08, -0.34, 0.09, 0.56, 0.04); ctx.fillStyle = hsl(o.hue, 60, 72, 0.8); ctx.fill();
    rivets(ctx, [[-0.15, -0.44], [0.15, -0.44], [-0.15, 0.18], [0.15, 0.18]]);
    for (let i = 0; i < 3; i++) {
      const by = -0.58 - ((phase * 0.24 + i * 0.33 + o.bob) % 1) * 0.3;
      circ(ctx, Math.sin(phase * 2 + i * 2) * 0.07, by, 0.045 + i * 0.012);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.022; ctx.stroke();
    }
    ctx.save(); ctx.translate(0, 0.38); ctx.scale(0.62, 0.62); gearShape(ctx, o.hue + 40, 0.3, 8); ctx.restore();
  },
  plant(ctx, o, phase) {
    poly(ctx, [[-0.24, 0.14], [0.24, 0.14], [0.17, 0.46], [-0.17, 0.46]]); fillStroke(ctx, hsl(o.hue + 90, 62, 44));
    rr(ctx, -0.28, 0.05, 0.56, 0.13, 0.04); fillStroke(ctx, hsl(o.hue + 90, 66, 56), 0.035);
    for (let i = -2; i <= 2; i++) {
      const sway = Math.sin(phase * 1.4 + o.bob + i) * 0.04;
      ctx.beginPath(); ctx.moveTo(0, 0.08);
      ctx.quadraticCurveTo(i * 0.13, -0.16, i * 0.19 + sway, -0.34 - (2 - Math.abs(i)) * 0.07);
      ctx.strokeStyle = hsl(130, 62, 36); ctx.lineWidth = 0.045; ctx.stroke();
      ell(ctx, i * 0.19 + sway, -0.38 - (2 - Math.abs(i)) * 0.07, 0.1, 0.055, i * 0.5);
      fillStroke(ctx, hsl(o.hue, 76, 54 + i * 4), 0.03);
    }
    circ(ctx, 0, -0.3, 0.075); fillStroke(ctx, hsl(o.hue + 140, 90, 66), 0.03);
    circ(ctx, 0, -0.3, 0.032); ctx.fillStyle = GOLD; ctx.fill();
  },
  clock(ctx, o, phase) {
    rr(ctx, -0.3, -0.46, 0.6, 0.92, 0.16); fillStroke(ctx, hsl(o.hue, 56, 38));
    rr(ctx, -0.23, -0.39, 0.46, 0.78, 0.12); ctx.fillStyle = hsl(o.hue, 60, 50); ctx.fill();
    circ(ctx, 0, -0.18, 0.2); fillStroke(ctx, '#fff3d6', 0.035);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; circ(ctx, Math.cos(a) * 0.155, -0.18 + Math.sin(a) * 0.155, 0.016); ctx.fillStyle = INK; ctx.fill(); }
    const ha = -Math.PI / 2 + (phase / PHASE_LOOP) * Math.PI * 2;
    line(ctx, 0, -0.18, Math.cos(ha) * 0.16, -0.18 + Math.sin(ha) * 0.16);
    ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 0.032; ctx.stroke();
    line(ctx, 0, -0.18, 0.09, -0.26); ctx.strokeStyle = INK; ctx.lineWidth = 0.04; ctx.stroke();
    const swing = Math.sin(phase * Math.PI) * 0.3;
    line(ctx, 0, 0.06, Math.sin(swing) * 0.3, 0.06 + Math.cos(swing) * 0.3);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 0.03; ctx.stroke();
    circ(ctx, Math.sin(swing) * 0.3, 0.06 + Math.cos(swing) * 0.3, 0.075); fillStroke(ctx, GOLD, 0.03);
    rivets(ctx, [[-0.24, -0.4], [0.24, -0.4], [-0.24, 0.4], [0.24, 0.4]]);
  },
  teapot(ctx, o, phase) {
    ell(ctx, 0, 0.08, 0.34, 0.27); fillStroke(ctx, hsl(o.hue, 72, 54));
    ctx.save(); ell(ctx, 0, 0.08, 0.33, 0.26); ctx.clip();
    ell(ctx, 0.1, 0.24, 0.3, 0.16); ctx.fillStyle = hsl(o.hue, 72, 38, 0.85); ctx.fill();
    for (let i = 0; i < 5; i++) { circ(ctx, -0.2 + i * 0.1, 0.02 + (i % 2) * 0.12, 0.035); ctx.fillStyle = 'rgba(255,246,224,0.85)'; ctx.fill(); }
    ctx.restore();
    poly(ctx, [[-0.3, -0.02], [-0.52, -0.22], [-0.44, 0.06], [-0.28, 0.14]]); fillStroke(ctx, hsl(o.hue, 72, 46), 0.035);
    ctx.beginPath(); ctx.arc(0.36, 0.06, 0.16, -1.2, 1.2); ctx.strokeStyle = hsl(o.hue, 72, 40); ctx.lineWidth = 0.07; ctx.stroke();
    ell(ctx, 0, -0.18, 0.17, 0.07); fillStroke(ctx, hsl(o.hue, 76, 66), 0.03);
    circ(ctx, 0, -0.27, 0.055); fillStroke(ctx, GOLD, 0.025);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(-0.46, -0.28);
    ctx.quadraticCurveTo(-0.4 + Math.sin(phase * 2.4) * 0.04, -0.42, -0.48, -0.54); ctx.stroke();
  },
  book(ctx, o) {
    ctx.save(); ctx.rotate(o.rot * 2);
    rr(ctx, -0.26, -0.4, 0.52, 0.8, 0.05); fillStroke(ctx, hsl(o.hue, 68, 46));
    rr(ctx, -0.19, -0.34, 0.4, 0.68, 0.03); ctx.fillStyle = hsl(o.hue, 72, 58); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 0.028; ctx.stroke();
    rr(ctx, -0.26, -0.4, 0.09, 0.8, 0.04); ctx.fillStyle = hsl(o.hue, 68, 32); ctx.fill();
    circ(ctx, 0.04, -0.14, 0.11); ctx.strokeStyle = GOLD; ctx.lineWidth = 0.032; ctx.stroke();
    line(ctx, -0.08, 0.08, 0.16, 0.08); line(ctx, -0.08, 0.18, 0.16, 0.18);
    ctx.strokeStyle = 'rgba(255,246,224,0.85)'; ctx.lineWidth = 0.032; ctx.stroke();
    poly(ctx, [[0.12, 0.4], [0.12, 0.2], [0.18, 0.27], [0.24, 0.2], [0.24, 0.4]]);
    fillStroke(ctx, '#e4572e', 0.025);
    ctx.restore();
  },
  crate(ctx, o) {
    rr(ctx, -0.38, -0.3, 0.76, 0.66, 0.04); fillStroke(ctx, hsl(o.hue, 58, 46));
    for (let i = 0; i < 3; i++) { rr(ctx, -0.38, -0.3 + i * 0.22, 0.76, 0.17, 0.03); ctx.fillStyle = hsl(o.hue, 58, 40 + i * 7); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke(); }
    line(ctx, -0.38, -0.3, 0.38, 0.36); line(ctx, 0.38, -0.3, -0.38, 0.36);
    ctx.strokeStyle = hsl(o.hue, 58, 30); ctx.lineWidth = 0.05; ctx.stroke();
    for (let i = -1; i <= 1; i++) { circ(ctx, i * 0.2, -0.4, 0.11); fillStroke(ctx, hsl(o.hue + 120 + i * 30, 85, 58), 0.03); }
    rivets(ctx, [[-0.32, -0.24], [0.32, -0.24], [-0.32, 0.3], [0.32, 0.3]]);
  },
  kite(ctx, o, phase) {
    const sway = Math.sin(phase * 1.8 + o.bob) * 0.08;
    ctx.save(); ctx.rotate(sway);
    poly(ctx, [[0, -0.46], [0.3, -0.05], [0, 0.36], [-0.3, -0.05]]); fillStroke(ctx, hsl(o.hue, 86, 58));
    poly(ctx, [[0, -0.46], [0.3, -0.05], [0, -0.05]]); ctx.fillStyle = hsl(o.hue + 70, 88, 62); ctx.fill();
    poly(ctx, [[0, 0.36], [-0.3, -0.05], [0, -0.05]]); ctx.fillStyle = hsl(o.hue + 150, 85, 55); ctx.fill();
    line(ctx, 0, -0.46, 0, 0.36); line(ctx, -0.3, -0.05, 0.3, -0.05);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(0, 0.36);
    ctx.quadraticCurveTo(0.14 + sway, 0.52, -0.05, 0.66);
    ctx.strokeStyle = 'rgba(255,246,224,0.9)'; ctx.lineWidth = 0.025; ctx.stroke();
    for (let i = 0; i < 3; i++) { poly(ctx, [[0.05 - i * 0.05, 0.44 + i * 0.09], [0.17 - i * 0.05, 0.48 + i * 0.09], [0.05 - i * 0.05, 0.52 + i * 0.09]]); fillStroke(ctx, hsl(o.hue + i * 70, 88, 60), 0.02); }
  },
  balloon(ctx, o, phase) {
    const bob = Math.sin(phase * 1.2 + o.bob) * 0.03;
    ctx.save(); ctx.translate(0, bob);
    ell(ctx, 0, -0.14, 0.34, 0.4); fillStroke(ctx, hsl(o.hue, 84, 56));
    ctx.save(); ell(ctx, 0, -0.14, 0.33, 0.39); ctx.clip();
    for (let i = -2; i <= 2; i++) { ctx.fillStyle = hsl(o.hue + (i % 2 ? 60 : 0), 84, 48 + Math.abs(i) * 6, 0.85); ctx.fillRect(i * 0.14 - 0.07, -0.56, 0.14, 0.86); }
    ell(ctx, -0.14, -0.34, 0.13, 0.2, -0.4); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
    ctx.restore();
    line(ctx, -0.16, 0.22, -0.1, 0.38); line(ctx, 0.16, 0.22, 0.1, 0.38);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke();
    rr(ctx, -0.14, 0.36, 0.28, 0.18, 0.03); fillStroke(ctx, hsl(28, 58, 42), 0.03);
    ctx.restore();
  },
  boat(ctx, o, phase) {
    const bob = Math.sin(phase * 1.5 + o.bob) * 0.025;
    ctx.save(); ctx.translate(0, bob); ctx.rotate(Math.sin(phase * 1.5 + o.bob) * 0.04);
    poly(ctx, [[-0.46, 0.12], [0.46, 0.12], [0.32, 0.4], [-0.3, 0.4]]); fillStroke(ctx, hsl(o.hue, 66, 44));
    rr(ctx, -0.46, 0.04, 0.92, 0.1, 0.03); fillStroke(ctx, hsl(o.hue, 70, 58), 0.03);
    line(ctx, 0, 0.04, 0, -0.5); ctx.strokeStyle = hsl(28, 50, 30); ctx.lineWidth = 0.045; ctx.stroke();
    poly(ctx, [[0.03, -0.48], [0.03, -0.02], [0.34, -0.02]]); fillStroke(ctx, '#fff3d6', 0.03);
    poly(ctx, [[-0.03, -0.4], [-0.03, -0.02], [-0.28, -0.02]]); fillStroke(ctx, hsl(o.hue + 140, 82, 58), 0.03);
    poly(ctx, [[0, -0.5], [0.18, -0.44], [0, -0.38]]); fillStroke(ctx, '#e4572e', 0.02);
    for (let i = -1; i <= 1; i++) { circ(ctx, i * 0.22, 0.25, 0.045); fillStroke(ctx, GOLD, 0.025); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(144,241,239,0.8)'; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.arc(-0.2, 0.48, 0.16, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(0.18, 0.5, 0.2, Math.PI, 0); ctx.stroke();
  },
  moth(ctx, o, phase) {
    const flap = 0.55 + Math.abs(Math.sin(phase * 6 + o.bob)) * 0.45;
    for (const s of [-1, 1]) {
      ell(ctx, s * 0.24 * flap, -0.1, 0.26, 0.15, s * -0.55); fillStroke(ctx, hsl(o.hue, 84, 64), 0.03);
      ell(ctx, s * 0.2 * flap, 0.14, 0.19, 0.12, s * 0.5); fillStroke(ctx, hsl(o.hue + 60, 84, 56), 0.03);
      circ(ctx, s * 0.28 * flap, -0.12, 0.055); ctx.fillStyle = INK; ctx.fill();
      circ(ctx, s * 0.28 * flap, -0.12, 0.025); ctx.fillStyle = GOLD; ctx.fill();
    }
    ell(ctx, 0, 0, 0.075, 0.3); fillStroke(ctx, hsl(o.hue, 60, 32), 0.03);
    circ(ctx, 0, -0.3, 0.085); fillStroke(ctx, hsl(o.hue, 60, 40), 0.03);
    ctx.beginPath(); ctx.moveTo(-0.03, -0.36); ctx.quadraticCurveTo(-0.2, -0.52, -0.3, -0.46);
    ctx.moveTo(0.03, -0.36); ctx.quadraticCurveTo(0.2, -0.52, 0.3, -0.46);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke();
  },
  bell(ctx, o, phase) {
    const swing = Math.sin(phase * Math.PI * 0.9 + o.bob) * 0.14;
    ctx.save(); ctx.rotate(swing);
    rr(ctx, -0.3, -0.5, 0.6, 0.09, 0.03); fillStroke(ctx, hsl(28, 52, 34), 0.03);
    ctx.beginPath();
    ctx.moveTo(-0.1, -0.41); ctx.quadraticCurveTo(-0.3, -0.3, -0.3, 0.05);
    ctx.quadraticCurveTo(-0.3, 0.24, -0.42, 0.32); ctx.lineTo(0.42, 0.32);
    ctx.quadraticCurveTo(0.3, 0.24, 0.3, 0.05); ctx.quadraticCurveTo(0.3, -0.3, 0.1, -0.41);
    ctx.closePath(); fillStroke(ctx, hsl(o.hue, 78, 52));
    ctx.save(); ctx.clip();
    ell(ctx, -0.16, -0.1, 0.12, 0.34, 0.25); ctx.fillStyle = hsl(o.hue, 85, 72, 0.85); ctx.fill();
    ell(ctx, 0.2, 0.05, 0.14, 0.3, -0.2); ctx.fillStyle = hsl(o.hue, 78, 34, 0.85); ctx.fill();
    ctx.fillStyle = hsl(o.hue, 80, 40); ctx.fillRect(-0.44, 0.16, 0.88, 0.07);
    ctx.restore();
    circ(ctx, 0, 0.42, 0.085); fillStroke(ctx, hsl(o.hue, 80, 40), 0.03);
    ctx.restore();
  },
};

// ---------- hero machines (one per scene, big and bright) ----------
Object.assign(PAINTERS, {
  orrery(ctx, o, phase, def) {
    // Brass base table with carved edge, central column, three tilted orbit rings,
    // planets riding the phase, a red second hand sweeping the dial behind.
    ell(ctx, 0, 0.44, 0.52, 0.1); fillStroke(ctx, hsl(32, 62, 34), 0.03);
    ell(ctx, 0, 0.4, 0.52, 0.1); fillStroke(ctx, hsl(36, 72, 48), 0.03);
    for (let i = -4; i <= 4; i++) { circ(ctx, i * 0.11, 0.42, 0.022); ctx.fillStyle = GOLD; ctx.fill(); }
    poly(ctx, [[-0.07, 0.4], [0.07, 0.4], [0.035, 0.02], [-0.035, 0.02]]); fillStroke(ctx, hsl(36, 70, 52), 0.03);
    ctx.save(); ctx.translate(0, 0.02); ctx.scale(0.5, 0.5); gearShape(ctx, 42, 0.34, 10, 78, 52); ctx.restore();
    for (let ring = 0; ring < 3; ring++) {
      const r = 0.24 + ring * 0.13;
      ell(ctx, 0, -0.12, r, r * 0.42, -0.18 + ring * 0.1);
      ctx.strokeStyle = hsl(42, 85, 62 - ring * 6); ctx.lineWidth = 0.028; ctx.stroke();
      const a = (phase / PHASE_LOOP) * Math.PI * 2 * (ring % 2 ? -1 : 1) * (1 + ring * 0.35) + ring * 2.1;
      const px = Math.cos(a) * r; const py = -0.12 + Math.sin(a) * r * 0.42;
      ctx.save(); ctx.translate(px, py); ctx.scale(0.17 - ring * 0.02, 0.17 - ring * 0.02);
      orbBody(ctx, def.hues[(ring + 1) % def.hues.length], 0.42, 84, 60);
      ctx.restore();
      line(ctx, 0, -0.12, px, py); ctx.strokeStyle = 'rgba(255,211,77,0.5)'; ctx.lineWidth = 0.016; ctx.stroke();
    }
    ctx.save(); ctx.translate(0, -0.12); ctx.scale(0.34, 0.34); orbBody(ctx, 42, 0.44, 92, 62); ctx.restore();
    for (let i = 0; i < 0; i++) {
      const a = (i / 8) * Math.PI * 2 + phase * 0.4;
      poly(ctx, [[Math.cos(a) * 0.15, -0.12 + Math.sin(a) * 0.15],
        [Math.cos(a + 0.16) * 0.2, -0.12 + Math.sin(a + 0.16) * 0.2],
        [Math.cos(a - 0.16) * 0.2, -0.12 + Math.sin(a - 0.16) * 0.2]]);
      ctx.fillStyle = 'rgba(255,170,60,0.85)'; ctx.fill();
    }
  },
  puppetKing(ctx, o, phase, def) {
    ctx.save(); ctx.scale(1.15, 1.15); PAINTERS.puppet(ctx, { ...o, hue: 345 }, phase); ctx.restore();
    poly(ctx, [[-0.2, -0.62], [-0.14, -0.44], [-0.05, -0.58], [0, -0.42], [0.06, -0.58], [0.15, -0.44], [0.2, -0.62], [0.17, -0.36], [-0.17, -0.36]]);
    fillStroke(ctx, GOLD, 0.03);
    circ(ctx, 0, -0.48, 0.04); ctx.fillStyle = '#e4572e'; ctx.fill();
    ell(ctx, 0, 0.5, 0.4, 0.07); fillStroke(ctx, hsl(345, 70, 30), 0.025);
  },
  submarine(ctx, o, phase, def) {
    const bob = Math.sin(phase * 1.1) * 0.02;
    ctx.save(); ctx.translate(0, bob);
    ell(ctx, 0, 0.08, 0.52, 0.24); fillStroke(ctx, hsl(190, 72, 44));
    ctx.save(); ell(ctx, 0, 0.08, 0.51, 0.23); ctx.clip();
    ell(ctx, 0.05, 0.24, 0.5, 0.16); ctx.fillStyle = hsl(190, 72, 30, 0.9); ctx.fill();
    ell(ctx, -0.12, -0.06, 0.4, 0.13, -0.15); ctx.fillStyle = hsl(190, 80, 62, 0.85); ctx.fill();
    for (let x = -0.44; x < 0.5; x += 0.11) { line(ctx, x, -0.18, x, 0.34); ctx.strokeStyle = 'rgba(10,30,40,0.4)'; ctx.lineWidth = 0.02; ctx.stroke(); }
    ctx.restore();
    rr(ctx, -0.16, -0.3, 0.3, 0.2, 0.06); fillStroke(ctx, hsl(190, 72, 52), 0.03);
    rr(ctx, 0.02, -0.46, 0.07, 0.2, 0.03); fillStroke(ctx, hsl(190, 60, 36), 0.025);
    rr(ctx, 0.02, -0.5, 0.2, 0.07, 0.03); fillStroke(ctx, hsl(190, 60, 46), 0.025);
    circ(ctx, 0.19, -0.465, 0.045); fillStroke(ctx, '#b8f7ff', 0.025);
    for (let i = 0; i < 4; i++) {
      circ(ctx, -0.32 + i * 0.2, 0.08, 0.062); fillStroke(ctx, GOLD, 0.028);
      circ(ctx, -0.32 + i * 0.2, 0.08, 0.042); ctx.fillStyle = '#caf0f8'; ctx.fill();
      circ(ctx, -0.335 + i * 0.2, 0.065, 0.016); ctx.fillStyle = '#fff'; ctx.fill();
    }
    poly(ctx, [[0.48, 0.0], [0.62, -0.2], [0.62, 0.3]]); fillStroke(ctx, hsl(16, 85, 55), 0.03);
    ctx.save(); ctx.translate(0.56, 0.06); ctx.rotate(phase * 2.4);
    for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i * Math.PI * 2 / 3); ell(ctx, 0, -0.13, 0.045, 0.13); fillStroke(ctx, GOLD, 0.022); ctx.restore(); }
    ctx.restore();
    ctx.restore();
  },
  cometTree(ctx, o, phase, def) {
    poly(ctx, [[-0.09, 0.48], [-0.04, 0.02], [0.04, 0.02], [0.1, 0.48]]); fillStroke(ctx, hsl(265, 45, 30), 0.03);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      const len = 0.34 - Math.abs(i - 3) * 0.035;
      const sway = Math.sin(phase * 1.3 + i) * 0.03;
      ctx.beginPath(); ctx.moveTo(0, 0.06);
      ctx.quadraticCurveTo(Math.cos(a) * len * 0.6, 0.06 + Math.sin(a) * len * 0.6,
        Math.cos(a) * len + sway, 0.06 + Math.sin(a) * len);
      ctx.strokeStyle = hsl(265, 50, 36); ctx.lineWidth = 0.045; ctx.stroke();
      ctx.save(); ctx.translate(Math.cos(a) * len + sway, 0.06 + Math.sin(a) * len); ctx.scale(0.2, 0.2);
      PAINTERS.comet(ctx, { hue: def.hues[i % def.hues.length], bob: i }, phase);
      ctx.restore();
    }
    ctx.save(); ctx.translate(0, -0.34); ctx.scale(0.42, 0.42); orbBody(ctx, 315, 0.44, 88, 66); ctx.restore();
  },
  bookTower(ctx, o, phase, def) {
    for (let i = 0; i < 5; i++) {
      ctx.save(); ctx.translate((i % 2 ? 0.03 : -0.03), 0.34 - i * 0.17); ctx.rotate((i % 2 ? 1 : -1) * 0.05);
      rr(ctx, -0.34 + i * 0.02, -0.085, 0.68 - i * 0.04, 0.17, 0.035);
      fillStroke(ctx, hsl(def.hues[i % def.hues.length], 68, 44 + i * 4), 0.03);
      rr(ctx, -0.34 + i * 0.02, -0.085, 0.1, 0.17, 0.03); ctx.fillStyle = 'rgba(255,246,224,0.9)'; ctx.fill();
      line(ctx, -0.14, 0, 0.24 - i * 0.02, 0); ctx.strokeStyle = GOLD; ctx.lineWidth = 0.03; ctx.stroke();
      ctx.restore();
    }
    ctx.save(); ctx.translate(0, -0.52); ctx.scale(0.34, 0.34);
    ctx.rotate(phase * 0.4); gearShape(ctx, 42, 0.4, 9, 80, 54); ctx.restore();
  },
  stall(ctx, o, phase, def) {
    rr(ctx, -0.44, 0.08, 0.88, 0.34, 0.04); fillStroke(ctx, hsl(24, 58, 40), 0.03);
    for (let i = 0; i < 4; i++) { rr(ctx, -0.44 + i * 0.22, 0.08, 0.2, 0.34, 0.03); ctx.fillStyle = hsl(24, 58, 36 + i * 5); ctx.fill(); }
    line(ctx, -0.4, 0.08, -0.4, -0.34); line(ctx, 0.4, 0.08, 0.4, -0.34);
    ctx.strokeStyle = hsl(24, 50, 28); ctx.lineWidth = 0.05; ctx.stroke();
    for (let i = 0; i < 6; i++) {
      poly(ctx, [[-0.52 + i * 0.175, -0.3], [-0.43 + i * 0.175, -0.52], [-0.345 + i * 0.175, -0.3]]);
      fillStroke(ctx, hsl(i % 2 ? 350 : 42, 86, 56), 0.025);
    }
    rr(ctx, -0.52, -0.32, 1.04, 0.07, 0.03); fillStroke(ctx, hsl(350, 80, 46), 0.025);
    for (let i = 0; i < 5; i++) { circ(ctx, -0.32 + i * 0.16, -0.02, 0.07); fillStroke(ctx, hsl(def.hues[i % def.hues.length], 86, 58), 0.028); }
    circ(ctx, -0.3, 0.46, 0.09); circ(ctx, 0.3, 0.46, 0.09);
    fillStroke(ctx, hsl(24, 45, 26), 0.03);
  },
  tower(ctx, o, phase, def) {
    poly(ctx, [[-0.2, 0.5], [-0.13, -0.3], [0.13, -0.3], [0.2, 0.5]]); fillStroke(ctx, hsl(210, 45, 62), 0.03);
    ctx.save(); poly(ctx, [[-0.2, 0.5], [-0.13, -0.3], [0.13, -0.3], [0.2, 0.5]]); ctx.clip();
    for (let i = 0; i < 4; i++) { ctx.fillStyle = hsl(i % 2 ? 350 : 210, 70, 52); ctx.fillRect(-0.22, -0.28 + i * 0.2, 0.44, 0.1); }
    ctx.restore();
    rr(ctx, -0.17, -0.44, 0.34, 0.16, 0.04); fillStroke(ctx, hsl(42, 85, 58), 0.03);
    circ(ctx, 0, -0.36, 0.07); ctx.fillStyle = '#fff7cc'; ctx.fill();
    poly(ctx, [[-0.2, -0.44], [0, -0.62], [0.2, -0.44]]); fillStroke(ctx, hsl(350, 75, 44), 0.03);
    const sweep = Math.sin(phase * 0.9) * 0.7;
    ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = '#ffe9b0';
    poly(ctx, [[0, -0.36], [Math.cos(sweep) * 0.85, -0.36 + Math.sin(sweep) * 0.4],
      [Math.cos(sweep + 0.3) * 0.85, -0.36 + Math.sin(sweep + 0.3) * 0.4]]);
    ctx.fill(); ctx.restore();
    rr(ctx, -0.07, 0.3, 0.14, 0.2, 0.05); fillStroke(ctx, hsl(210, 50, 30), 0.025);
  },
  domePlant(ctx, o, phase, def) {
    ctx.beginPath(); ctx.arc(0, 0.34, 0.48, Math.PI, 0);
    ctx.fillStyle = 'rgba(167,243,208,0.22)'; ctx.fill();
    ctx.strokeStyle = hsl(150, 60, 72); ctx.lineWidth = 0.035; ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.ellipse(0, 0.34, Math.abs(i) * 0.16 + 0.02, 0.48, 0, Math.PI, 0);
      ctx.strokeStyle = 'rgba(167,243,208,0.55)'; ctx.lineWidth = 0.022; ctx.stroke();
    }
    ctx.save(); ctx.translate(0, 0.06); ctx.scale(1.25, 1.25);
    PAINTERS.plant(ctx, { hue: 340, bob: 1 }, phase); ctx.restore();
    rr(ctx, -0.52, 0.34, 1.04, 0.09, 0.03); fillStroke(ctx, hsl(150, 45, 32), 0.03);
  },
  airship(ctx, o, phase, def) {
    const bob = Math.sin(phase * 1.0) * 0.025;
    ctx.save(); ctx.translate(0, bob);
    ell(ctx, 0, -0.16, 0.54, 0.27); fillStroke(ctx, hsl(280, 72, 56));
    ctx.save(); ell(ctx, 0, -0.16, 0.53, 0.26); ctx.clip();
    for (let i = -3; i <= 3; i++) { ctx.fillStyle = hsl(i % 2 ? 42 : 280, 80, 50 + Math.abs(i) * 4, 0.85); ctx.fillRect(i * 0.16 - 0.08, -0.46, 0.16, 0.62); }
    ell(ctx, -0.16, -0.3, 0.34, 0.12, -0.2); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
    ctx.restore();
    poly(ctx, [[0.48, -0.16], [0.66, -0.38], [0.64, -0.1]]); fillStroke(ctx, hsl(16, 88, 56), 0.03);
    poly(ctx, [[0.48, -0.1], [0.64, 0.12], [0.44, 0.04]]); fillStroke(ctx, hsl(16, 88, 48), 0.03);
    line(ctx, -0.3, 0.06, -0.24, 0.24); line(ctx, 0.3, 0.06, 0.24, 0.24);
    ctx.strokeStyle = INK; ctx.lineWidth = 0.028; ctx.stroke();
    rr(ctx, -0.3, 0.22, 0.6, 0.17, 0.06); fillStroke(ctx, hsl(28, 60, 40), 0.03);
    for (let i = 0; i < 4; i++) { circ(ctx, -0.2 + i * 0.135, 0.3, 0.04); ctx.fillStyle = '#ffe9b0'; ctx.fill(); }
    ctx.save(); ctx.translate(0.38, 0.3); ctx.rotate(phase * 3);
    for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i * Math.PI * 2 / 3); ell(ctx, 0, -0.09, 0.032, 0.09); fillStroke(ctx, GOLD, 0.02); ctx.restore(); }
    ctx.restore();
    ctx.restore();
  },
});
// Scenes whose hero reuses a prop painter at grand scale.
PAINTERS.clockHero = PAINTERS.clock;
const HERO_SCALE = { clock: 1.5, balloon: 1.45, bell: 1.5, orrery: 1.22, puppetKing: 1.12, submarine: 1.18, cometTree: 1.12, bookTower: 1.12, stall: 1.18, tower: 1.18, domePlant: 1.12, airship: 1.12 };

// ---------- the thief: focal silhouette climbing the hero, reaching for the second hand ----------
// Drawn identically in both panels (he is the constant; his edits are the differences).
function paintThief(ctx, x, y, h, phase) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(h, h);
  const reach = Math.sin(phase * 0.8) * 0.02;
  // Warm halo so the focal silhouette lifts off any backdrop.
  const halo = ctx.createRadialGradient(0, -0.62, 0.08, 0, -0.62, 0.68);
  halo.addColorStop(0, 'rgba(255,205,100,0.24)');
  halo.addColorStop(1, 'rgba(255,205,100,0)');
  circ(ctx, 0, -0.62, 0.68); ctx.fillStyle = halo; ctx.fill();
  // Contact shadow + coat tails.
  ell(ctx, 0.02, 0.02, 0.3, 0.055); ctx.fillStyle = 'rgba(8,4,18,0.5)'; ctx.fill();
  poly(ctx, [[-0.1, -0.52], [-0.34, -0.06], [-0.16, -0.02], [-0.02, -0.34]]);
  fillStroke(ctx, '#2f1d4d', 0.03);
  poly(ctx, [[0.02, -0.5], [-0.16, -0.04], [0.02, -0.02], [0.08, -0.32]]);
  fillStroke(ctx, '#4a3178', 0.03);
  // Bent legs + boots (climbing pose).
  poly(ctx, [[-0.06, -0.5], [0.1, -0.3], [0.16, -0.05], [0.05, -0.03], [-0.03, -0.26], [-0.14, -0.44]]);
  fillStroke(ctx, '#271842', 0.03);
  poly(ctx, [[-0.12, -0.48], [-0.3, -0.34], [-0.26, -0.16], [-0.16, -0.18], [-0.14, -0.3], [-0.02, -0.4]]);
  fillStroke(ctx, '#2f1d4d', 0.03);
  poly(ctx, [[0.04, -0.05], [0.24, -0.03], [0.25, 0.02], [0.03, 0.02]]); fillStroke(ctx, '#120a20', 0.025);
  poly(ctx, [[-0.28, -0.18], [-0.1, -0.15], [-0.1, -0.1], [-0.29, -0.12]]); fillStroke(ctx, '#120a20', 0.025);
  // Torso: three-value coat, brass buttons, belt with stolen gears.
  poly(ctx, [[-0.14, -0.88], [0.1, -0.92], [0.14, -0.48], [-0.1, -0.46]]);
  fillStroke(ctx, '#573a80', 0.032);
  poly(ctx, [[0.02, -0.9], [0.1, -0.92], [0.14, -0.48], [0.05, -0.47]]);
  ctx.fillStyle = '#6f4da3'; ctx.fill();
  for (let i = 0; i < 3; i++) { circ(ctx, 0.0, -0.8 + i * 0.13, 0.024); ctx.fillStyle = GOLD; ctx.fill(); }
  rr(ctx, -0.12, -0.52, 0.27, 0.07, 0.02); fillStroke(ctx, '#17102a', 0.025);
  ctx.save(); ctx.translate(-0.16, -0.42); ctx.scale(0.16, 0.16); gearShape(ctx, 42, 0.4, 8, 82, 56); ctx.restore();
  // Sack of stolen seconds over the back shoulder.
  ell(ctx, -0.23, -0.7, 0.13, 0.17, 0.4); fillStroke(ctx, '#5b3a1e', 0.032);
  ell(ctx, -0.3, -0.8, 0.09, 0.12, 0.4); ctx.fillStyle = '#7a4f27'; ctx.fill();
  ctx.save(); ctx.translate(-0.24, -0.66); ctx.scale(0.2, 0.2); gearShape(ctx, 190, 0.36, 8, 70, 58); ctx.restore();
  // Left arm braced on the ring; right arm stretched to the second hand.
  poly(ctx, [[-0.12, -0.84], [-0.34, -0.6], [-0.28, -0.54], [-0.06, -0.74]]);
  fillStroke(ctx, '#37235c', 0.03);
  circ(ctx, -0.32, -0.56, 0.05); fillStroke(ctx, '#ffd9b3', 0.025);
  poly(ctx, [[0.06, -0.9], [0.34 + reach, -1.22], [0.42 + reach, -1.16], [0.14, -0.8]]);
  fillStroke(ctx, '#4a3178', 0.032);
  // Glove fingers closing on the hand.
  circ(ctx, 0.42 + reach, -1.2, 0.055); fillStroke(ctx, '#ffd9b3', 0.025);
  for (let i = 0; i < 3; i++) {
    line(ctx, 0.44 + reach, -1.23, 0.52 + reach, -1.3 + i * 0.055);
    ctx.strokeStyle = '#ffd9b3'; ctx.lineWidth = 0.032; ctx.stroke();
  }
  // Head: cap, mask stripe, grin; red scarf in two thin streamers trailing
  // down-left (the warm accent) — tapered, never a horizontal plank.
  const wave = Math.sin(phase * 2.2) * 0.025;
  ctx.beginPath(); ctx.moveTo(-0.05, -0.95);
  ctx.quadraticCurveTo(-0.3, -0.94 + wave, -0.53, -0.76 + wave);
  ctx.quadraticCurveTo(-0.3, -0.82 + wave, -0.07, -0.87); ctx.closePath();
  fillStroke(ctx, '#d62828', 0.026);
  ctx.beginPath(); ctx.moveTo(-0.06, -0.88);
  ctx.quadraticCurveTo(-0.25, -0.83 - wave, -0.41, -0.68 - wave);
  ctx.quadraticCurveTo(-0.22, -0.75 - wave, -0.05, -0.81); ctx.closePath();
  fillStroke(ctx, '#a81c1c', 0.024);
  circ(ctx, 0.0, -1.02, 0.13); fillStroke(ctx, '#ffd9b3', 0.03);
  rr(ctx, -0.13, -1.09, 0.27, 0.075, 0.035); fillStroke(ctx, '#17102a', 0.022);
  circ(ctx, 0.045, -1.055, 0.026); circ(ctx, -0.055, -1.055, 0.026);
  ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.arc(0.01, -0.96, 0.055, 0.15, Math.PI - 0.4);
  ctx.strokeStyle = '#8a4b2a'; ctx.lineWidth = 0.026; ctx.stroke();
  poly(ctx, [[-0.15, -1.1], [0.15, -1.1], [0.1, -1.24], [-0.08, -1.24]]);
  fillStroke(ctx, '#2f1d4d', 0.028);
  rr(ctx, -0.155, -1.13, 0.33, 0.045, 0.02); fillStroke(ctx, '#402a66', 0.022);
  circ(ctx, 0.02, -1.26, 0.035); fillStroke(ctx, GOLD, 0.02);
  // Gold rim light: reaching arm, coat edge, hat, scarf and boot — one hot
  // contour so he reads at thumbnail size against either panel.
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0.12, -0.9);
  ctx.quadraticCurveTo(0.3 + reach, -1.08, 0.44 + reach, -1.2);
  ctx.strokeStyle = 'rgba(255,211,77,1)'; ctx.lineWidth = 0.045; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.13, -0.88); ctx.quadraticCurveTo(0.17, -0.66, 0.13, -0.47);
  ctx.strokeStyle = 'rgba(255,211,77,0.95)'; ctx.lineWidth = 0.04; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -1.02, 0.135, -0.9, 0.7);
  ctx.strokeStyle = 'rgba(255,211,77,0.95)'; ctx.lineWidth = 0.035; ctx.stroke();
  line(ctx, -0.155, -1.095, 0.175, -1.095);
  ctx.strokeStyle = 'rgba(255,211,77,0.9)'; ctx.lineWidth = 0.03; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-0.07, -0.94);
  ctx.quadraticCurveTo(-0.3, -0.93 + wave, -0.52, -0.77 + wave);
  ctx.strokeStyle = 'rgba(255,170,90,0.85)'; ctx.lineWidth = 0.032; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-0.13, -0.86); ctx.quadraticCurveTo(-0.16, -0.64, -0.11, -0.47);
  ctx.strokeStyle = 'rgba(255,211,77,0.45)'; ctx.lineWidth = 0.028; ctx.stroke();
  line(ctx, 0.05, -0.045, 0.24, -0.03);
  ctx.strokeStyle = 'rgba(255,211,77,0.8)'; ctx.lineWidth = 0.028; ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
}

// The giant dial behind the hero: tick ring + red second hand sweeping with phase.
// The thief's glove tracks its tip — title, hook and focal in one image.
function paintDial(ctx, cx, cy, r, phase) {
  circ(ctx, cx, cy, r);
  ctx.fillStyle = 'rgba(22,15,36,0.28)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.4)'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    line(ctx, cx + Math.cos(a) * r * (big ? 0.74 : 0.8), cy + Math.sin(a) * r * (big ? 0.74 : 0.8),
      cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
    ctx.strokeStyle = big ? GOLD : 'rgba(255,246,224,0.55)';
    ctx.lineWidth = big ? 3.4 : 1.6; ctx.stroke();
    
  }
  const ha = -Math.PI / 2 + (phase / PHASE_LOOP) * Math.PI * 2;
  line(ctx, cx - Math.cos(ha) * r * 0.18, cy - Math.sin(ha) * r * 0.18,
    cx + Math.cos(ha) * r * 0.92, cy + Math.sin(ha) * r * 0.92);
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 6; ctx.stroke();
  line(ctx, cx, cy, cx + Math.cos(ha) * r * 0.92, cy + Math.sin(ha) * r * 0.92);
  ctx.strokeStyle = '#ff8a5c'; ctx.lineWidth = 2.5; ctx.stroke();
  circ(ctx, cx + Math.cos(ha) * r * 0.92, cy + Math.sin(ha) * r * 0.92, 8);
  fillStroke(ctx, '#e4572e', 0.2);
  circ(ctx, cx, cy, 10); fillStroke(ctx, GOLD, 0.25);
}

// ---------- one panel (offscreen 2x) ----------
const panelCanvas = { L: null, R: null };
function getPanelCanvas(side) {
  if (!panelCanvas[side]) {
    const cv = document.createElement('canvas');
    cv.width = LAYOUT.panelL.w * 2; cv.height = LAYOUT.panelL.h * 2;
    panelCanvas[side] = cv;
  }
  return panelCanvas[side];
}

function paintObjectAt(ctx, obj, nx, ny, scene, phase, opts = {}) {
  const pw = LAYOUT.panelL.w; const ph = LAYOUT.panelL.h;
  const size = obj.s * pw * (obj.hero ? (HERO_SCALE[obj.kind] || 1) : 1);
  ctx.save();
  ctx.translate(nx * pw, ny * ph);
  // Contact shadow under every object.
  ell(ctx, 0, size * 0.44, size * 0.42, size * 0.1);
  ctx.fillStyle = 'rgba(8,4,18,0.4)'; ctx.fill();
  ctx.rotate(obj.rot || 0);
  ctx.scale(size, size);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  const view = opts.hue !== undefined ? { ...obj, hue: opts.hue } : obj;
  (PAINTERS[obj.kind] || PAINTERS.orb)(ctx, view, phase, scene.def);
  ctx.restore();
  if (obj.label && !obj.hero) {
    ctx.save();
    ctx.translate(nx * pw, ny * ph);
    ctx.scale(size, size);
    tagLabel(ctx, obj.label, 0.58);
    ctx.restore();
  }
}

// Ghost outline: the same silhouette barely there — pale wash, faint body,
// dashed luminous ring — "it exists at another second", never a solid object.
function paintGhost(ctx, obj, nx, ny, scene, phase, color = '#ffe9b0') {
  const pw = LAYOUT.panelL.w; const ph = LAYOUT.panelL.h;
  const size = obj.s * pw;
  const base = ctx.globalAlpha; // the faint right-panel variant multiplies through
  ctx.save();
  ctx.translate(nx * pw, ny * ph);
  const wash = ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, size * 0.62);
  wash.addColorStop(0, 'rgba(255,240,200,0.22)');
  wash.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.globalAlpha = base;
  circ(ctx, 0, 0, size * 0.62); ctx.fillStyle = wash; ctx.fill();
  ctx.globalAlpha = base * 0.15;
  ctx.scale(size, size);
  (PAINTERS[obj.kind] || PAINTERS.orb)(ctx, obj, phase, scene.def);
  ctx.restore();
  ctx.save();
  ctx.translate(nx * pw, ny * ph);
  ctx.globalAlpha = base * 0.95;
  ctx.setLineDash([8, 6]);
  circ(ctx, 0, 0, size * 0.54);
  ctx.strokeStyle = color; ctx.lineWidth = 3.8; ctx.stroke();
  ctx.globalAlpha = base * 0.45;
  ctx.setLineDash([3, 7]);
  circ(ctx, 0, 0, size * 0.42);
  ctx.lineWidth = 1.8; ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = base * 0.9;
  for (let i = 0; i < 4; i++) { // clock ticks on the ring: absent, but timed
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    line(ctx, Math.cos(a) * size * 0.58, Math.sin(a) * size * 0.58,
      Math.cos(a) * size * 0.68, Math.sin(a) * size * 0.68);
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.stroke();
  }
  ctx.restore();
}

function paintTrail(ctx, state, diff, side) {
  // Ghost trail + arrowhead: orbit direction readable in a still frame.
  const pw = LAYOUT.panelL.w; const ph = LAYOUT.panelL.h;
  const pts = [];
  for (let k = 5; k >= 0; k--) {
    const p = diffAnchor(diff, state.phase - k * 0.34, side);
    pts.push([p.x * pw, p.y * ph]);
  }
  for (let i = 0; i < pts.length; i++) {
    ctx.globalAlpha = 0.16 + (i / pts.length) * 0.55;
    circ(ctx, pts[i][0], pts[i][1], 3.6 + i * 1.15);
    ctx.fillStyle = side === 'L' ? '#6ee7ff' : '#ff7ad9'; ctx.fill();
  }
  ctx.globalAlpha = 1;
  const [x1, y1] = pts[pts.length - 2]; const [x2, y2] = pts[pts.length - 1];
  const a = Math.atan2(y2 - y1, x2 - x1);
  poly(ctx, [[x2 + Math.cos(a) * 27, y2 + Math.sin(a) * 27],
    [x2 + Math.cos(a + 2.5) * 18, y2 + Math.sin(a + 2.5) * 18],
    [x2 + Math.cos(a - 2.5) * 18, y2 + Math.sin(a - 2.5) * 18]]);
  fillStroke(ctx, side === 'L' ? '#6ee7ff' : '#ff7ad9', 0.14);
  if (side === 'R' && diff.found) {
    const label = 'ORBITS BACKWARD';
    ctx.font = `800 14px ${SANS}`;
    const w = ctx.measureText(label).width + 24;
    const tx = Math.min(Math.max(x2 - w - 8, 6), pw - w - 6);
    const ty = Math.min(Math.max(y2 + 54, 6), ph - 40);
    pill(ctx, tx, ty, w, 28, 'rgba(22,15,36,0.94)', '#ff7ad9', 2);
    text(ctx, label, tx + w / 2, ty + 15, 14, '#ff7ad9', 'center');
  }
}

function renderPanel(state, side) {
  const cv = getPanelCanvas(side);
  const ctx = cv.getContext('2d');
  const pw = LAYOUT.panelL.w; const ph = LAYOUT.panelL.h;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.drawImage(backdrop(state.scene), 0, 0, pw, ph);
  const { scene, phase } = state;
  paintDial(ctx, pw * 0.5, ph * 0.40, ph * 0.40, phase);

  const diffByTarget = new Map(scene.diffs.map((d) => [d.target.id, d]));
  const swappedPartner = new Map();
  for (const d of scene.diffs) if (d.category === 'swapped') swappedPartner.set(d.partner.id, d);

  const drawList = [];
  for (const obj of scene.objects) {
    const diff = diffByTarget.get(obj.id);
    if (side === 'R' && diff) {
      if (diff.category === 'missing') {
        if (diff.found) drawList.push({ ghost: obj, diff });
        continue;
      }
      if (diff.category === 'phase') {
        const fade = phaseFade(diff, phase);
        if (fade <= 0.02) { drawList.push({ ghost: obj, diff, faint: true }); continue; }
        drawList.push({ obj, diff, alpha: 0.25 + fade * 0.75 });
        continue;
      }
      if (diff.category === 'color') { drawList.push({ obj, diff, hue: obj.hue + diff.hueShift }); continue; }
      if (diff.category === 'swapped') {
        const p = objectPos(diff.partner, phase, side, null);
        drawList.push({ obj, diff, at: p });
        continue;
      }
      drawList.push({ obj, diff });
      continue;
    }
    if (side === 'L' && diff && diff.category === 'phase') {
      drawList.push({ ghost: obj, diff }); // exists only on the right, only then
      continue;
    }
    if (side === 'R' && swappedPartner.has(obj.id)) {
      const d = swappedPartner.get(obj.id);
      drawList.push({ obj, diff: d, at: objectPos(d.target, phase, side, null) });
      continue;
    }
    drawList.push({ obj, diff: diff || null });
  }
  if (side === 'R') {
    for (const d of scene.diffs) {
      if (d.category === 'added') drawList.push({ obj: d.extra, diff: d });
    }
  }
  drawList.sort((a, b) => {
    const ya = (a.at ? a.at.y : (a.obj || a.ghost).y);
    const yb = (b.at ? b.at.y : (b.obj || b.ghost).y);
    return ya - yb;
  });
  for (const item of drawList) {
    if (item.ghost) {
      const p = objectPos(item.ghost, phase, side, item.diff);
      ctx.save();
      if (item.faint) ctx.globalAlpha = 0.55;
      paintGhost(ctx, item.ghost, p.x, p.y, scene, phase,
        item.diff.category === 'phase' ? '#ffe9b0' : '#ff8a5c');
      ctx.restore();
      continue;
    }
    const p = item.at || objectPos(item.obj, phase, side, item.diff);
    paintObjectAt(ctx, item.obj, p.x, p.y, scene, phase, { alpha: item.alpha, hue: item.hue });
  }

  // Orbit trails with opposing arrows (the tell, visible frozen).
  for (const diff of scene.diffs) {
    if (diff.category === 'orbit') paintTrail(ctx, state, diff, side);
  }

  // The thief climbs the hero in both pictures, glove on the second hand.
  // 1.25x the first build, feet low and left so his scarf clears the swapped
  // star (shot 1) and his glove clears the phase gauge; markers draw over him.
  paintThief(ctx, pw * 0.23, ph * 0.94, ph * 0.585, phase);

  // Ambient particles, a pure function of phase (deterministic in shot mode).
  const prng = rngFrom(555 + scene.index * 31);
  for (let i = 0; i < 5; i++) {
    const bx = prng(); const by = prng(); const sp = 0.5 + prng();
    const x = ((bx + phase * 0.008 * sp) % 1) * pw;
    const y = ((by + Math.sin(phase * sp + i) * 0.012 + 1) % 1) * ph;
    ctx.globalAlpha = 0.1 + 0.2 * Math.abs(Math.sin(phase * 1.7 + i * 1.3));
    circ(ctx, x, y, 1.4 + (i % 3));
    ctx.fillStyle = i % 4 ? '#ffe9b0' : scene.def.accent2; ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Hint quadrant.
  if (state.hint && state.clock < state.hint.until) {
    const qx = (state.hint.quadrant % 2) * pw / 2;
    const qy = Math.floor(state.hint.quadrant / 2) * ph / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(255,211,77,0.08)';
    ctx.fillRect(qx, qy, pw / 2, ph / 2);
    ctx.setLineDash([22, 14]);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5;
    ctx.strokeRect(qx + 4, qy + 4, pw / 2 - 8, ph / 2 - 8);
    ctx.restore();
    const labelY = qy === 0 ? qy + 46 : qy + 12;
    pill(ctx, qx + 14, labelY, 196, 30, 'rgba(22,15,36,0.92)');
    text(ctx, `HINT QUADRANT -150`, qx + 112, labelY + 16, 16, GOLD, 'center');
  }

  // Found markers: thick gold rings, readable at 300px (diameter 76 stage px).
  for (const diff of scene.diffs) {
    if (!diff.found) continue;
    const p = diffAnchor(diff, phase, side);
    const x = p.x * pw; const y = p.y * ph;
    ctx.save();
    ctx.shadowColor = GOLD; ctx.shadowBlur = 18;
    circ(ctx, x, y, 45);
    ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.stroke();
    circ(ctx, x, y, 45);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 10; ctx.stroke();
    ctx.restore();
    circ(ctx, x + 32, y - 32, 16);
    fillStroke(ctx, GOLD, 0.18);
    ctx.beginPath();
    ctx.moveTo(x + 24, y - 32); ctx.lineTo(x + 30, y - 25); ctx.lineTo(x + 41, y - 40);
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
    if (diff.category === 'phase') {
      const label = `PHASE-ONLY · MELTS ${((diff.window.start + diff.window.len) % 12).toFixed(1)}s`;
      ctx.font = `800 16px ${SANS}`;
      const w = ctx.measureText(label).width + 30;
      const tx = Math.min(Math.max(x - w / 2, 6), pw - w - 6);
      const ty = y - 84 < 6 ? y + 48 : y - 84;
      pill(ctx, tx, ty, w, 32, 'rgba(22,15,36,0.94)');
      circ(ctx, tx + 17, ty + 16, 8);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
      line(ctx, tx + 17, ty + 16, tx + 17, ty + 10);
      line(ctx, tx + 17, ty + 16, tx + 22, ty + 18);
      ctx.stroke();
      text(ctx, label, tx + w / 2 + 8, ty + 17, 16, GOLD, 'center');
      line(ctx, x, y - 45, x, ty + 32);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }

  // Wrong-click ripples and floating score.
  for (const r of state.ripples) {
    if (r.side !== side) continue;
    const age = state.clock - r.at;
    const x = r.x * pw; const y = r.y * ph;
    ctx.globalAlpha = Math.max(0, 1 - age);
    circ(ctx, x, y, 14 + age * 42);
    ctx.strokeStyle = '#ff5c5c'; ctx.lineWidth = 4; ctx.stroke();
    line(ctx, x - 12, y - 12, x + 12, y + 12); line(ctx, x + 12, y - 12, x - 12, y + 12);
    ctx.lineWidth = 5; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const f of state.floaters) {
    if (f.side !== side) continue;
    const age = state.clock - f.at;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.6);
    shadowText(ctx, f.text, f.x * pw, f.y * ph - age * 34, 30, f.color, 'center');
    ctx.globalAlpha = 1;
  }
  return cv;
}

// ---------- HUD ----------
function panelFrame(ctx, rect, label, accent) {
  rr(ctx, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, 14);
  ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
  rr(ctx, rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2, 12);
  ctx.strokeStyle = 'rgba(10,6,20,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = `700 16px ${SANS}`;
  const lw = ctx.measureText(label).width + 36;
  pill(ctx, rect.x + 12, rect.y + 10, lw, 30, 'rgba(22,15,36,0.9)', accent, 2);
  text(ctx, label, rect.x + 12 + lw / 2, rect.y + 26, 16, CREAM, 'center');
}

function drawBanner(ctx, state) {
  const b = LAYOUT.banner;
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#2e2438'); grad.addColorStop(0.5, '#40304a'); grad.addColorStop(1, '#2e2438');
  ctx.fillStyle = grad; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = GOLD; ctx.fillRect(0, b.h - 3, W, 3);
  text(ctx, 'THE SECOND HAND', 18, 18, 19, GOLD, 'left', SERIF, 800);
  text(ctx, 'THIEF', 18, 41, 19, '#ff8a5c', 'left', SERIF, 800);
  shadowText(ctx, 'SOME DIFFERENCES EXIST ONLY AT ONE SECOND.', 640, 29, 27, CREAM, 'center');
  text(ctx, 'SCORE', 1036, 16, 13, '#cbb8ff', 'center');
  shadowText(ctx, fmtScore(state.score), 1036, 40, 27, GOLD, 'center');
  text(ctx, 'TIME', 1138, 16, 13, '#cbb8ff', 'center');
  shadowText(ctx, fmtTime(state.timer), 1138, 40, 27, state.timer < 20 ? '#ff5c5c' : CREAM, 'center');
  pill(ctx, 1196, 12, 70, 34, state.combo > 1 ? '#7a2c0e' : 'rgba(255,255,255,0.08)', '#ff8a5c', 2);
  text(ctx, `x${state.combo}`, 1231, 30, 22, '#ffb703', 'center', SERIF, 800);
}

function drawStrip(ctx, state) {
  const s = LAYOUT.strip;
  ctx.fillStyle = '#211a30'; ctx.fillRect(s.x, s.y, s.w, s.h);
  const found = foundCount(state);
  const left = state.scene.diffs.length - found;
  const counterA = `${found}/${state.scene.diffs.length} FOUND · `;
  shadowText(ctx, counterA, 18, s.y + 19, 30, GOLD, 'left');
  ctx.font = `800 30px ${SANS}`;
  shadowText(ctx, `${left} LEFT`, 18 + ctx.measureText(counterA).width, s.y + 19, 30, '#ff7a3c', 'left');
  text(ctx, '12 SCENES · 108 DIFFERENCES · 36 PHASE-ONLY · 6 MUTATIONS · 144 PHASE-STATES',
    652, s.y + 18, 16, '#9fe8ff', 'center');
  shadowText(ctx, `CAMPAIGN ${state.totalFound}/${TOTAL_DIFFS}`, 1262, s.y + 18, 20, '#9dff57', 'right');
}

function drawScrubber(ctx, state) {
  const r = LAYOUT.scrub;
  rr(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fillStyle = '#262038'; ctx.fill();
  ctx.strokeStyle = state.frozen ? '#6ee7ff' : GOLD; ctx.lineWidth = state.frozen ? 4 : 2.5; ctx.stroke();
  const trackX = r.x + 118; const trackW = r.w - 150;
  const trackY = r.y + 17;
  // Phase label, hero-sized.
  shadowText(ctx, `${state.phase.toFixed(1)}s`, r.x + 58, r.y + 20, 30, state.frozen ? '#6ee7ff' : GOLD, 'center');
  text(ctx, state.frozen ? 'FROZEN' : 'PHASE', r.x + 58, r.y + 42, 13, '#cbb8ff', 'center');
  // Existence windows of every phase difference, painted on the track.
  rr(ctx, trackX, trackY - 8, trackW, 16, 8);
  ctx.fillStyle = '#0d2b33'; ctx.fill();
  for (const diff of state.scene.diffs) {
    if (diff.category !== 'phase') continue;
    const { start, len } = diff.window;
    const segs = start + len <= PHASE_LOOP
      ? [[start, start + len]]
      : [[start, PHASE_LOOP], [0, start + len - PHASE_LOOP]];
    for (const [a, b] of segs) {
      const x1 = trackX + (a / PHASE_LOOP) * trackW;
      const x2 = trackX + (b / PHASE_LOOP) * trackW;
      rr(ctx, x1, trackY - 8, Math.max(6, x2 - x1), 16, 8);
      ctx.fillStyle = diff.found ? 'rgba(255,211,77,0.95)' : 'rgba(45,212,191,0.85)';
      ctx.fill();
    }
  }
  for (let i = 0; i <= 12; i++) {
    const x = trackX + (i / 12) * trackW;
    line(ctx, x, trackY + 10, x, trackY + (i % 3 === 0 ? 18 : 14));
    ctx.strokeStyle = 'rgba(255,246,224,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    if (i % 3 === 0) text(ctx, `${i}`, x, trackY + 27, 13, '#cbb8ff', 'center');
  }
  // Playhead: a red second hand with a glove-sized knob.
  const px = trackX + (state.phase / PHASE_LOOP) * trackW;
  line(ctx, px, r.y + 4, px, r.y + r.h - 4);
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 4; ctx.stroke();
  circ(ctx, px, trackY, 13); fillStroke(ctx, '#e4572e', 0.16);
  circ(ctx, px, trackY, 5); ctx.fillStyle = '#fff'; ctx.fill();
  // Existence readout: how many phase-only differences live right now, and the melt.
  const active = state.scene.diffs.filter((d) => d.category === 'phase' && phaseActive(d, state.phase));
  const melts = active.map((d) => meltsIn(d, state.phase)).filter((v) => v !== null);
  const nextMelt = melts.length ? Math.min(...melts) : null;
  const meltAt = nextMelt !== null ? (state.phase + nextMelt) % PHASE_LOOP : null;
  const label = active.length
    ? `${active.length} PHASE-ONLY EXIST NOW · MELTS AT ${meltAt.toFixed(1)}s`
    : 'NO PHASE-ONLY DIFFERENCE EXISTS NOW — SCRUB ◀ ▶';
  pill(ctx, trackX + trackW - 452, r.y + r.h - 24, 430, 24, 'rgba(22,15,36,0.92)', active.length ? GOLD : '#6ee7ff', 2);
  text(ctx, label, trackX + trackW - 237, r.y + r.h - 11, 15, active.length ? GOLD : '#9fe8ff', 'center');
}

function drawButtons(ctx, state) {
  for (const btn of BUTTONS) {
    const on = (btn.id === 'freeze' && state.frozen) || (btn.id === 'loupe' && state.loupe);
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fillStyle = on ? (btn.id === 'freeze' ? '#0e4d5c' : '#5c3a0e') : '#241436';
    ctx.fill();
    ctx.strokeStyle = on ? (btn.id === 'freeze' ? '#6ee7ff' : GOLD) : 'rgba(255,211,77,0.55)';
    ctx.lineWidth = on ? 4 : 2; ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + 17, 16, on ? '#fff' : CREAM, 'center');
    text(ctx, `[${btn.key}]`, btn.x + btn.w / 2, btn.y + 37, 13, '#cbb8ff', 'center');
    if (btn.id === 'freeze') {
      rr(ctx, btn.x + 10, btn.y + btn.h - 9, btn.w - 20, 5, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
      rr(ctx, btn.x + 10, btn.y + btn.h - 9, (btn.w - 20) * state.freezeEnergy / 100, 5, 2);
      ctx.fillStyle = state.freezeEnergy < 25 ? '#ff5c5c' : '#6ee7ff'; ctx.fill();
    }
  }
}

function drawPlan(ctx, state) {
  const r = LAYOUT.plan;
  rr(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fillStyle = '#262038'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const events = nextPhaseEvents(state.scene, state.phase);
  const active = activePhaseCount(state);
  const next = events[0]; const then = events[1];
  const fmtEv = (ev) => ev ? `${ev.at.toFixed(1)}s ${ev.kind === 'melts' ? 'ONE MELTS' : 'ONE APPEARS'}` : 'ALL CAUGHT';
  pill(ctx, r.x + 14, r.y + 12, 288, 36, state.frozen ? '#0e4d5c' : '#33204f', state.frozen ? '#6ee7ff' : GOLD, 2);
  text(ctx, state.frozen ? `NEXT MARK ${active} BEFORE MELT` : `NEXT FREEZE ${state.phase.toFixed(1)}s`,
    r.x + 158, r.y + 31, 17, '#fff', 'center');
  pill(ctx, r.x + 314, r.y + 12, 288, 36, '#33204f', '#c39bff', 2);
  text(ctx, `THEN ${fmtEv(then || next)}`, r.x + 458, r.y + 31, 17, '#e8ddff', 'center');
  const msg = state.message && state.clock < state.message.until
    ? state.message
    : { text: 'SCRUB THE PHASE · FREEZE THE SECOND · MARK WHAT ONLY EXISTS THEN', color: '#e8ddff' };
  text(ctx, msg.text, r.x + r.w / 2, r.y + 68, 16, msg.color, 'center');
  text(ctx, 'WRONG CLICK -3s · HINT -150 · SCRUB ANYTIME ◀ ▶',
    r.x + r.w / 2, r.y + 90, 13, '#9fe8ff', 'center');
}

function drawLegend(ctx, state) {
  const r = LAYOUT.legend;
  rr(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fillStyle = '#262038'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  CATEGORY_KEYS.forEach((key, i) => {
    const cat = CATEGORIES[key];
    const inScene = state.scene.diffs.filter((d) => d.category === key);
    const got = inScene.filter((d) => d.found).length;
    const x = r.x + 14 + (i % 3) * 200;
    const y = r.y + 10 + Math.floor(i / 3) * 27;
    circ(ctx, x + 9, y + 11, 8); ctx.fillStyle = cat.color; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `${cat.label} ${got}/${inScene.length}`, x + 24, y + 12, 15, CREAM, 'left');
  });
  // Scene chips (codex jump): cleared = green tick, current = gold.
  for (let i = 0; i < SCENES.length; i++) {
    const c = chipRect(i);
    rr(ctx, c.x, c.y, c.w, c.h, 7);
    ctx.fillStyle = i === state.sceneIndex ? '#7a2c0e' : state.cleared[i] ? '#14532d' : '#241436';
    ctx.fill();
    ctx.strokeStyle = i === state.sceneIndex ? GOLD : 'rgba(255,246,224,0.4)';
    ctx.lineWidth = i === state.sceneIndex ? 3 : 1.5; ctx.stroke();
    text(ctx, state.cleared[i] ? `${i + 1}✓` : `${i + 1}`, c.x + c.w / 2, c.y + c.h / 2 + 1, 15,
      i === state.sceneIndex ? '#fff' : CREAM, 'center');
  }
}

function drawControls(ctx) {
  const r = LAYOUT.controls;
  text(ctx, 'CLICK mark · ◀ ▶ scrub · F freeze · H hint · L loupe · C codex · P pause · R restart',
    r.x + r.w / 2, r.y + 15, 14, '#cbb8ff', 'center');
}

function drawLoupe(ctx, state, panels) {
  if (!state.loupe || !state.mouse.inside) return;
  const { panelL, panelR } = LAYOUT;
  const relX = state.mouse.x - (state.mouse.x < W / 2 ? panelL.x : panelR.x);
  const relY = state.mouse.y - panelL.y;
  if (relX < 0 || relX > panelL.w || relY < 0 || relY > panelL.h) return;
  const radius = 64; const zoom = 1.9;
  for (const [rect, cv] of [[panelL, panels.L], [panelR, panels.R]]) {
    const cx = rect.x + relX; const cy = rect.y + relY;
    ctx.save();
    circ(ctx, cx, cy, radius); ctx.clip();
    const srcW = (radius * 2 / zoom) * 2; const srcH = (radius * 2 / zoom) * 2;
    ctx.drawImage(cv, relX * 2 - srcW / 2, relY * 2 - srcH / 2, srcW, srcH,
      cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
    circ(ctx, cx, cy, radius);
    ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke();
    circ(ctx, cx, cy, radius);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.stroke();
    line(ctx, cx - 14, cy, cx + 14, cy); line(ctx, cx, cy - 14, cx, cy + 14);
    ctx.strokeStyle = 'rgba(255,211,77,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    pill(ctx, cx - 62, cy + radius - 14, 124, 26, 'rgba(22,15,36,0.92)');
    text(ctx, 'TWIN LOUPE x1.9', cx, cy + radius - 1, 13, GOLD, 'center');
  }
}

function drawPlay(ctx, state) {
  const panels = { L: renderPanel(state, 'L'), R: renderPanel(state, 'R') };
  ctx.drawImage(panels.L, LAYOUT.panelL.x, LAYOUT.panelL.y, LAYOUT.panelL.w, LAYOUT.panelL.h);
  ctx.drawImage(panels.R, LAYOUT.panelR.x, LAYOUT.panelR.y, LAYOUT.panelR.w, LAYOUT.panelR.h);
  desatWash(ctx, LAYOUT.panelL.x, LAYOUT.panelL.y, LAYOUT.panelL.w, LAYOUT.panelL.h, 0.14);
  desatWash(ctx, LAYOUT.panelR.x, LAYOUT.panelR.y, LAYOUT.panelR.w, LAYOUT.panelR.h, 0.14);
  panelFrame(ctx, LAYOUT.panelL, `${state.sceneIndex + 1}/12 ${state.scene.def.short} · THEN ${state.phase.toFixed(1)}s`, '#6ee7ff');
  panelFrame(ctx, LAYOUT.panelR, `NOW · THE THIEF'S EDIT`, '#ff7ad9');
  if (state.headline) {
    ctx.font = `800 24px ${SERIF}`;
    const w = Math.min(1120, ctx.measureText(state.headline).width + 56);
    pill(ctx, (W - w) / 2, 92, w, 40, 'rgba(22,15,36,0.94)', GOLD, 3);
    shadowText(ctx, state.headline, W / 2, 113, 23, GOLD, 'center');
  }
  drawLoupe(ctx, state, panels);
  // Absent phase ghosts get one timed label on the right picture: when it exists.
  for (const diff of state.scene.diffs) {
    if (diff.category !== 'phase' || diff.found || phaseActive(diff, state.phase)) continue;
    const p = diffAnchor(diff, state.phase, 'R');
    const x = LAYOUT.panelR.x + p.x * LAYOUT.panelR.w;
    const y = LAYOUT.panelR.y + p.y * LAYOUT.panelR.h;
    const label = `EXISTS AT ${diff.window.start.toFixed(1)}s`;
    ctx.font = `800 15px ${SANS}`;
    const w = ctx.measureText(label).width + 26;
    const tx = Math.min(Math.max(x - w / 2, LAYOUT.panelR.x + 6), LAYOUT.panelR.x + LAYOUT.panelR.w - w - 6);
    const ty = y + 52 > LAYOUT.panelR.y + LAYOUT.panelR.h - 40 ? y - 86 : y + 52;
    pill(ctx, tx, ty, w, 30, 'rgba(22,15,36,0.94)', '#ffe9b0', 2);
    text(ctx, label, tx + w / 2, ty + 16, 15, '#ffe9b0', 'center');
  }
  drawScrubber(ctx, state);
  drawButtons(ctx, state);
  drawPlan(ctx, state);
  drawLegend(ctx, state);
  drawControls(ctx);
  if (state.paused) overlayCard(ctx, 'PAUSED', ['The second hand waits for you.', 'P resume · R restart scene']);
  if (state.sceneOver === 'clear') {
    const last = state.sceneIndex === SCENES.length - 1;
    overlayCard(ctx, 'SCENE CLEAR', [
      `${state.scene.def.name} — all 9 differences caught.`,
      last ? 'ENTER see the campaign audit' : 'ENTER next scene · C codex',
    ]);
  }
  if (state.sceneOver === 'timeout') {
    overlayCard(ctx, 'TIME RAN OUT', [
      `${foundCount(state)}/9 caught in ${state.scene.def.name}. The thief keeps the rest.`,
      'ENTER retry scene · C codex',
    ]);
  }
}

function overlayCard(ctx, title, lines) {
  ctx.fillStyle = 'rgba(10,6,20,0.55)'; ctx.fillRect(0, 90, W, 480);
  rr(ctx, 390, 240, 500, 200, 18);
  ctx.fillStyle = '#262038'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  shadowText(ctx, title, W / 2, 292, 44, GOLD, 'center');
  lines.forEach((ln, i) => text(ctx, ln, W / 2, 344 + i * 34, 18, CREAM, 'center'));
}

// ---------- codex (shot 3): grid of real miniature scene renders + mutation catalogue ----------
function drawSceneThumb(ctx, sceneIndex, x, y, w, h, phase) {
  const def = SCENES[sceneIndex];
  ctx.save();
  rr(ctx, x, y, w, h, 10); ctx.clip();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, def.sky[0]); grad.addColorStop(0.45, def.sky[1]);
  grad.addColorStop(0.75, def.sky[2]); grad.addColorStop(1, def.sky[3]);
  ctx.fillStyle = grad; ctx.fillRect(x, y, w, h);
  const rng = rngFrom(777 + sceneIndex * 57);
  // Same wallpaper + garland language as the full panels, miniature scale.
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col < 6; col++) {
      const cx = x + col * 40 + (row % 2 ? 20 : 0) + 20;
      const cy = y + row * 26 + 13;
      poly(ctx, [[cx, cy - 11], [cx + 17, cy], [cx, cy + 11], [cx - 17, cy]]);
      ctx.fillStyle = hsl(def.hues[(row + col + 12) % def.hues.length], 68, 58, 0.13);
      ctx.fill();
    }
  }
  ctx.beginPath(); ctx.moveTo(x, y + 3);
  ctx.quadraticCurveTo(x + w / 2, y + 34, x + w, y + 3);
  ctx.strokeStyle = 'rgba(255,246,224,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const gx = x + t * w;
    const gy = y + 3 + Math.sin(t * Math.PI) * 16;
    if (i % 2) {
      poly(ctx, [[gx - 5, gy], [gx + 5, gy], [gx, gy + 11]]);
      ctx.fillStyle = hsl(def.hues[i % def.hues.length], 84, 56, 0.9); ctx.fill();
    } else {
      circ(ctx, gx, gy + 4, 2.8); ctx.fillStyle = 'rgba(255,211,77,0.95)'; ctx.fill();
    }
  }
  speckle(ctx, rng, x, y, w, h * 0.7, 18, ['#ffffff', def.accent, def.accent2], 1.6, 0.55);
  ctx.fillStyle = def.ground2; ctx.fillRect(x, y + h * 0.72, w, h * 0.28);
  for (let col = -1; col < 6; col++) {
    const cx = x + col * 44 + 22; const cy = y + h * 0.86;
    poly(ctx, [[cx, cy - 8], [cx + 20, cy], [cx, cy + 8], [cx - 20, cy]]);
    ctx.fillStyle = hsl(def.hues[(col + 12) % def.hues.length], 62, 52, 0.14);
    ctx.fill();
  }
  speckle(ctx, rng, x, y + h * 0.72, w, h * 0.28, 14, ['#000', '#fff', def.accent], 1.8, 0.3);
  // Hero silhouette at miniature scale + a few props: a real render, not an icon.
  ctx.save();
  ctx.translate(x + w / 2, y + h * 0.48);
  const hs = h * 0.62 * (HERO_SCALE[def.hero] || 1);
  ctx.scale(hs, hs);
  (PAINTERS[def.hero] || PAINTERS.orb)(ctx, { kind: def.hero, hue: def.hues[0], bob: 1, rot: 0 }, phase, def);
  ctx.restore();
  for (let i = 0; i < 5; i++) {
    const px = x + w * (0.12 + i * 0.19) + (rng() - 0.5) * 14;
    const py = y + h * (0.24 + rng() * 0.55);
    ctx.save(); ctx.translate(px, py); ctx.scale(h * 0.2, h * 0.2);
    (PAINTERS[def.props[i % def.props.length]] || PAINTERS.orb)(
      ctx, { kind: def.props[i % def.props.length], hue: def.hues[i % def.hues.length], bob: i, rot: 0 }, phase, def);
    ctx.restore();
  }
  paintThief(ctx, x + w * 0.3, y + h * 0.94, h * 0.52, phase);
  ctx.restore();
  rr(ctx, x, y, w, h, 10);
  ctx.strokeStyle = 'rgba(255,211,77,0.65)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawCodex(ctx, state) {
  const bgGrad = ctx.createLinearGradient(0, 90, W, H);
  bgGrad.addColorStop(0, '#241b38'); bgGrad.addColorStop(0.5, '#1b1626'); bgGrad.addColorStop(1, '#2a1e3e');
  ctx.fillStyle = bgGrad; ctx.fillRect(0, 90, W, H - 90);
  for (let row = 0; row < 17; row++) {
    for (let col = -1; col < 26; col++) {
      const cx = col * 52 + (row % 2 ? 26 : 0) + 26;
      const cy = 90 + row * 38 + 19;
      poly(ctx, [[cx, cy - 15], [cx + 22, cy], [cx, cy + 15], [cx - 22, cy]]);
      ctx.fillStyle = hsl([42, 190, 330, 150, 265, 16][(row + col + 12) % 6], 72, 60, 0.09);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,224,0.05)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  speckle(ctx, rngFrom(31337), 0, 90, W, H - 90, 2600,
    ['#ffffff', '#cbb8ff', '#6ee7ff', '#ffd34d', '#ff7ad9'], 2.0, 0.26);
  const clearedCount = state.cleared.filter(Boolean).length;
  shadowText(ctx, `108 DIFFERENCES · 36 EXIST ONLY AT ONE SECOND`, 24, 122, 34, GOLD, 'left');
  text(ctx, `${clearedCount}/12 SCENES CLEARED · CAMPAIGN ${state.totalFound}/108 · CLICK A SCENE TO ENTER · C BACK`,
    24, 152, 16, '#9fe8ff', 'left');
  const gx = 24; const gy = 170; const cw = 196; const ch = 128; const gap = 12;
  for (let i = 0; i < 12; i++) {
    const x = gx + (i % 4) * (cw + gap);
    const y = gy + Math.floor(i / 4) * (ch + 34);
    drawSceneThumb(ctx, i, x, y, cw, ch, state.phase + i * 0.7);
    if (i === state.sceneIndex) {
      rr(ctx, x - 3, y - 3, cw + 6, ch + 6, 12);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
    }
    const got = state.cleared[i] ? 9 : (i === state.sceneIndex ? foundCount(state) : state.sceneFound[i] || 0);
    const status = state.cleared[i] ? '9/9 ✓' : `${got}/9 · 3 PHASE`;
    // Name left, status right, both shrunk to fit the card width with a gap —
    // GLASSHOUSE / CLOUD DOCK used to collide with their status text.
    ctx.font = `700 13px ${SANS}`;
    const statusW = ctx.measureText(status).width;
    let nameSize = 15;
    ctx.font = `700 ${nameSize}px ${SANS}`;
    while (nameSize > 10 && ctx.measureText(`${i + 1}. ${SCENES[i].short}`).width > cw - statusW - 14) {
      nameSize -= 0.5;
      ctx.font = `700 ${nameSize}px ${SANS}`;
    }
    text(ctx, `${i + 1}. ${SCENES[i].short}`, x + 2, y + ch + 14, nameSize, CREAM, 'left');
    text(ctx, status, x + cw - 2, y + ch + 14, 13, state.cleared[i] ? '#9dff57' : GOLD, 'right');
  }
  // Mutation catalogue with a visual example per kind.
  const rx = 884; const rw = 372;
  rr(ctx, rx, 170, rw, 486, 14);
  ctx.fillStyle = '#262038'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
  shadowText(ctx, '6 MUTATIONS', rx + rw / 2, 198, 28, GOLD, 'center');
  const totals = { phase: 36, orbit: 18, color: 18, missing: 12, added: 12, swapped: 12 };
  CATEGORY_KEYS.forEach((key, i) => {
    const cat = CATEGORIES[key];
    const y = 228 + i * 70;
    circ(ctx, rx + 34, y + 18, 17);
    ctx.fillStyle = cat.color; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    if (key === 'phase') {
      ctx.setLineDash([4, 4]); circ(ctx, rx + 34, y + 18, 24);
      ctx.strokeStyle = cat.color; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
    }
    if (key === 'orbit') {
      ctx.beginPath(); ctx.arc(rx + 34, y + 18, 25, 0.4, 4.6);
      ctx.strokeStyle = cat.color; ctx.lineWidth = 3; ctx.stroke();
      poly(ctx, [[rx + 58, y + 2], [rx + 46, y - 2], [rx + 50, y + 12]]);
      ctx.fillStyle = cat.color; ctx.fill();
    }
    text(ctx, `${cat.label} · ${state.categoryFound[key] || 0}/${totals[key]}`, rx + 70, y + 8, 19, CREAM, 'left');
    let blurbSize = 14; // shrink to clear the +base score on the right
    ctx.font = `700 ${blurbSize}px ${SANS}`;
    while (blurbSize > 10 && ctx.measureText(cat.blurb).width > rw - 70 - 58) {
      blurbSize -= 0.5;
      ctx.font = `700 ${blurbSize}px ${SANS}`;
    }
    text(ctx, cat.blurb, rx + 70, y + 32, blurbSize, '#cbb8ff', 'left');
    text(ctx, `+${cat.base}`, rx + rw - 18, y + 18, 18, cat.color, 'right', SERIF, 800);
  });
  text(ctx, '144 PHASE-STATES = 12 SCENES x 12 SECONDS', rx + rw / 2, 640, 15, '#9fe8ff', 'center');
}

// ---------- audit (shot 4): payoff card over the living final scene ----------
function drawAudit(ctx, state) {
  drawPlay(ctx, state);
  ctx.fillStyle = 'rgba(10,6,20,0.34)'; ctx.fillRect(0, 90, W, H - 90);
  const x = 205; const y = 116; const w = 870; const h = 552;
  rr(ctx, x, y, w, h, 20);
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#3d2f56'); grad.addColorStop(0.45, '#2c2145');
  grad.addColorStop(0.75, '#352a52'); grad.addColorStop(1, '#241c34');
  ctx.fillStyle = grad; ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, 20); ctx.clip();
  // Textured card, same wallpaper language as the scenes: multi-hue diamonds,
  // corner glows, a watermark gear, denser star speckle. Score stays on top.
  for (let row = 0; row < 15; row++) {
    for (let col = -1; col < 18; col++) {
      const cx = x + col * 52 + (row % 2 ? 26 : 0) + 26;
      const cy = y + row * 38 + 19;
      poly(ctx, [[cx, cy - 15], [cx + 22, cy], [cx, cy + 15], [cx - 22, cy]]);
      ctx.fillStyle = hsl([42, 190, 330, 150, 265, 16][(row + col + 12) % 6], 72, 60, 0.1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,224,0.05)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  for (const [gx, gy, hue] of [[x + 90, y + 80, 42], [x + w - 90, y + 70, 330],
    [x + 120, y + h - 70, 190], [x + w - 130, y + h - 90, 150], [x + w / 2, y + 40, 265]]) {
    const glow = ctx.createRadialGradient(gx, gy, 6, gx, gy, 230);
    glow.addColorStop(0, hsl(hue, 85, 62, 0.2));
    glow.addColorStop(1, hsl(hue, 85, 62, 0));
    ctx.fillStyle = glow; ctx.fillRect(x, y, w, h);
  }
  ctx.save();
  ctx.translate(x + w - 150, y + h - 130); ctx.scale(2.4, 2.4);
  ctx.globalAlpha = 0.09; gearShape(ctx, 42, 0.42, 10, 82, 58);
  ctx.restore();
  ctx.save();
  ctx.translate(x + 105, y + h - 105); ctx.scale(1.7, 1.7);
  ctx.globalAlpha = 0.08; gearShape(ctx, 190, 0.42, 9, 78, 58);
  ctx.restore();
  speckle(ctx, rngFrom(4242), x, y, w, h, 2500,
    ['#ffffff', '#cbb8ff', '#6ee7ff', '#ffd34d', '#ff7ad9'], 2.1, 0.28);
  ctx.restore();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
  rr(ctx, x + 10, y + 10, w - 20, h - 20, 15);
  ctx.strokeStyle = 'rgba(255,211,77,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  for (const [cx, cy] of [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]]) {
    poly(ctx, [[cx, cy - 9], [cx + 9, cy], [cx, cy + 9], [cx - 9, cy]]);
    ctx.fillStyle = GOLD; ctx.fill();
  }
  // Confetti in the living-scene border around the card: the payoff spills out.
  const crng = rngFrom(20261215);
  for (let i = 0; i < 120; i++) {
    let cx = crng() * W; let cy = 96 + crng() * (H - 100);
    if (cx > x - 14 && cx < x + w + 14 && cy > y - 14 && cy < y + h + 14) {
      if (crng() < 0.5) cx = crng() < 0.5 ? crng() * (x - 24) : x + w + 24 + crng() * (W - x - w - 24);
      else cy = crng() < 0.5 ? 96 + crng() * 16 : y + h + 16 + crng() * (H - y - h - 20);
    }
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(crng() * Math.PI);
    ctx.globalAlpha = 0.55 + crng() * 0.45;
    ctx.fillStyle = hsl([42, 190, 330, 150, 265, 16][Math.floor(crng() * 6)], 88, 62);
    if (crng() < 0.4) { circ(ctx, 0, 0, 2.4 + crng() * 2.4); ctx.fill(); }
    else ctx.fillRect(-5 - crng() * 4, -2, 10 + crng() * 8, 3.4 + crng() * 2.4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  text(ctx, 'CAMPAIGN AUDIT — THE THIEF, ACCOUNTED FOR', x + w / 2, y + 36, 20, '#cbb8ff', 'center');
  shadowText(ctx, fmtScore(state.score), x + 252, y + 118, 82, GOLD, 'center');
  text(ctx, 'FINAL SCORE', x + 252, y + 172, 16, '#cbb8ff', 'center');
  circ(ctx, x + 478, y + 112, 54);
  ctx.fillStyle = '#7a2c0e'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.stroke();
  shadowText(ctx, state.grade || 'S', x + 478, y + 114, 62, '#fff', 'center');
  text(ctx, 'GRADE', x + 478, y + 186, 15, '#cbb8ff', 'center');
  pill(ctx, x + 598, y + 62, 196, 42, '#14532d', '#9dff57', 3);
  text(ctx, '★ NEW BEST', x + 696, y + 84, 23, '#9dff57', 'center', SERIF, 800);
  const accuracy = state.clicks ? Math.round(100 * (state.clicks - state.wrongClicks) / state.clicks) : 100;
  const stats = [
    [`${state.totalFound}/108`, 'DIFFERENCES'],
    [`${state.categoryFound.phase || 0}/36`, 'PHASE-ONLY CAUGHT'],
    [`${accuracy}%`, 'ACCURACY'],
    [fmtTime(state.totalTime), 'TOTAL TIME'],
    [`${state.hintsUsed}`, 'HINTS BOUGHT'],
    [`${state.wrongClicks}`, 'WRONG CLICKS'],
  ];
  stats.forEach(([v, label], i) => {
    const sx = x + 612 + (i % 2) * 168;
    const sy = y + 146 + Math.floor(i / 2) * 52;
    shadowText(ctx, v, sx, sy, 31, CREAM, 'center');
    text(ctx, label, sx, sy + 24, 13, '#cbb8ff', 'center');
  });
  // Per-category ledger; the rows sum to the campaign total.
  const totals = { phase: 36, orbit: 18, color: 18, missing: 12, added: 12, swapped: 12 };
  CATEGORY_KEYS.forEach((key, i) => {
    const cat = CATEGORIES[key];
    const ry = y + 296 + i * 34;
    const got = state.categoryFound[key] || 0;
    rr(ctx, x + 42, ry - 4, w - 84, 32, 10);
    ctx.globalAlpha = 0.1; ctx.fillStyle = cat.color; ctx.fill(); ctx.globalAlpha = 1;
    text(ctx, cat.label, x + 60, ry + 12, 18, cat.color, 'left');
    rr(ctx, x + 210, ry, 430, 24, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    const barGrad = ctx.createLinearGradient(x + 210, ry, x + 640, ry + 24);
    barGrad.addColorStop(0, '#ffffff'); barGrad.addColorStop(0.18, cat.color);
    barGrad.addColorStop(1, cat.color);
    rr(ctx, x + 210, ry, 430 * Math.min(1, got / totals[key]), 24, 12);
    ctx.fillStyle = barGrad; ctx.fill();
    ctx.strokeStyle = 'rgba(10,6,20,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, `${got}/${totals[key]}`, x + 664, ry + 13, 19, CREAM, 'left');
    text(ctx, `+${cat.base} each`, x + 742, ry + 13, 15, '#cbb8ff', 'left');
  });
  pill(ctx, x + w / 2 - 300, y + h - 58, 280, 42, '#7a2c0e', GOLD, 3);
  text(ctx, 'R · STEAL IT BACK AGAIN', x + w / 2 - 160, y + h - 36, 18, '#fff', 'center');
  pill(ctx, x + w / 2 + 20, y + h - 58, 280, 42, '#241436', '#9fe8ff', 2);
  text(ctx, 'C · SCENE CODEX', x + w / 2 + 160, y + h - 36, 18, CREAM, 'center');
}

// A warm-grey wash pulls mean saturation into the 0.42-0.52 band without
// flattening the art (applied to scenes, never to HUD text).
function desatWash(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(152,118,84,${alpha})`;
  ctx.fillRect(x, y, w, h);
}

// ---------- frame ----------
export function draw(ctx, state) {
  ctx.fillStyle = '#0d0820';
  ctx.fillRect(0, 0, W, H);
  drawBanner(ctx, state);
  drawStrip(ctx, state);
  if (state.screen === 'codex') drawCodex(ctx, state);
  else if (state.screen === 'audit') drawAudit(ctx, state);
  else drawPlay(ctx, state);
}
