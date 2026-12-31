// The hand-drawn plan of Heat Island and Los Ventura. Everything here is original geography:
// metres, x = east, z = south, y = up. Heat Island lies around the origin, Los Ventura to the
// south-east of it. The world is a square 18.4 km on a side; -HALF is its western and northern edge.

export const WORLD = 18432, HALF = 6144, CHUNK = 256, NC = WORLD / CHUNK;
/** The far edge, and the middle of the square. */
export const FAR = WORLD - HALF, MID = FAR - WORLD / 2;
export const SEED = 4077;

/** Coastline control points, clockwise from the north-west. */
export const COAST = [
  [-3500, -4950], [-2600, -5300], [-1500, -5560], [-300, -5300], [900, -5450], [2100, -5050], [2900, -4500],
  [3700, -4850], [4800, -4750], [5250, -3800], [4900, -2900], [4500, -2200], [4950, -1300],
  [5550, -300], [5500, 900], [5100, 1900], [4500, 2650], [4700, 3250], [5350, 3700], [5250, 4600],
  [4400, 5150], [3300, 5000], [2700, 4950], [2250, 5180], [1700, 5250], [1250, 5330],
  [700, 5290], [0, 5330], [-900, 5310], [-1700, 5230], [-2300, 4900], [-2650, 4450], [-3300, 4350],
  [-4200, 4450], [-4950, 3750], [-5300, 2700], [-5560, 1500], [-5350, 400], [-5650, -700],
  [-5250, -1800], [-5450, -2900], [-4850, -3950], [-4200, -4550],
];

/** The coast of the second island, clockwise from its north-west. */
export const COAST2 = [
  [6880, 860], [7550, 520], [8500, 420], [9600, 560], [10600, 380], [11400, 640], [11780, 1350],
  [11640, 2250], [11800, 3150], [11680, 4050], [11180, 4660], [10500, 4800], [9400, 4815], [8300, 4800],
  [7450, 4680], [6780, 4180], [6480, 3500], [6590, 2700], [6430, 1900],
];

/** Offshore land: x, z, radii, height */
export const ISLETS = [
  { name: 'Palisade Key', x: -3560, z: 5230, rx: 760, rz: 360, h: 6 },
  { name: "Smuggler's Tooth", x: 5650, z: -5350, rx: 300, rz: 240, h: 46 },
  { name: 'Lantern Rock', x: -5650, z: 5350, rx: 230, rz: 200, h: 34 },
  { name: 'The Crumbs', x: 2050, z: 5830, rx: 170, rz: 90, h: 9 },
  { name: 'The Crumbs', x: 2420, z: 5900, rx: 110, rz: 80, h: 7 },
  { name: 'Hermit Isle', x: -5750, z: -4700, rx: 280, rz: 260, h: 40 },
];

/** Sea-level river through the city: x, z, half-width */
export const RIVER = [
  [1120, 5700, 210], [1085, 5000, 120], [1060, 4500, 92], [1030, 3900, 84], [1040, 3300, 78],
  [1010, 2800, 72], [1080, 2300, 66], [1330, 1850, 60], [1650, 1480, 60], [1800, 1200, 120],
];

export const LAKES = [
  { name: 'Lake Mercer', x: -2350, z: -420, r: 520, level: 62, depth: 14 },
  { name: 'Mirror Tarn', x: -1950, z: -3150, r: 190, level: 268, depth: 9 },
];

export const VOLCANO = { name: 'Mount Cinder', x: 1650, z: -1750, h: 760, r: 2150, crater: 190 };

/** Mountain ridges: polyline, height, falloff width */
export const RANGES = [
  { pts: [[-4300, -2700], [-3500, -3150], [-2600, -3000], [-1700, -3500], [-700, -3350], [100, -3700]], h: 640, w: 780 },
  { pts: [[-3000, -2200], [-2700, -1700], [-1900, -1500]], h: 300, w: 560 },
  { pts: [[2700, -3300], [2300, -2900]], h: 260, w: 560 },
  { pts: [[-4700, 2300], [-4350, 2850], [-3900, 3300]], h: 235, w: 480 },   // Belvedere Hills
  { pts: [[2600, 1500], [2950, 2100], [2900, 2700]], h: 170, w: 420 },
];

