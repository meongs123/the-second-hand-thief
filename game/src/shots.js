// Screenshot staging (?shot=1..4&seed=N): one continuous run, four argument frames.
// 1 decision (orrery, 3/9, campaign 3/108) -> 2 consequence (puppet theatre, 5/9,
// campaign 14/108) -> 3 scale (codex grid, 41/108) -> 4 payoff (audit, 108/108).
// Every number is set from the same state the HUD reads; scores are sums of the
// category bases in config.js times the combo at each find, so they close.
// Shot mode never ticks: phase, clock and particles are pure functions of state.

import { CATEGORIES, LAYOUT } from './config.js';
import { diffAnchor, gradeFor, loadScene } from './world.js';

const scoreOf = (finds) => finds.reduce((sum, [cat, combo]) => sum + CATEGORIES[cat].base * combo, 0);

function markFound(state, diff, atPhase) {
  diff.found = true;
  diff.foundAtPhase = atPhase;
  state.totalFound++;
  state.categoryFound[diff.category] = (state.categoryFound[diff.category] || 0) + 1;
}
function byCategory(state, category) {
  return state.scene.diffs.filter((d) => d.category === category);
}
// Pin the three phase windows so the still frame proves the hook:
// one found phase difference melting at a named second, one more alive now,
// one absent (its ghost shows). Windows keep the >=2.5s fairness floor.
function pinPhaseWindows(state, foundWindow, aliveWindow, absentWindow) {
  const phases = byCategory(state, 'phase');
  if (phases[0]) phases[0].window = foundWindow;
  if (phases[1]) phases[1].window = aliveWindow;
  if (phases[2]) phases[2].window = absentWindow;
  return phases;
}

export function applyShot(state, shot) {
  state.shot = shot;
  state.clock = 100; // fixed run clock: ripples, hint and message stay put
  if (shot === 1) {
    loadScene(state, 0);
    state.phase = 7.2;
    state.frozen = true;
    state.freezeEnergy = 62;
    state.combo = 4;
    state.timer = 107; // 01:47
    state.totalTime = 43;
    state.clicks = 3;
    const phases = pinPhaseWindows(state,
      { start: 5.2, len: 2.8 },   // found, melts at 08.0s
      { start: 6.0, len: 3.0 },   // still alive at 07.2s
      { start: 9.5, len: 2.8 });  // absent now: ghost only
    // Find order colour x1, orbit x2, phase x3 = 100 + 360 + 780 = 1,240.
    markFound(state, byCategory(state, 'color')[0], 6.1);
    markFound(state, byCategory(state, 'orbit')[0], 6.8);
    markFound(state, phases[0], 7.2);
    state.score = scoreOf([['color', 1], ['orbit', 2], ['phase', 3]]);
    state.loupe = true;
    const p = diffAnchor(phases[0], state.phase, 'R');
    state.mouse = {
      x: LAYOUT.panelR.x + p.x * LAYOUT.panelR.w,
      y: LAYOUT.panelR.y + p.y * LAYOUT.panelR.h,
      inside: true,
    };
    // Sim-true: of the 2 phase-only differences alive at 7.2s one is the catch
    // above, exactly 1 more exists now (the third appears at 9.5s).
    state.message = { text: 'PHASE-ONLY CAUGHT +780 · 1 MORE EXISTS NOW', color: '#ffd34d', until: 999 };
    state.floaters = [{ side: 'R', x: p.x + 0.15, y: p.y - 0.14, text: '+780', at: state.clock, color: '#ffd34d' }];
  } else if (shot === 2) {
    // Scene 1 cleared off-camera (9), puppet theatre at 5/9: campaign 14/108.
    state.cleared[0] = true;
    state.sceneFound[0] = 9;
    state.totalFound = 9;
    state.categoryFound = { phase: 3, orbit: 2, color: 1, missing: 1, added: 1, swapped: 1 };
    loadScene(state, 1);
    state.phase = 3.6;
    state.frozen = true;
    state.freezeEnergy = 48;
    state.combo = 5;
    state.timer = 84;
    state.totalTime = 197;
    state.clicks = 16;
    state.wrongClicks = 2;
    state.hintsUsed = 1;
    const phases = pinPhaseWindows(state,
      { start: 1.8, len: 2.8 },   // caught frozen at 03.6s, melts 04.6s
      { start: 2.4, len: 3.0 },
      { start: 7.0, len: 3.0 });
    markFound(state, phases[0], 3.6);
    markFound(state, byCategory(state, 'missing')[0], 3.6);
    markFound(state, byCategory(state, 'color')[0], 3.6);
    markFound(state, byCategory(state, 'orbit')[0], 3.6);
    markFound(state, byCategory(state, 'swapped')[0], 3.6);
    // Scene 1 full clear at rising combo + time bonus, scene 2 finds at x5, hint paid.
    state.score = scoreOf([
      ['color', 1], ['orbit', 2], ['phase', 3], ['phase', 4], ['phase', 5],
      ['orbit', 5], ['missing', 5], ['added', 5], ['swapped', 5],
      ['phase', 5], ['missing', 5], ['color', 5], ['orbit', 5], ['swapped', 5],
    ]) + 320 - 150;
    // Hint quadrant lit on a still-hidden phase difference.
    const hidden = phases[2];
    const p = diffAnchor(hidden, state.phase, 'R');
    state.hint = {
      quadrant: (p.x >= 0.5 ? 1 : 0) + (p.y >= 0.5 ? 2 : 0),
      category: 'phase',
      until: 999,
    };
    state.headline = 'FROZE 03.6s — CAUGHT THE PUPPET THAT ONLY EXISTS THEN';
    state.message = { text: 'HINT -150: A PHASE DIFFERENCE HIDES IN THE LIT QUADRANT', color: '#ffd34d', until: 999 };
    state.loupe = false;
  } else if (shot === 3) {
    // Later in the same run: 4 scenes cleared (36) + 5 in scene 5 = 41/108.
    for (let i = 0; i < 4; i++) { state.cleared[i] = true; state.sceneFound[i] = 9; }
    loadScene(state, 4);
    state.phase = 5.4;
    state.timer = 96;
    state.combo = 3;
    state.totalFound = 41;
    state.categoryFound = { phase: 14, orbit: 7, color: 7, missing: 5, added: 4, swapped: 4 };
    for (const diff of state.scene.diffs.slice(0, 5)) diff.found = true;
    state.score = 28940;
    state.clicks = 46;
    state.wrongClicks = 5;
    state.hintsUsed = 2;
    state.totalTime = 642;
    state.screen = 'codex';
  } else if (shot === 4) {
    // Campaign complete over the living cloud dock: 108/108, ledger sums to 108.
    for (let i = 0; i < 12; i++) { state.cleared[i] = true; state.sceneFound[i] = 9; }
    loadScene(state, 11);
    state.phase = 5.4;
    state.timer = 38;
    state.combo = 5;
    for (const diff of state.scene.diffs) diff.found = true;
    state.totalFound = 108;
    state.categoryFound = { phase: 36, orbit: 18, color: 18, missing: 12, added: 12, swapped: 12 };
    state.score = 74180;
    state.clicks = 118;
    state.wrongClicks = 10; // 92% accuracy
    state.hintsUsed = 4;
    state.totalTime = 1476; // 24:36
    state.grade = gradeFor(state);
    state.screen = 'audit';
  }
  return state;
}
