// THE SECOND HAND THIEF — static configuration: layout, mutation kinds, scene themes.
// Everything visual is procedural Canvas2D; palettes are tokens shared by every painter
// in render.js, so twelve scenes keep one hand while changing colour and silhouette.

export const W = 1280;
export const H = 720;
export const PHASE_LOOP = 12;          // seconds; the phase scrubber loops 0..12
export const SCENE_TIME = 150;         // seconds on the clock per scene
export const WRONG_PENALTY = 3;        // seconds lost per wrong click
export const HINT_COST = 150;          // score paid for a quadrant hint
export const COMBO_WINDOW = 8;         // seconds to chain the next find
export const FREEZE_DRAIN = 16;        // freeze energy per second while frozen
export const FREEZE_REGEN = 7;         // freeze energy per second while thawed

// Fixed layout (1280x720 stage). Panels are the game; HUD frames them, never covers them.
// V3 forensic resize: banner+strip 90->64, plan+legend 104->56, controls row gone,
// so the twin world panels grow 616x392 (52% of frame) -> 616x536 (72% of frame).
export const LAYOUT = {
  banner: { x: 0, y: 0, w: W, h: 36 },
  strip: { x: 0, y: 36, w: W, h: 28 },
  panelL: { x: 16, y: 68, w: 616, h: 536 },
  panelR: { x: 648, y: 68, w: 616, h: 536 },
  scrub: { x: 16, y: 608, w: 872, h: 44 },
  plan: { x: 16, y: 656, w: 616, h: 56 },
  legend: { x: 648, y: 656, w: 616, h: 56 },
};

// Buttons beside the scrubber; render.js draws them, main.js hit-tests the same rects.
export const BUTTONS = [
  { id: 'freeze', label: 'FREEZE', key: 'F', x: 904, y: 608, w: 112, h: 44 },
  { id: 'hint', label: 'HINT -150', key: 'H', x: 1024, y: 608, w: 112, h: 44 },
  { id: 'loupe', label: 'LOUPE', key: 'L', x: 1144, y: 608, w: 120, h: 44 },
];

// Scene chips live in the legend panel's lower row (codex jump, keys 1-9 then 0/-/=).
export function chipRect(i) {
  return { x: 664 + i * 49, y: 686, w: 43, h: 22 };
}

// The six ways the thief edits the right-hand picture. `base` is the score before combo.
export const CATEGORIES = {
  phase:   { label: 'PHASE',   base: 260, color: '#ffd34d', blurb: 'exists only inside a phase window' },
  orbit:   { label: 'ORBIT',   base: 180, color: '#6ee7ff', blurb: 'orbits the wrong way, ghost trail shows it' },
  color:   { label: 'COLOUR',  base: 100, color: '#ff7ad9', blurb: 'repainted in a foreign hue' },
  missing: { label: 'MISSING', base: 140, color: '#ff8a5c', blurb: 'stolen from the right picture' },
  added:   { label: 'ADDED',   base: 140, color: '#9dff57', blurb: 'planted in the right picture' },
  swapped: { label: 'SWAPPED', base: 180, color: '#c39bff', blurb: 'two objects traded places' },
};
export const CATEGORY_KEYS = Object.keys(CATEGORIES);