/**
 * Street grids. nu x nv blocks of pitch du x dv, rotated by ang.
 * Elevations are flat inside a grid and blend into the hills around it.
 */
export const DISTRICTS = [
  { id: 'main', name: 'Port Halcyon', cx: -420, cz: 3790, ang: -0.05, nu: 22, nv: 14, du: 108, dv: 102, elev: 13, style: 'city', ave: 3 },
  { id: 'beach', name: 'Coral Strand', cx: -560, cz: 4890, ang: -0.02, nu: 22, nv: 3, du: 106, dv: 88, elev: 6, style: 'beach', ave: 4 },
  { id: 'docks', name: 'Ironside Docks', cx: 1790, cz: 4560, ang: 0.07, nu: 8, nv: 7, du: 128, dv: 118, elev: 6, style: 'docks', ave: 4 },
  { id: 'foundry', name: 'Foundry Flats', cx: 1810, cz: 3270, ang: 0.05, nu: 8, nv: 8, du: 128, dv: 114, elev: 14, style: 'industrial', ave: 4 },
  { id: 'maple', name: 'Maple Rise', cx: -250, cz: 2210, ang: 0.13, nu: 14, nv: 7, du: 126, dv: 100, elev: 26, style: 'suburb', ave: 4 },
  { id: 'orchard', name: 'Orchard Park', cx: -2560, cz: 3260, ang: -0.24, nu: 9, nv: 10, du: 122, dv: 100, elev: 20, style: 'suburb', ave: 4 },
  { id: 'mirage', name: 'Mirage Wells', cx: 3950, cz: 380, ang: 0.24, nu: 9, nv: 7, du: 122, dv: 108, elev: 44, style: 'casino', ave: 3 },
  { id: 'cane', name: 'Canebrake', cx: -3950, cz: 560, ang: 0.09, nu: 5, nv: 4, du: 112, dv: 98, elev: 48, style: 'town', ave: 2 },
  { id: 'ember', name: 'Emberton', cx: -300, cz: 900, ang: -0.16, nu: 5, nv: 4, du: 112, dv: 98, elev: 38, style: 'town', ave: 2 },
  { id: 'gannet', name: 'Gannet Point', cx: -1350, cz: -4950, ang: -0.08, nu: 7, nv: 3, du: 104, dv: 92, elev: 24, style: 'harbor', ave: 3 },
  { id: 'pine', name: 'Highpine', cx: -1000, cz: -1850, ang: 0.22, nu: 4, nv: 3, du: 108, dv: 96, elev: 112, style: 'alpine', ave: 2 },
  { id: 'camp', name: 'Camp Halberd', cx: 4080, cz: -3800, ang: 0.06, nu: 6, nv: 5, du: 150, dv: 132, elev: 46, style: 'military', ave: 3 },
  { id: 'key', name: 'Palisade Key', cx: -3560, cz: 5230, ang: 0.0, nu: 8, nv: 3, du: 120, dv: 104, elev: 5.5, style: 'luxury', ave: 9 },
  { id: 'air', name: 'Halcyon International', cx: 3760, cz: 4080, ang: 0.0, nu: 1, nv: 1, du: 2300, dv: 1000, elev: 14, style: 'airport', ave: 9 },
  // Los Ventura; new grids go last, streets are numbered in this order
  { id: 'ventura', name: 'Los Ventura', cx: 9400, cz: 2900, ang: 0.03, nu: 32, nv: 22, du: 104, dv: 98, elev: 13, style: 'city', ave: 4 },
  { id: 'playa', name: 'Playa Ventura', cx: 9365, cz: 4390, ang: 0.01, nu: 28, nv: 3, du: 106, dv: 88, elev: 6, style: 'beach', ave: 4 },
  { id: 'vport', name: 'Port Ventura', cx: 7135, cz: 3420, ang: 0.02, nu: 6, nv: 9, du: 124, dv: 112, elev: 6, style: 'docks', ave: 3 },
  { id: 'ashworks', name: 'The Ashworks', cx: 7220, cz: 2130, ang: 0.03, nu: 6, nv: 6, du: 126, dv: 112, elev: 11, style: 'industrial', ave: 3 },
  { id: 'verde', name: 'Vista Verde', cx: 8990, cz: 1250, ang: 0.03, nu: 17, nv: 5, du: 120, dv: 96, elev: 24, style: 'suburb', ave: 4 },
  { id: 'palmera', name: 'Palmera Heights', cx: 10850, cz: 1160, ang: 0.1, nu: 7, nv: 5, du: 122, dv: 104, elev: 44, style: 'luxury', ave: 9 },
];
export const VENTURA = new Set(['ventura', 'playa', 'vport', 'ashworks', 'verde', 'palmera']);

