// Headless verification of the campaign numbers the title promises.
// Run: node tools/verify.mjs   (exits non-zero if any number does not close)
import { SCENES, TOTAL_DIFFS } from '../game/src/config.js';
import { buildScene, campaignTotals, newRun, phaseActive } from '../game/src/world.js';
import { applyShot } from '../game/src/shots.js';

let failures = 0;
const check = (label, actual, expected) => {
  const norm = (v) => JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
  const ok = norm(actual) === norm(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`);
  if (!ok) failures++;
};

check('scenes', SCENES.length, 12);
check('diffs per scene', SCENES.map((s) => s.diffs), new Array(12).fill(9));
check('TOTAL_DIFFS', TOTAL_DIFFS, 108);

for (const seed of [7, 1, 42, 2026]) {
  const totals = campaignTotals(seed);
  check(`seed ${seed} total`, totals.total, 108);
  check(`seed ${seed} categories`, totals.perCategory,
    { phase: 36, orbit: 18, color: 18, missing: 12, added: 12, swapped: 12 });
  let minWindow = Infinity;
  for (let i = 0; i < 12; i++) {
    const scene = buildScene(i, seed);
    if (scene.diffs.length !== 9) check(`seed ${seed} scene ${i} diffs`, scene.diffs.length, 9);
    for (const d of scene.diffs) if (d.category === 'phase') minWindow = Math.min(minWindow, d.window.len);
  }
  check(`seed ${seed} phase window >= 2.5s`, minWindow >= 2.5, true);
}

// Determinism: same seed, same scene.
const a = JSON.stringify(buildScene(3, 7).diffs.map((d) => [d.category, d.target.id]));
const b = JSON.stringify(buildScene(3, 7).diffs.map((d) => [d.category, d.target.id]));
check('deterministic generator', a === b, true);

// Staging continuity: 3/108 -> 14/108 -> 41/108 -> 108/108.
const s1 = applyShot(newRun(7), 1);
check('shot1 campaign', s1.totalFound, 3);
check('shot1 scene found', s1.scene.diffs.filter((d) => d.found).length, 3);
check('shot1 phase', s1.phase, 7.2);
check('shot1 score', s1.score, 1240);
check('shot1 combo', s1.combo, 4);
check('shot1 timer', s1.timer, 107);
check('shot1 freeze energy', s1.freezeEnergy, 62);
check('shot1 phase alive now', s1.scene.diffs.filter((d) => d.category === 'phase' && phaseActive(d, s1.phase)).length, 2);
const s2 = applyShot(newRun(7), 2);
check('shot2 campaign', s2.totalFound, 14);
check('shot2 scene found', s2.scene.diffs.filter((d) => d.found).length, 5);
const s3 = applyShot(newRun(7), 3);
check('shot3 campaign', s3.totalFound, 41);
check('shot3 categories sum', Object.values(s3.categoryFound).reduce((x, y) => x + y, 0), 41);
const s4 = applyShot(newRun(7), 4);
check('shot4 campaign', s4.totalFound, 108);
check('shot4 categories sum', Object.values(s4.categoryFound).reduce((x, y) => x + y, 0), 108);
check('shot4 grade', s4.grade, 'S');

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL NUMBERS CLOSE');
process.exit(failures ? 1 : 0);