// Twelve scenes. `sky` is a 4-stop gradient, `hues` drives every prop painter,
// `hero` is the big focal machine, `props` the smaller multi-part objects around it,
// `silhouette` picks the distant skyline family, `labels` are tiny in-world tags.
export const SCENES = [
  {
    name: 'The Orrery Observatory', short: 'ORRERY', diffs: 9, hero: 'orrery',
    props: ['planet', 'gear', 'telescope', 'comet', 'gauge', 'key', 'crystal', 'star'],
    sky: ['#0d3b3e', '#1a6a6e', '#9a7434', '#c95f36'], ground: '#4a2f16', ground2: '#7a4a21',
    accent: '#ffd34d', accent2: '#6ee7ff', hues: [42, 190, 265, 16, 150, 330], silhouette: 'domes',
    labels: ['MERIDIAN', 'No.7', 'EPOCH', 'TICK', 'APEX', 'ORBIT'],
  },
  {
    name: 'The Puppet Theatre', short: 'PUPPETS', diffs: 9, hero: 'puppetKing',
    props: ['puppet', 'mask', 'gear', 'key', 'star', 'orb', 'crystal', 'gauge'],
    sky: ['#2b0f2e', '#5c1a4d', '#a4133c', '#ff8c42'], ground: '#3d1430', ground2: '#6b2149',
    accent: '#ffd34d', accent2: '#ff7ad9', hues: [345, 42, 280, 190, 16, 130], silhouette: 'arches',
    labels: ['ACT II', 'STRINGS', 'ENCORE', 'BOX 4', 'CURTAIN', 'PROMPT'],
  },
  {
    name: 'The Sunken Submarine', short: 'SUBMARINE', diffs: 9, hero: 'submarine',
    props: ['fish', 'gauge', 'crystal', 'plant', 'pipe', 'key', 'orb', 'star'],
    sky: ['#04263b', '#065a60', '#0e9594', '#f4d35e'], ground: '#06323f', ground2: '#0b5563',
    accent: '#ffb703', accent2: '#90f1ef', hues: [16, 45, 175, 330, 120, 210], silhouette: 'reefs',
    labels: ['DEPTH', 'BALLAST', 'SONAR', 'HATCH', 'KEEL', 'CURRENT'],
  },
  {
    name: 'The Clockwork Kitchen', short: 'KITCHEN', diffs: 9, hero: 'clock',
    props: ['teapot', 'gear', 'key', 'plant', 'gauge', 'orb', 'crystal', 'star'],
    sky: ['#3a1c0d', '#7f4f24', '#bc6c25', '#fefae0'], ground: '#4a2c14', ground2: '#7a4a21',
    accent: '#ffe169', accent2: '#80ed99', hues: [28, 95, 190, 350, 45, 265], silhouette: 'shelves',
    labels: ['SIMMER', 'PROOF', 'No.12', 'STEAM', 'PANTRY', 'TICK-TOCK'],
  },
  {
    name: 'The Comet Garden', short: 'COMETS', diffs: 9, hero: 'cometTree',
    props: ['comet', 'crystal', 'plant', 'orb', 'star', 'key', 'moth', 'gear'],
    sky: ['#12002f', '#3a0ca3', '#4361ee', '#4cc9f0'], ground: '#1d1450', ground2: '#372a7d',
    accent: '#f72585', accent2: '#b8f7ff', hues: [315, 190, 130, 45, 265, 16], silhouette: 'hills',
    labels: ['PERIHELION', 'SEED', 'TAIL', 'BLOOM', 'FROST', 'DRIFT'],
  },
  {
    name: 'The Gear Library', short: 'LIBRARY', diffs: 9, hero: 'bookTower',
    props: ['book', 'gear', 'key', 'gauge', 'orb', 'crystal', 'star', 'pipe'],
    sky: ['#2d0a31', '#5f0f40', '#9a031e', '#fb8b24'], ground: '#33102b', ground2: '#571f45',
    accent: '#ffd60a', accent2: '#e0aaff', hues: [42, 350, 200, 120, 280, 24], silhouette: 'shelves',
    labels: ['INDEX', 'VOL. IX', 'MARGIN', 'SPINE', 'QUIET', 'FOOTNOTE'],
  },
  {
    name: 'The Floating Market', short: 'MARKET', diffs: 9, hero: 'stall',
    props: ['crate', 'orb', 'kite', 'key', 'plant', 'gauge', 'fish', 'star'],
    sky: ['#073b4c', '#118ab2', '#06d6a0', '#ffd166'], ground: '#0a4d5c', ground2: '#12707f',
    accent: '#ffd166', accent2: '#ef476f', hues: [350, 42, 160, 200, 24, 300], silhouette: 'masts',
    labels: ['FRESH', '2 FOR 1', 'TIDE TAX', 'CRATES', 'BARGE', 'WEIGHED'],
  },
  {
    name: 'The Balloon Workshop', short: 'BALLOONS', diffs: 9, hero: 'balloon',
    props: ['balloon', 'gear', 'kite', 'gauge', 'crystal', 'key', 'orb', 'star'],
    sky: ['#023e8a', '#0077b6', '#00b4d8', '#caf0f8'], ground: '#274156', ground2: '#3d647d',
    accent: '#ff8500', accent2: '#ffe169', hues: [24, 350, 190, 120, 45, 280], silhouette: 'roofs',
    labels: ['LIFT', 'PATCH 3', 'GAS', 'RIGGING', 'VALVE', 'ASCENT'],
  },
  {
    name: 'The Tide Station', short: 'TIDE', diffs: 9, hero: 'tower',
    props: ['boat', 'fish', 'gauge', 'pipe', 'star', 'key', 'orb', 'crate'],
    sky: ['#0b132b', '#1c2541', '#3a506b', '#f4d35e'], ground: '#14213d', ground2: '#24365e',
    accent: '#fca311', accent2: '#90f1ef', hues: [42, 190, 16, 150, 330, 210], silhouette: 'masts',
    labels: ['HIGH TIDE', 'GATE 2', 'FATHOM', 'SIGNAL', 'MOORING', 'EBB'],
  },
  {
    name: 'The Glass Greenhouse', short: 'GLASSHOUSE', diffs: 9, hero: 'domePlant',
    props: ['plant', 'crystal', 'orb', 'moth', 'key', 'gauge', 'star', 'comet'],
    sky: ['#052e16', '#14532d', '#16a34a', '#fde68a'], ground: '#123524', ground2: '#1f5138',
    accent: '#fda4af', accent2: '#a7f3d0', hues: [130, 340, 45, 190, 280, 16], silhouette: 'arches',
    labels: ['MIST', 'CULTIVAR', 'PRUNE', 'GLASS', 'SPORE', 'CANOPY'],
  },
  {
    name: 'The Bell Tower', short: 'BELLS', diffs: 9, hero: 'bell',
    props: ['bell', 'gear', 'key', 'clock', 'star', 'orb', 'pipe', 'crystal'],
    sky: ['#1b1035', '#3c096c', '#7b2cbf', '#ff8500'], ground: '#2a1a4a', ground2: '#453073',
    accent: '#ffd60a', accent2: '#ff9e00', hues: [42, 280, 190, 16, 130, 330], silhouette: 'roofs',
    labels: ['PEAL', 'ROPE', 'HOUR', 'BRONZE', 'VESPERS', 'CLAPPER'],
  },
  {
    name: 'The Cloud Dock', short: 'CLOUD DOCK', diffs: 9, hero: 'airship',
    props: ['kite', 'balloon', 'crate', 'gauge', 'star', 'key', 'comet', 'orb'],
    sky: ['#240046', '#5a189a', '#9d4edd', '#ff9e00'], ground: '#31135e', ground2: '#4c2585',
    accent: '#ffd60a', accent2: '#90f1ef', hues: [45, 190, 330, 130, 24, 265], silhouette: 'hills',
    labels: ['BERTH 9', 'MOOR', 'CARGO', 'WIND', 'DEPART', 'BALLAST'],
  },
];

export const TOTAL_DIFFS = SCENES.reduce((sum, s) => sum + s.diffs, 0);