/**
 * Merged block areas inside a grid: [district, i0, j0, i1, j1, type, name].
 * Streets inside the rectangle are removed and the area is one big lot.
 */
export const SPECIAL = [
  ['main', 3, 1, 6, 4, 'park', 'Founders Park'],
  ['main', 17, 9, 20, 12, 'stadium', 'The Cauldron'],
  ['main', 10, 5, 12, 6, 'plaza', 'Isotherm Plaza'],
  ['main', 14, 1, 16, 2, 'park', 'Pocket Green'],
  ['main', 1, 10, 3, 11, 'park', 'Lantern Garden'],
  ['main', 8, 11, 9, 12, 'park', 'Union Square'],
  ['beach', 12, 1, 14, 2, 'plaza', 'Strand Plaza'],
  ['maple', 6, 2, 8, 4, 'park', 'Maple Green'],
  ['orchard', 3, 3, 5, 6, 'golf', 'Orchard Fields'],
  ['mirage', 3, 2, 6, 4, 'casino', 'The Mirage Royale'],
  ['foundry', 4, 4, 6, 6, 'refinery', 'Halcyon Refining'],
  ['docks', 0, 5, 8, 7, 'containers', 'Ironside Terminal'],
  ['camp', 0, 0, 6, 2, 'airstrip', 'Halberd Airstrip'],
  ['cane', 2, 1, 3, 2, 'park', 'Harvest Green'],
  ['ember', 2, 1, 3, 2, 'park', 'Emberton Commons'],
  ['ventura', 5, 5, 10, 9, 'park', 'Dominion Park'],
  ['ventura', 26, 15, 29, 18, 'stadium', 'The Copperdome'],
  ['ventura', 14, 10, 16, 11, 'plaza', 'Meridian Plaza'],
  ['ventura', 21, 3, 24, 5, 'casino', 'The Scarlet Comet'],
  ['ventura', 21, 9, 24, 11, 'casino', 'The Ivory Tower'],
  ['ventura', 21, 16, 24, 18, 'casino', 'The Thousand and Two'],
  ['ventura', 11, 18, 13, 19, 'park', 'Magnolia Square'],
  ['ventura', 28, 6, 30, 8, 'park', 'Eastgate Gardens'],
  ['ventura', 2, 16, 4, 17, 'park', 'Tinker’s Green'],
  ['playa', 12, 1, 15, 3, 'fair', 'Wonderwharf'],
  ['playa', 22, 1, 24, 2, 'plaza', 'Marisol Plaza'],
  ['vport', 0, 7, 6, 9, 'containers', 'Ventura Terminal'],
  ['ashworks', 2, 2, 4, 4, 'refinery', 'Ventura Smelting'],
  ['verde', 7, 1, 10, 3, 'park', 'Verde Commons'],
];

/** Rural junctions and landmarks that roads meet at. */
export const JUNCTIONS = {
  northGate: [-420, 2920],        // interchange north of the city
  canalW: [-2050, 4350],
  hillFoot: [-3350, 3700],
  hillTop: [-4230, 3260],         // Belvedere lookout
  westBend: [-4700, 1900],
  farmX: [-3350, 1350],
  lakeS: [-2500, 420],
  lakeE: [-1450, -300],
  valley: [600, 1350],
  cinderW: [300, -1200],
  cinderBase: [560, -1330],       // foot of the spiral road (top is computed)
  passN: [-1015, -2372], ski: [-1254, -2496],
  woodsW: [-4500, -900],
  woodsN: [-4980, -3180],
  skywatch: [-2340, -2330],       // observatory
  northE: [1100, -4750],
  eastPass: [2750, -3850],
  dune1: [4300, -1500],
  dune2: [3070, -330],
  ringTrack: [2950, 900],         // Cinder Ring circuit gate
  desertS: [4350, 1750],
  bayE: [2980, 3400],
  farmN: [-4350, -200],
  mesa: [3900, -700],
  cane2: [-2650, 1900],
  cliff: [-4880, 3120],
  capeE: [5010, 1610],            // where the Ventura Bridge leaves Heat Island
  lvWest: [6960, 1290],           // and where it lands
  lvNorth: [10080, 800], lvEast: [11440, 2350], lvSouth: [11290, 4060], lvSand: [7330, 4350],
  capeN: [5340, 470], lvCove: [7560, 730],   // the Mirage Bridge in the north
  capeS: [5060, 4790],            // the Halcyon Bridge in the south; it lands at lvSand
};

