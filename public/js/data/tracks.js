// Where one can race without asking anybody: time trials, drag strips, speed cameras
// and stretches made for going sideways.
import { DISTRICT, toWorld } from '../world/terrain.js';
import { JUNCTIONS as N, CIRCUIT } from '../world/layout.js';
import { circuit } from '../world/roads.js';

const X = (did, i, j) => { const d = DISTRICT[did]; return toWorld(d, d.us[i], d.vs[j], [0, 0]); };
/** Somewhere along the straight between two places. */
const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], L2 = (did, i, j) => X(did, i, j);
/** The circuit as a list that starts at its own start line. */
const lap = () => { const C = circuit.pts; return [...C.slice(6), ...C.slice(0, 7)]; };

/** pts: corners of the route. gap: metres between two arches. */
export const TRIALS = [
  { id: 'crown-dash', name: 'Crown dash', pts: () => [X('main', 14, 1), X('main', 8, 1), X('main', 8, 7), X('main', 14, 7), X('main', 14, 10), X('main', 8, 10)], say: 'Downtown, with everybody else on it.' },
  { id: 'seafront', name: 'Seafront mile', pts: () => [X('beach', 3, 1), X('beach', 19, 1)], gap: 240, say: 'One straight line and a lot of ice cream vans.' },
  { id: 'quarter-knot', name: 'Old Quarter knot', pts: () => [X('main', 9, 11), X('main', 11, 11), X('main', 11, 13), X('main', 14, 13), X('main', 14, 10), X('main', 17, 10), X('main', 17, 12), X('main', 9, 12)], gap: 110, say: 'Tight corners. Something small helps.' },
  { id: 'foundry-loop', name: 'Foundry loop', pts: () => [X('foundry', 0, 0), X('foundry', 8, 0), X('foundry', 8, 8), X('foundry', 0, 8), X('foundry', 0, 4), X('foundry', 4, 4)], say: 'Wide roads, big lorries.' },
  { id: 'belvedere', name: 'Belvedere climb', pts: () => [N.hillFoot, N.hillTop], gap: 130, say: 'Up the hill, hairpin after hairpin.' },
  { id: 'crater-climb', name: 'Crater climb', pts: () => [N.cinderBase, N.cinderTop], gap: 210, say: 'The spiral road, bottom to top. There’s no railing.' },
  { id: 'observatory', name: 'Observatory road', pts: () => [N.passN, N.skywatch], gap: 170, say: 'Mountain bends with a view nobody has time for.' },
  { id: 'timberline', name: 'Timberline trail', pts: () => [N.skywatch, N.woodsW], gap: 200, say: 'Gravel, mud and trees that don’t move.' },
  { id: 'bay-road', name: 'Bay road', pts: () => [N.bayE, N.desertS], gap: 230, say: 'Out of the harbour and into the desert.' },
  { id: 'gannet-coast', name: 'Gannet coast', pts: () => [N.eastPass, N.northE], gap: 220, say: 'Fast and windy. Mind the birds.' },
  { id: 'valley-drop', name: 'Valley drop', pts: () => [N.valley, X('maple', 4, 0)], gap: 220, say: 'Downhill nearly all the way.' },
  { id: 'cane-cutter', name: 'Cane cutter', pts: () => [N.cane2, N.farmX, N.westBend], gap: 190, say: 'Cane fields left and right, then the bends to the coast.' },
  { id: 'golden-mile', name: 'The Golden Mile', pts: () => [X('ventura', 20, 1), X('ventura', 20, 21)], gap: 260, say: 'Los Ventura’s own straight, two kilometers of neon. Everybody’s watching.' },
  { id: 'silver-canyon', name: 'Silverspire canyon', pts: () => [X('ventura', 11, 6), X('ventura', 16, 6), X('ventura', 16, 9), X('ventura', 20, 9), X('ventura', 20, 14), X('ventura', 12, 14), X('ventura', 12, 8), X('ventura', 14, 8)], gap: 130, say: 'Between the towers of Los Ventura. The sun doesn’t get down here, and neither does the wind.' },
  { id: 'velvet-knot', name: 'Velvet knot', pts: () => [X('ventura', 5, 9), X('ventura', 11, 9), X('ventura', 11, 12), X('ventura', 7, 12), X('ventura', 7, 15), X('ventura', 12, 15), X('ventura', 12, 20), X('ventura', 6, 20)], gap: 115, say: 'Bars, corners, people who shouldn’t be standing in the road.' },
  { id: 'big-bridge', name: 'The long way over', pts: () => [N.capeE, N.lvWest], gap: 330, say: 'From one island to the other. Nothing but water on both sides.' },
  { id: 'palmera-heights', name: 'Palmera heights', pts: () => [X('ventura', 24, 0), X('palmera', 1, 5), X('palmera', 1, 0), X('palmera', 7, 0), X('palmera', 7, 3), N.lvEast], gap: 170, say: 'Up past the villas and down to the sea.' },
  { id: 'hot-lap', name: 'Cinder Ring hot lap', pts: lap, gap: 215, ring: true, line: { ribbon: true, mu: 17, brake: 10, get y() { return circuit.y; } }, say: 'Cross the line and the lap counts. Then the next one.' },
];
export const RING = CIRCUIT;

