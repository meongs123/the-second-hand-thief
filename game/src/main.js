// THE SECOND HAND THIEF — entry point: canvas, loop, pointer + keyboard input,
// tiny WebAudio bleeps (no assets). Simulation lives in world.js, drawing in
// render.js, screenshot staging in shots.js. No network, no external files.

import { BUTTONS, H, LAYOUT, PHASE_LOOP, SCENES, W, chipRect } from './config.js';
import { draw } from './render.js';
import { applyShot } from './shots.js';
import {
  clickPanel, gradeFor, loadScene, newRun, say, tick, toggleFreeze, useHint,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '20', 10) || 7;
const shot = Number.parseInt(params.get('shot') || '0', 10) || 0;
let state = newRun(seed);
if (shot >= 1 && shot <= 4) applyShot(state, shot);

// ---------- audio: three bleeps, created on first gesture ----------
let audio = null;
function beep(freq, dur = 0.09, type = 'sine', gain = 0.05) {
  if (shot) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, audio.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}
const sfx = {
  found: () => { beep(880, 0.1, 'triangle'); setTimeout(() => beep(1318, 0.14, 'triangle'), 70); },
  wrong: () => beep(160, 0.16, 'sawtooth', 0.035),
  freeze: () => beep(1560, 0.2, 'sine', 0.04),
  clear: () => [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => beep(f, 0.16, 'triangle'), i * 90)),
};

// ---------- pointer ----------
function toStage(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * W,
    y: (event.clientY - rect.top) / rect.height * H,
  };
}
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

function scrubTo(p) {
  const trackX = LAYOUT.scrub.x + 118;
  const trackW = LAYOUT.scrub.w - 150;
  const t = Math.min(1, Math.max(0, (p.x - trackX) / trackW));
  state.phase = t * PHASE_LOOP;
}

function pressButton(id) {
  if (id === 'freeze') { if (toggleFreeze(state)) sfx.freeze(); }
  if (id === 'hint') { if (useHint(state)) beep(520, 0.12, 'triangle'); }
  if (id === 'loupe') {
    state.loupe = !state.loupe;
    say(state, state.loupe ? 'TWIN LOUPE ON — BOTH PICTURES, SAME SECOND' : 'LOUPE OFF', '#ffd34d');
  }
}

function goScene(index) {
  state.screen = 'play';
  state.headline = null;
  loadScene(state, index);
  say(state, `SCENE ${index + 1}/12 — ${SCENES[index].name.toUpperCase()} · 3 EXIST ONLY AT ONE SECOND`, '#ffd34d');
}

canvas.addEventListener('pointermove', (event) => {
  const p = toStage(event);
  state.mouse = { x: p.x, y: p.y, inside: true };
  if (state.scrubbing) scrubTo(p);
});
canvas.addEventListener('pointerleave', () => { state.mouse.inside = false; state.scrubbing = false; });
canvas.addEventListener('pointerdown', (event) => {
  const p = toStage(event);
  state.mouse = { x: p.x, y: p.y, inside: true };
  if (shot) return; // staging frames are inert
  if (state.screen === 'codex') {
    const gx = 24; const gy = 170; const cw = 196; const ch = 128; const gap = 12;
    for (let i = 0; i < 12; i++) {
      const rect = { x: gx + (i % 4) * (cw + gap), y: gy + Math.floor(i / 4) * (ch + 34), w: cw, h: ch };
      if (inRect(p, rect)) { goScene(i); return; }
    }
    return;
  }
  if (state.screen === 'audit') return;
  for (const btn of BUTTONS) if (inRect(p, btn)) { pressButton(btn.id); return; }
  for (let i = 0; i < 12; i++) if (inRect(p, chipRect(i))) { goScene(i); return; }
  if (inRect(p, LAYOUT.scrub)) {
    state.scrubbing = true;
    scrubTo(p);
    return;
  }
  for (const [side, rect] of [['L', LAYOUT.panelL], ['R', LAYOUT.panelR]]) {
    if (inRect(p, rect)) {
      const result = clickPanel(state, side, (p.x - rect.x) / rect.w, (p.y - rect.y) / rect.h);
      if (result === 'found') sfx.found();
      if (result === 'wrong') sfx.wrong();
      if (state.sceneOver === 'clear') sfx.clear();
      return;
    }
  }
});
window.addEventListener('pointerup', () => { state.scrubbing = false; });

// ---------- keyboard ----------
window.addEventListener('keydown', (event) => {
  if (shot) return;
  const key = event.key.toLowerCase();
  const scrubStep = event.shiftKey ? 1 : 0.25;
  if (key === 'arrowleft' || key === 'a') {
    state.phase = (state.phase - scrubStep + PHASE_LOOP) % PHASE_LOOP;
    event.preventDefault();
  } else if (key === 'arrowright' || key === 'd') {
    state.phase = (state.phase + scrubStep) % PHASE_LOOP;
    event.preventDefault();
  } else if (key === 'f') pressButton('freeze');
  else if (key === 'h') pressButton('hint');
  else if (key === 'l') pressButton('loupe');
  else if (key === 'p') state.paused = !state.paused;
  else if (key === 'c') {
    state.screen = state.screen === 'codex' ? 'play' : 'codex';
  } else if (key === 'r') {
    const keepSeed = state.seed;
    state = newRun(keepSeed);
    say(state, 'NEW RUN — 108 DIFFERENCES, 36 EXIST ONLY AT ONE SECOND', '#ffd34d');
  } else if (key === 'enter') {
    if (state.sceneOver === 'clear') {
      if (state.sceneIndex === SCENES.length - 1) {
        state.grade = gradeFor(state);
        state.screen = 'audit';
        state.sceneOver = null;
      } else goScene(state.sceneIndex + 1);
    } else if (state.sceneOver === 'timeout') {
      goScene(state.sceneIndex);
    }
  } else if (/^[1-9]$/.test(key)) {
    goScene(Number(key) - 1);
  } else if (key === '0') goScene(9);
  else if (key === '-') goScene(10);
  else if (key === '=') goScene(11);
  else if (key === 'escape') {
    state.screen = 'play';
    state.paused = false;
  }
});

// ---------- loop (shot mode: one deterministic frame, redrawn on resize only) ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) tick(state, dt);
  draw(ctx, state);
  if (status && !shot) {
    const found = state.scene.diffs.filter((d) => d.found).length;
    status.textContent = `${state.scene.def.name}: ${found} of 9 differences found, phase ${state.phase.toFixed(1)} seconds.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