/**
 * Road links between grid gates ("district:i,j") and junctions.
 * Types: highway (4 lanes), road (2 lanes), dirt.
 */
export const LINKS = [
  // city to neighbours, short direct connectors
  ['main:2,14', 'beach:3,0', 'avenue', 'direct'], ['main:7,14', 'beach:8,0', 'street', 'direct'],
  ['main:12,14', 'beach:13,0', 'avenue', 'direct'], ['main:17,14', 'beach:18,0', 'street', 'direct'],
  ['main:22,14', 'beach:22,0', 'street', 'direct'],
  // river bridges
  ['main:22,3', 'foundry:0,4', 'avenue', 'bridge'], ['main:22,9', 'foundry:0,8', 'avenue', 'bridge'],
  ['beach:22,1', 'docks:0,3', 'avenue', 'bridge'], ['main:22,12', 'docks:0,1', 'street', 'bridge'],
  ['foundry:2,8', 'docks:2,0', 'avenue', 'direct'], ['foundry:6,8', 'docks:6,0', 'street', 'direct'],
  // north side
  ['main:9,0', 'northGate', 'highway', 'direct'], ['northGate', 'maple:6,7', 'highway', 'direct'],
  ['main:18,0', 'maple:12,7', 'street', 'direct'], ['main:3,0', 'maple:1,7', 'street', 'direct'],
  ['northGate', 'foundry:0,1', 'highway', 'bridge'],
  ['maple:14,4', 'foundry:3,0', 'road', 'bridge'],
  // west side
  ['main:0,3', 'orchard:9,4', 'avenue', 'direct'], ['main:0,9', 'orchard:9,8', 'street', 'direct'],
  ['main:0,12', 'canalW', 'road'], ['canalW', 'orchard:6,10', 'road'], ['canalW', 'beach:0,1', 'road'],
  ['orchard:0,6', 'hillFoot', 'road'], ['maple:0,3', 'orchard:6,0', 'highway'],
  ['hillFoot', 'hillTop', 'road'], ['hillTop', 'cliff', 'road'], ['cliff', 'westBend', 'road'],
  ['hillFoot', 'cane2', 'road'], ['orchard:3,0', 'cane2', 'road'],
  ['canalW', 'key:7,0', 'avenue', 'bridge'],
  // west coast highway
  ['orchard:0,2', 'farmX', 'highway'], ['farmX', 'cane:4,4', 'highway'], ['westBend', 'cane:1,4', 'road'], ['cane2', 'farmX', 'road'],
  ['cane:2,0', 'farmN', 'highway'], ['farmN', 'woodsW', 'highway'], ['woodsW', 'woodsN', 'highway'],
  ['woodsN', 'gannet:0,2', 'highway'], ['cane:5,2', 'lakeS', 'road'], ['farmX', 'lakeS', 'road'],
  // centre
  ['maple:4,0', 'ember:2,4', 'highway'], ['maple:11,0', 'valley', 'road'], ['ember:5,2', 'valley', 'road'],
  ['ember:1,0', 'lakeE', 'highway'], ['lakeS', 'ember:0,2', 'road'], ['lakeS', 'lakeE', 'road'],
  ['lakeE', 'pine:1,3', 'highway'], ['pine:2,0', 'passN', 'highway'], ['passN', 'northE', 'highway', 'route', [[-700, -2350], [400, -2700], [1240, -3220], [1450, -3900]]],
  ['passN', 'skywatch', 'road'], ['skywatch', 'woodsW', 'dirt'],
  ['ember:4,0', 'cinderW', 'road'], ['cinderW', 'cinderBase', 'road'], ['cinderBase', 'cinderTop', 'road', 'spiral'], ['cinderW', 'pine:4,1', 'road'],
  // north and north-east coast
  ['gannet:7,1', 'northE', 'highway'], ['northE', 'eastPass', 'highway'], ['eastPass', 'camp:0,4', 'highway'],
  ['eastPass', 'dune1', 'road'], ['camp:4,5', 'dune1', 'highway'],
  // desert
  ['dune1', 'mesa', 'highway'], ['mesa', 'mirage:4,0', 'highway'], ['mesa', 'dune2', 'dirt'],
  ['dune2', 'mirage:0,2', 'road'], ['dune2', 'valley', 'road'], ['dune2', 'cinderW', 'dirt'],
  ['mirage:0,5', 'ringTrack', 'road'], ['ringTrack', 'valley', 'road'],
  ['mirage:5,7', 'desertS', 'highway'], ['desertS', 'bayE', 'highway'], ['ringTrack', 'bayE', 'road'],
  ['bayE', 'foundry:8,3', 'highway'], ['bayE', 'air:gate', 'highway', 'direct'], ['docks:8,1', 'air:gateW', 'avenue', 'direct'],
  // up to the ski resort (world/resort.js); last, so that everything beside the older roads stays where it is
  ['passN', 'ski', 'road', 'route', [[-1070, -2432], [-1170, -2468]]],
  // Los Ventura: the bridge, then everything on the other side
  ['desertS', 'capeE', 'highway'], ['capeE', 'lvWest', 'highway', 'bridge'],
  ['ventura:4,22', 'playa:4,0', 'street', 'direct'], ['ventura:8,22', 'playa:8,0', 'avenue', 'direct'], ['ventura:12,22', 'playa:12,0', 'avenue', 'direct'],
  ['ventura:16,22', 'playa:16,0', 'avenue', 'direct'], ['ventura:20,22', 'playa:20,0', 'avenue', 'direct'], ['ventura:24,22', 'playa:24,0', 'street', 'direct'],
  ['ventura:0,10', 'vport:6,2', 'avenue', 'direct'], ['ventura:0,14', 'vport:6,6', 'avenue', 'direct'],
  ['ventura:0,2', 'ashworks:6,3', 'avenue', 'direct'], ['ventura:0,5', 'ashworks:6,5', 'street', 'direct'],
  ['ashworks:3,6', 'vport:3,0', 'avenue', 'direct'], ['ashworks:0,6', 'vport:0,0', 'street', 'direct'],
  ['verde:4,5', 'ventura:4,0', 'avenue', 'direct'], ['verde:8,5', 'ventura:8,0', 'avenue', 'direct'], ['verde:12,5', 'ventura:12,0', 'avenue', 'direct'], ['verde:16,5', 'ventura:16,0', 'street', 'direct'],
  ['palmera:0,3', 'verde:17,3', 'avenue', 'direct'], ['palmera:1,5', 'ventura:24,0', 'avenue', 'direct'], ['palmera:4,5', 'ventura:28,0', 'street', 'direct'],
  ['lvWest', 'ashworks:0,0', 'highway', 'direct'], ['lvWest', 'verde:0,2', 'highway', 'direct'],
  ['verde:13,0', 'lvNorth', 'road'], ['lvNorth', 'palmera:0,0', 'road'],
  ['palmera:7,3', 'lvEast', 'highway'], ['lvEast', 'ventura:32,6', 'highway', 'direct'], ['lvEast', 'lvSouth', 'highway'],
  ['lvSouth', 'ventura:32,18', 'avenue', 'direct'], ['lvSouth', 'playa:28,1', 'highway', 'direct'],
  ['vport:3,9', 'lvSand', 'road', 'direct'], ['lvSand', 'playa:0,1', 'road', 'direct'],
  // two more bridges; last again, so that nothing beside the older roads moves
  ['mirage:9,3', 'capeN', 'highway'], ['capeN', 'lvCove', 'highway', 'bridge'], ['lvCove', 'verde:4,0', 'highway', 'direct'],
  ['docks:8,4', 'capeS', 'avenue', 'route', [[2480, 4760], [3700, 4800]]], ['capeS', 'lvSand', 'avenue', 'bridge'],
];