/** A quarter mile between two lights. at: the start; to: which way. */
export const STRIPS = [
  { id: 'north-quarter', name: 'Northgate quarter mile', at: [-190, 2917], to: [1, 0] },
  { id: 'gannet-quarter', name: 'Gannet quarter mile', at: [-3150, -4740], to: [1, 0] },
  { id: 'ventura-quarter', name: 'Eastshore quarter mile', get at() { return mid(N.lvEast, N.lvSouth, 0.3); }, to: [0, 1] },
];
export const QUARTER = 402.3;

/** Speed cameras, one per direction of the same post. k: three speeds in metres a second. */
export const TRAPS = [
  { id: 'trap-north', name: 'Northgate bridge', at: [930, 2901], k: [50, 64, 80] },
  { id: 'trap-canal', name: 'Canal avenue', at: [-1560, 4280], k: [42, 54, 68] },
  { id: 'trap-orchard', name: 'Orchard highway', at: [-1650, 2230], k: [50, 62, 76] },
  { id: 'trap-lake', name: 'Lake highway', at: [-800, 330], k: [48, 60, 74] },
  { id: 'trap-cane', name: 'Greenbelt bypass', at: [-4060, 520], k: [48, 60, 74] },
  { id: 'trap-gannet', name: 'Gannet highway', at: [-2700, -4860], k: [50, 64, 80] },
  { id: 'trap-dunes', name: 'Scorch highway', at: [4220, 1800], k: [48, 60, 74] },
  { id: 'trap-east', name: 'East coast highway', at: [4260, -3100], k: [48, 60, 74] },
  { id: 'trap-valley', name: 'Ember valley road', at: [1560, 930], k: [44, 56, 70] },
  { id: 'trap-beach', name: 'Strand avenue', at: [160, 4880], k: [38, 48, 60] },
  { id: 'trap-crown', name: 'Crown avenue', at: [-430, 3690], k: [36, 46, 58] },
  { id: 'trap-foundry', name: 'Foundry avenue', at: [1810, 3270], k: [36, 46, 58] },
  { id: 'trap-ventura', name: 'Ventura Bridge', get at() { return mid(N.capeE, N.lvWest, 0.5); }, k: [56, 70, 88] },
  { id: 'trap-mirage', name: 'Mirage Bridge', get at() { return mid(N.capeN, N.lvCove, 0.5); }, k: [56, 70, 88] },
  { id: 'trap-halcyon', name: 'Halcyon Bridge', get at() { return mid(N.capeS, N.lvSand, 0.5); }, k: [50, 64, 80] },
  { id: 'trap-mile', name: 'The Golden Mile', get at() { return mid(L2('ventura', 24, 7), L2('ventura', 24, 8), 0.5); }, k: [40, 52, 66] },
  { id: 'trap-silver', name: 'Silverspire avenue', get at() { return mid(L2('ventura', 13, 12), L2('ventura', 14, 12), 0.5); }, k: [36, 46, 58] },
  { id: 'trap-brick', name: 'Brickyard avenue', get at() { return mid(L2('ventura', 4, 17), L2('ventura', 4, 18), 0.5); }, k: [36, 46, 58] },
  { id: 'trap-marisol', name: 'Marisol avenue', get at() { return mid(L2('playa', 17, 1), L2('playa', 18, 1), 0.5); }, k: [38, 48, 60] },
  { id: 'trap-eastshore', name: 'Eastshore highway', get at() { return mid(N.lvEast, N.lvSouth, 0.6); }, k: [50, 64, 80] },
];

/** Twisty bits. at: about the middle; len: metres of road. */
export const DRIFTS = [
  { id: 'drift-bend', name: 'Westbend esses', at: [-4375, 1759], len: 300 },
  { id: 'drift-foot', name: 'Cinder foot', at: [285, -1319], len: 300 },
  { id: 'drift-slide', name: 'Cinder slide', at: [192, -1023], len: 280 },
  { id: 'drift-hills', name: 'Belvedere hairpins', at: [-4581, 2944], len: 300 },
  { id: 'drift-low', name: 'Lower Belvedere', at: [-3650, 3082], len: 300 },
  { id: 'drift-sky', name: 'Skywatch corner', at: [-2402, -2109], len: 300 },
  { id: 'drift-emberton', name: 'Emberton bends', at: [15, 842], len: 260 },
  { id: 'drift-crater', name: 'Crater shoulder', at: [641, -1242], len: 320 },
];