/** Lane layout per road type. Widths in metres. */
export const ROAD_TYPES = {
  street: { width: 11, lanes: 1, laneW: 3.3, offs: [1.9], speed: 13, layer: 'street', grade: 0.12, shoulder: 5 },
  avenue: { width: 17, lanes: 2, laneW: 3.4, offs: [2.1, 5.6], speed: 17, layer: 'avenue', grade: 0.1, shoulder: 6 },
  highway: { width: 19, lanes: 2, laneW: 3.6, offs: [2.3, 6.0], speed: 27, layer: 'highway', grade: 0.085, shoulder: 7 },
  road: { width: 10.5, lanes: 1, laneW: 3.4, offs: [1.9], speed: 19, layer: 'road', grade: 0.115, shoulder: 5 },
  dirt: { width: 8, lanes: 1, laneW: 3, offs: [1.6], speed: 12, layer: 'dirt', grade: 0.17, shoulder: 4 },
};

/** Named areas for the HUD. First match wins; checked after street grids. */
export const AREAS = [
  { name: 'Mirage Bridge', x: 6450, z: 600, r: 640 },
  { name: 'Mount Cinder', x: 1650, z: -1750, r: 1150 },
  { name: 'Cinder Ring', x: 2650, z: 1080, r: 420 },
  { name: 'Lake Mercer', x: -2350, z: -420, r: 640 },
  { name: 'Frostback Ridge', x: -1120, z: -3010, r: 780 },
  { name: 'Mirror Tarn', x: -1950, z: -3150, r: 260 },
  { name: 'Skywatch Observatory', x: -2653, z: -2090, r: 180 },
  { name: 'Belvedere Hills', x: -4250, z: 3000, r: 950 },
  { name: 'Frostback Range', x: -2300, z: -3150, r: 1500 },
  { name: 'Timberline', x: -4300, z: -2200, r: 1500 },
  { name: 'Scorch Flats', x: 4100, z: -200, r: 2300 },
  { name: 'Greenbelt', x: -3600, z: 900, r: 1500 },
  { name: 'Coral Beach', x: -500, z: 5230, r: 1300 },
  { name: 'Gannet Coast', x: 200, z: -4900, r: 1900 },
  { name: 'Ember Valley', x: 600, z: 700, r: 1700 },
  { name: 'Smuggler\'s Tooth', x: 5650, z: -5350, r: 400 },
  { name: 'Lantern Rock', x: -5650, z: 5350, r: 350 },
  { name: 'Hermit Isle', x: -5750, z: -4700, r: 400 },
  { name: 'Halcyon Bridge', x: 6150, z: 4580, r: 900 },
  { name: 'Ventura Bridge', x: 5990, z: 1450, r: 880 },
  { name: 'Marisol Beach', x: 9400, z: 4700, r: 1700 },
  { name: 'Eastshore', x: 11500, z: 3000, r: 900 },
];

/** Neighbourhood names inside the main grid, by block ranges. */
export const HOODS = {
  main: [
    [8, 2, 16, 9, 'Crown District'], [0, 0, 8, 7, 'Lantern Row'], [0, 7, 8, 14, 'Tinsel Heights'],
    [16, 0, 22, 8, 'Riverside'], [8, 9, 17, 14, 'Old Quarter'], [16, 8, 22, 14, 'Cauldron Yards'], [8, 0, 16, 2, 'North End'],
  ],
  ventura: [
    [20, 1, 25, 21, 'The Golden Mile'], [11, 6, 20, 15, 'Silverspire'], [0, 9, 5, 22, 'Brickyard'], [5, 9, 11, 16, 'Velvet Quarter'], [5, 16, 14, 22, 'Little Harbor'],
    [14, 15, 20, 22, 'Marquee Row'], [25, 12, 32, 22, 'Copperside'], [25, 0, 32, 12, 'Eastgate'], [11, 0, 20, 6, 'Upper Silverspire'], [0, 0, 11, 9, 'Parkside'],
  ],
};

/** Cinder Ring race circuit centreline (closed). */
export const CIRCUIT = {
  name: 'Cinder Ring', width: 15, elev: 52,
  pts: [[2860, 960], [2760, 1240], [2620, 1330], [2520, 1230], [2570, 1100], [2470, 1010], [2330, 1070], [2230, 1010], [2250, 860], [2400, 800], [2560, 850], [2690, 760], [2830, 800]],
};

export const SPAWN = { x: -868, z: 5034, yaw: -1.32 };
