// Fixed places the player can use. Positions are derived from the street grid
// so they exist on the map before their chunk is loaded.
import { DISTRICT, toWorld } from './terrain.js';
import { nodes, features } from './roads.js';

import { homeOf, LOTS } from '../data/homes.js';
import { garageAt } from '../data/plans.js';

export const SIDEWALK = 3.4;
export const SHOP_SIZE = { guns: [15, 13], clothes: [15, 13], mods: [20, 14], cars: [26, 14], store: [15, 13], spray: [20, 14], jewel: [15, 13], hospital: [34, 20], police: [26, 17], bank: [20, 17], club: [22, 18], home: [20, 16],
  casino: [32, 28], museum: [30, 25.4], pawn: [15, 13], pharmacy: [15, 13], diner: [19, 11.6], arcade: [18, 15], barber: [13, 12], depot: [24.4, 18], house: [24, 27], food: [14, 11], dock: [15, 19], lodge: [26, 15] };

// [district, block i, block j, side, kind, label]
const PLAN = [
  ['main', 9, 4, 's', 'guns'], ['main', 2, 6, 'n', 'guns'], ['main', 19, 7, 's', 'guns'], ['beach', 6, 0, 'n', 'guns'], ['docks', 3, 1, 's', 'guns'], ['maple', 3, 5, 's', 'guns'], ['orchard', 6, 2, 'n', 'guns'],
  ['mirage', 2, 5, 's', 'guns'], ['cane', 3, 2, 's', 'guns'], ['gannet', 2, 1, 's', 'guns'], ['pine', 1, 1, 's', 'guns'], ['ember', 1, 2, 's', 'guns'],
  ['main', 11, 3, 'n', 'clothes'], ['main', 4, 8, 's', 'clothes'], ['beach', 14, 0, 's', 'clothes'], ['mirage', 6, 1, 's', 'clothes'], ['maple', 10, 2, 'n', 'clothes'], ['gannet', 4, 1, 'n', 'clothes'],
  ['main', 13, 9, 's', 'mods'], ['foundry', 2, 2, 's', 'mods'], ['docks', 5, 2, 'n', 'mods'], ['mirage', 7, 5, 'n', 'mods'], ['orchard', 1, 7, 's', 'mods'], ['cane', 0, 2, 'n', 'mods'], ['gannet', 5, 0, 's', 'mods'], ['ember', 3, 0, 's', 'mods'],
  ['main', 15, 4, 's', 'cars'], ['mirage', 1, 1, 'n', 'cars'], ['maple', 12, 4, 's', 'cars'],
  ['main', 6, 3, 's', 'store'], ['main', 1, 2, 's', 'store'], ['main', 14, 11, 'n', 'store'], ['main', 20, 2, 'n', 'store'], ['main', 9, 12, 's', 'store'], ['beach', 3, 0, 's', 'store'], ['beach', 18, 0, 'n', 'store'], ['maple', 1, 1, 's', 'store'],
  ['maple', 8, 5, 'n', 'store'], ['orchard', 7, 8, 's', 'store'], ['orchard', 2, 1, 'n', 'store'], ['foundry', 6, 1, 'n', 'store'], ['docks', 6, 4, 's', 'store'], ['mirage', 7, 2, 'n', 'store'], ['cane', 1, 0, 's', 'store'], ['ember', 4, 2, 'n', 'store'], ['pine', 2, 2, 'n', 'store'], ['gannet', 1, 0, 'n', 'store'],
  ['main', 12, 7, 's', 'hospital'], ['maple', 5, 0, 's', 'hospital'], ['mirage', 5, 6, 'n', 'hospital'], ['cane', 3, 0, 's', 'hospital'], ['gannet', 3, 2, 'n', 'hospital'],
  ['main', 10, 8, 'n', 'police'], ['beach', 10, 0, 's', 'police'], ['mirage', 3, 5, 'n', 'police'], ['orchard', 7, 5, 'n', 'police'], ['cane', 4, 3, 'n', 'police'], ['ember', 0, 1, 's', 'police'],
  ['main', 13, 3, 's', 'bank'], ['mirage', 6, 4, 'n', 'bank'],
  ['main', 5, 5, 's', 'club'], ['main', 7, 4, 'n', 'club'], ['beach', 16, 0, 's', 'club'],
  ['main', 7, 9, 's', 'home', 'Tinsel Heights flat'], ['beach', 20, 1, 's', 'home', 'Coral Strand condo'], ['main', 11, 6, 'n', 'home', 'Crown penthouse'], ['key', 3, 1, 's', 'home', 'Palisade Key villa'], ['mirage', 1, 3, 's', 'home', 'Mirage Wells motel'], ['gannet', 6, 1, 's', 'home', 'Gannet Point cottage'], ['pine', 3, 0, 's', 'home', 'Highpine lodge'], ['ember', 2, 3, 's', 'home', 'Emberton bungalow'],
  // saved games remember homes by their place in this list, so newer places go at the end
  ['main', 8, 3, 's', 'spray'], ['main', 17, 6, 'n', 'spray'], ['main', 3, 10, 's', 'spray'], ['beach', 11, 1, 'n', 'spray'], ['docks', 4, 3, 's', 'spray'], ['foundry', 4, 1, 's', 'spray'], ['maple', 9, 3, 's', 'spray'], ['orchard', 4, 7, 'n', 'spray'], ['mirage', 2, 3, 's', 'spray'], ['cane', 2, 2, 's', 'spray'], ['ember', 1, 1, 's', 'spray'], ['gannet', 3, 1, 's', 'spray'], ['pine', 2, 1, 's', 'spray'],
  ['main', 12, 5, 's', 'jewel'], ['beach', 12, 0, 's', 'jewel'], ['mirage', 7, 4, 'n', 'jewel'], ['key', 4, 1, 's', 'jewel'],
  ['main', 20, 11, 's', 'bank', 'First Bank of Probably'], ['beach', 7, 1, 'n', 'bank', 'First Bank of Probably'], ['maple', 6, 1, 's', 'bank', 'First Bank of Probably'], ['orchard', 5, 6, 's', 'bank', 'First Bank of Probably'], ['cane', 1, 1, 's', 'bank', 'First Bank of Probably'], ['gannet', 2, 2, 's', 'bank', 'First Bank of Probably'],
  // casinos, museums and everything else with a door and something behind it
  ['mirage', 6, 3, 's', 'casino', 'Mirage Royale'], ['mirage', 2, 2, 'n', 'casino', 'Golden Gecko'], ['main', 6, 5, 's', 'casino', 'Lucky Thirteen'], ['beach', 4, 1, 's', 'casino', 'Golden Gecko'],
  ['main', 12, 10, 's', 'museum'], ['mirage', 4, 5, 's', 'museum'], ['gannet', 0, 1, 's', 'museum'],
  ['main', 4, 5, 'n', 'pawn'], ['main', 15, 10, 's', 'pawn'], ['beach', 9, 1, 'n', 'pawn'], ['docks', 2, 3, 's', 'pawn'], ['maple', 4, 4, 's', 'pawn'], ['orchard', 5, 8, 'n', 'pawn'], ['mirage', 8, 3, 's', 'pawn'], ['ember', 3, 2, 'n', 'pawn'],
  ['main', 2, 4, 's', 'pharmacy'], ['main', 17, 4, 'n', 'pharmacy'], ['main', 5, 10, 'n', 'pharmacy'], ['main', 10, 10, 's', 'pharmacy'], ['beach', 2, 1, 'n', 'pharmacy'], ['beach', 15, 1, 'n', 'pharmacy'], ['maple', 11, 4, 'n', 'pharmacy'], ['orchard', 3, 7, 's', 'pharmacy'], ['mirage', 1, 5, 's', 'pharmacy'], ['cane', 2, 0, 's', 'pharmacy'],
  ['main', 12, 1, 's', 'diner'], ['main', 19, 4, 's', 'diner'], ['main', 1, 8, 's', 'diner'], ['docks', 2, 1, 'n', 'diner'], ['foundry', 3, 3, 's', 'diner'], ['maple', 2, 3, 'n', 'diner'], ['orchard', 8, 4, 's', 'diner'], ['gannet', 5, 1, 's', 'diner'], ['pine', 1, 2, 'n', 'diner'], ['ember', 2, 2, 's', 'diner'],
  ['beach', 8, 0, 's', 'arcade'], ['beach', 17, 1, 'n', 'arcade'], ['main', 2, 2, 's', 'arcade'], ['main', 11, 11, 's', 'arcade'], ['mirage', 5, 1, 's', 'arcade'], ['maple', 7, 4, 's', 'arcade'],
  ['main', 3, 6, 's', 'barber'], ['main', 16, 3, 's', 'barber'], ['main', 11, 9, 'n', 'barber'], ['beach', 13, 0, 's', 'barber'], ['maple', 5, 5, 'n', 'barber'], ['orchard', 6, 7, 'n', 'barber'], ['mirage', 4, 1, 'n', 'barber'], ['cane', 1, 2, 'n', 'barber'],
  ['docks', 1, 2, 's', 'depot'], ['docks', 6, 1, 's', 'depot'], ['foundry', 1, 5, 's', 'depot'], ['foundry', 5, 2, 's', 'depot'], ['main', 19, 12, 's', 'depot'],
  ['beach', 1, 0, 's', 'food', 'Taco Tsunami'], ['beach', 19, 0, 's', 'food', 'Burger Volcano'], ['main', 15, 12, 's', 'food', 'Noodle Cannon'], ['main', 4, 0, 's', 'food', 'Burger Volcano'], ['main', 18, 5, 's', 'food', 'Taco Tsunami'], ['docks', 5, 4, 'n', 'food', 'Burger Volcano'], ['maple', 9, 5, 's', 'food', 'Noodle Cannon'], ['mirage', 5, 4, 's', 'food', 'Taco Tsunami'],
  ['maple', 0, 2, 's', 'house'], ['maple', 2, 4, 'n', 'house'], ['maple', 4, 1, 'n', 'house'], ['maple', 5, 3, 's', 'house'], ['maple', 9, 1, 's', 'house'], ['maple', 11, 2, 's', 'house'], ['maple', 13, 3, 'n', 'house'], ['maple', 10, 5, 's', 'house'],
  ['orchard', 0, 3, 's', 'house'], ['orchard', 1, 5, 'n', 'house'], ['orchard', 6, 4, 's', 'house'], ['orchard', 8, 6, 'n', 'house'], ['orchard', 2, 8, 's', 'house'], ['gannet', 0, 2, 'n', 'house'], ['gannet', 6, 2, 'n', 'house'], ['cane', 0, 0, 's', 'house'], ['cane', 4, 0, 's', 'house'], ['ember', 0, 3, 'n', 'house'], ['ember', 4, 0, 's', 'house'], ['pine', 0, 0, 's', 'house'],
  ['mirage', 0, 2, 's', 'house'], ['mirage', 8, 5, 'n', 'house'], ['key', 1, 1, 's', 'house', 'Villa'], ['key', 5, 0, 's', 'house', 'Villa'], ['key', 6, 1, 'n', 'house', 'Villa'],
  // more homes for sale, described in data/homes.js
  ['maple', 3, 3, 's', 'home', 'Cardigan Row house'], ['maple', 12, 1, 's', 'home', 'Maplewood family home'], ['orchard', 0, 6, 's', 'home', 'Orchard End'], ['orchard', 4, 2, 's', 'home', 'Vesper Lane villa'], ['cane', 3, 1, 's', 'home', 'Cane farmhouse'], ['mirage', 0, 4, 's', 'home', 'Dune Road casita'], ['key', 2, 0, 's', 'home', 'Flamingo villa'], ['main', 16, 8, 's', 'home', 'Old Quarter loft'],
  // three that have a block to themselves (world/estates.js)
  ['main', 10, 6, 's', 'home', 'Zenith penthouse'], ['mirage', 0, 0, 's', 'home', 'Nightfall bunker'], ['key', 4, 2, 's', 'home', 'Seventh Heaven'],
  // Los Ventura, the second island
  ['ventura', 12, 8, 's', 'guns'], ['ventura', 3, 12, 'n', 'guns'], ['ventura', 27, 19, 's', 'guns'], ['playa', 9, 0, 'n', 'guns'], ['vport', 4, 3, 's', 'guns'],
  ['ventura', 16, 12, 's', 'clothes'], ['ventura', 7, 12, 'n', 'clothes'], ['ventura', 24, 6, 's', 'clothes'], ['ventura', 30, 3, 'n', 'clothes'], ['playa', 18, 0, 's', 'clothes'], ['palmera', 3, 2, 's', 'clothes'],
  ['ventura', 1, 19, 's', 'mods'], ['ventura', 28, 9, 'n', 'mods'], ['ashworks', 4, 1, 's', 'mods'], ['vport', 2, 4, 'n', 'mods'], ['verde', 3, 2, 's', 'mods'],
  ['ventura', 18, 2, 's', 'cars'], ['ventura', 23, 13, 's', 'cars'],
  ['ventura', 2, 3, 's', 'store'], ['ventura', 8, 2, 'n', 'store'], ['ventura', 13, 1, 's', 'store'], ['ventura', 19, 16, 'n', 'store'], ['ventura', 9, 18, 's', 'store'], ['ventura', 4, 20, 'n', 'store'], ['ventura', 30, 15, 's', 'store'], ['ventura', 26, 5, 'n', 'store'], ['playa', 3, 1, 's', 'store'], ['playa', 25, 0, 'n', 'store'], ['verde', 12, 3, 's', 'store'], ['vport', 1, 2, 's', 'store'], ['ashworks', 1, 4, 'n', 'store'],
  ['ventura', 4, 14, 's', 'spray'], ['ventura', 18, 18, 'n', 'spray'], ['ventura', 29, 20, 's', 'spray'], ['ventura', 12, 2, 'n', 'spray'], ['ashworks', 3, 0, 'n', 'spray'], ['vport', 4, 6, 's', 'spray'], ['playa', 6, 1, 'n', 'spray'],
  ['ventura', 18, 10, 's', 'jewel'], ['ventura', 22, 7, 's', 'jewel'], ['ventura', 22, 14, 'n', 'jewel'], ['palmera', 4, 2, 'n', 'jewel'],
  ['ventura', 17, 3, 's', 'hospital'], ['ventura', 25, 19, 'n', 'hospital'], ['ventura', 2, 10, 's', 'hospital'], ['verde', 5, 1, 's', 'hospital'],
  ['ventura', 13, 14, 's', 'police'], ['ventura', 26, 8, 's', 'police'], ['ventura', 3, 7, 'n', 'police'], ['playa', 10, 0, 's', 'police'], ['vport', 2, 1, 'n', 'police'],
  ['ventura', 13, 9, 's', 'bank'], ['ventura', 19, 7, 'n', 'bank', 'First Bank of Probably'], ['ventura', 25, 3, 's', 'bank'], ['ventura', 9, 20, 'n', 'bank', 'First Bank of Probably'], ['verde', 11, 1, 'n', 'bank', 'First Bank of Probably'],
  ['ventura', 6, 10, 's', 'club'], ['ventura', 8, 14, 'n', 'club'], ['ventura', 21, 12, 's', 'club'], ['ventura', 21, 19, 'n', 'club'], ['playa', 14, 0, 's', 'club'],
  ['ventura', 22, 4, 's', 'casino', 'The Scarlet Comet'], ['ventura', 22, 10, 's', 'casino', 'The Ivory Tower'], ['ventura', 22, 17, 's', 'casino', 'The Thousand and Two'], ['ventura', 21, 6, 'n', 'casino', 'Double or Nothing'], ['playa', 20, 1, 's', 'casino', 'Double or Nothing'],
  ['ventura', 11, 7, 'n', 'museum'], ['ventura', 16, 18, 's', 'museum'], ['palmera', 1, 2, 's', 'museum'],
  ['ventura', 1, 13, 's', 'pawn'], ['ventura', 20, 8, 's', 'pawn'], ['ventura', 20, 15, 'n', 'pawn'], ['ventura', 7, 19, 'n', 'pawn'], ['ventura', 27, 13, 's', 'pawn'], ['playa', 22, 0, 'n', 'pawn'],
  ['ventura', 15, 8, 'n', 'pharmacy'], ['ventura', 10, 11, 's', 'pharmacy'], ['ventura', 29, 4, 's', 'pharmacy'], ['ventura', 5, 18, 'n', 'pharmacy'], ['ventura', 18, 20, 's', 'pharmacy'], ['playa', 7, 0, 'n', 'pharmacy'], ['verde', 14, 2, 'n', 'pharmacy'],
  ['ventura', 4, 10, 'n', 'diner'], ['ventura', 14, 3, 'n', 'diner'], ['ventura', 19, 13, 's', 'diner'], ['ventura', 28, 11, 's', 'diner'], ['ventura', 11, 20, 's', 'diner'], ['vport', 5, 1, 's', 'diner'], ['verde', 2, 3, 's', 'diner'],
  ['ventura', 17, 16, 's', 'arcade'], ['ventura', 9, 13, 's', 'arcade'], ['ventura', 23, 2, 'n', 'arcade'], ['ventura', 7, 17, 's', 'arcade'], ['playa', 11, 1, 'n', 'arcade'], ['playa', 16, 1, 'n', 'arcade'],
  ['ventura', 2, 11, 'n', 'barber'], ['ventura', 8, 10, 'n', 'barber'], ['ventura', 15, 17, 'n', 'barber'], ['ventura', 27, 3, 'n', 'barber'], ['ventura', 12, 20, 'n', 'barber'], ['playa', 4, 0, 's', 'barber'],
  ['vport', 1, 5, 's', 'depot'], ['vport', 4, 0, 's', 'depot'], ['ashworks', 5, 3, 's', 'depot'], ['ventura', 30, 18, 'n', 'depot'],
  ['ventura', 6, 16, 's', 'food', 'Noodle Cannon'], ['ventura', 13, 16, 's', 'food', 'Taco Tsunami'], ['ventura', 16, 14, 'n', 'food', 'Burger Volcano'], ['ventura', 21, 2, 's', 'food', 'Taco Tsunami'], ['ventura', 24, 15, 's', 'food', 'Noodle Cannon'], ['ventura', 3, 18, 's', 'food', 'Burger Volcano'], ['playa', 2, 0, 's', 'food', 'Taco Tsunami'], ['playa', 17, 0, 's', 'food', 'Burger Volcano'], ['playa', 26, 0, 's', 'food', 'Noodle Cannon'],
  ['verde', 1, 1, 's', 'house'], ['verde', 4, 3, 'n', 'house'], ['verde', 6, 4, 's', 'house'], ['verde', 10, 0, 's', 'house'], ['verde', 13, 1, 's', 'house'], ['verde', 15, 3, 'n', 'house'], ['verde', 16, 1, 's', 'house'], ['palmera', 5, 3, 's', 'house', 'Villa'], ['palmera', 0, 3, 'n', 'house', 'Villa'],
  ['ventura', 18, 7, 's', 'home', 'Silverspire sky suite'], ['ventura', 9, 10, 's', 'home', 'Velvet Quarter studio'], ['palmera', 3, 3, 's', 'home', 'Palmera villa'],
];
export const LABEL = { guns: 'Loud Hardware', clothes: 'Second Skin', mods: 'Wrench & Flame', spray: 'Second Coat', jewel: 'Vanderglint', cars: 'Halcyon Motor Haus', store: 'Nite Owl Mart', hospital: 'Mercy Point Hospital', police: 'Island Police', bank: 'Bellwether Bank', club: 'Nightclub', home: 'Safehouse', gas: 'Zip Fuel', race: 'Cinder Ring',
  casino: 'Casino', museum: 'Halcyon Museum', pawn: 'Pawn King', pharmacy: 'Placebo Plus', diner: '24H Diner', arcade: 'Tidepool Arcade', barber: 'Ink & Iron', depot: 'Dropkick Parcels', food: 'Food truck', house: 'Somebody’s house', lodge: 'Frostback Ridge' };

/** Frontage and depth of a place. */
export const sizeOf = (p) => (p.kind === 'home' ? LOTS[homeOf(p.label).lot] : SHOP_SIZE[p.kind]), estateOf = (pl) => pl.find((p) => p.kind === 'home' && homeOf(p.label).lot === 'estate');

export const pois = [];
export const poiByBlock = new Map();
/** How far along the street the ramp under the Mirage Royale comes up, from the middle of its front. */
export const DOCKX = -8.5;
/** Where cars drive in, in metres along the front of the shop. The kerb there stays free of posts, trees and parked cars. */
const BAYS = { spray: [-5.2], mods: [-5.4, 0.6], depot: [-8.6, -2.4], dock: [0] }, DRIVE = { spire: [25.6, 31, 36.4], bunker: [-1.8, 1.8], cloud: [-51, -45, -39, -33] }, drives = [];
const baysOf = (kind, label) => { if (kind !== 'home') return BAYS[kind] || []; const D = homeOf(label), x = D.site ? null : garageAt(label); return D.site ? DRIVE[D.site] : x === null ? [] : [x]; };
export const bayAt = (p, u) => baysOf(p.kind, p.label).some((b) => Math.abs(u - p.cu - (p.side === 's' ? b : -b)) < 3.7);
/** Would a car standing at this kerb be in the way of a drive? */
export const inDrive = (x, z) => drives.some((q) => { const dx = x - q.x, dz = z - q.z, f = dx * q.fx + dz * q.fz; return f > -2 && f < 8 && Math.abs(dx * q.fz - dz * q.fx) < 5.6; });

/** Curb-to-curb rectangle of a block in grid coordinates. */
export function blockRect(d, i, j, i1 = i + 1, j1 = j + 1) {
  return [d.us[i] + d.wu[i] / 2, d.vs[j] + d.wv[j] / 2, d.us[i1] - d.wu[i1] / 2, d.vs[j1] - d.wv[j1] / 2];
}
export function buildPois() {
  if (pois.length) return;
  for (const [did, i, j, side, kind, label] of PLAN) {
    const d = DISTRICT[did]; if (!d.us || i >= d.nu || j >= d.nv) continue;
    const [u0, v0, , v1] = blockRect(d, i, j), [w] = sizeOf({ kind, label });
    const cu = LOTS.estate === sizeOf({ kind, label }) ? (u0 + blockRect(d, i, j)[2]) / 2 : u0 + SIDEWALK + 1 + w / 2, v = side === 's' ? v1 - SIDEWALK * 0.55 : v0 + SIDEWALK * 0.55, p = toWorld(d, cu, v, [0, 0]);
    const s = side === 's' ? 1 : -1, face = toWorld({ cx: 0, cz: 0, cos: d.cos, sin: d.sin }, 0, s, [0, 0]);
    const poi = { id: pois.length, kind, label: label || LABEL[kind], x: p[0], z: p[1], y: d.elev + 0.15, fx: face[0], fz: face[1], d, i, j, side, cu };
    for (const b of baysOf(kind, label)) { const q = toWorld(d, cu + b * s, v, [0, 0]); drives.push({ x: q[0], z: q[1], fx: face[0], fz: face[1] }); }
    pois.push(poi); const k = `${did}:${i},${j}`; (poiByBlock.get(k) || poiByBlock.set(k, []).get(k)).push(poi);
  }
  // where the Mirage Royale gets its deliveries: on the far side of the same block, and on no map (world/jackpot.js)
  { const q = pois.find((p) => p.kind === 'casino' && p.label === 'Mirage Royale'); if (q) { const d = q.d, v = blockRect(d, q.i, q.j)[1] + SIDEWALK * 0.55, cu = q.cu + DOCKX, p = toWorld(d, cu, v, [0, 0]), f = toWorld({ cx: 0, cz: 0, cos: d.cos, sin: d.sin }, 0, -1, [0, 0]); poiByBlock.get(`${d.id}:${q.i},${q.j}`).push({ kind: 'dock', label: '', x: p[0], z: p[1], d, i: q.i, j: q.j, side: 'n', cu }); drives.push({ x: p[0], z: p[1], fx: f[0], fz: f[1] }); } }
  for (const f of features) { // roadside shops sit 8.5 m in front of the feature centre
    if (f.type !== 'gas' && f.type !== 'store' && f.type !== 'diner') continue;
    const fx = -Math.sin(f.ang), fz = Math.cos(f.ang), off = f.type === 'gas' ? -4.2 : f.type === 'diner' ? 3.4 : 7.4;
    f.poi = { id: pois.length, kind: f.type, label: LABEL[f.type], x: f.x + fx * off, z: f.z + fz * off, y: f.y + 0.1, fx, fz, feature: f }; pois.push(f.poi);
  }
  for (const f of features) if (f.type === 'lodge') { const fx = -Math.sin(f.ang), fz = Math.cos(f.ang); f.poi = { id: pois.length, kind: 'lodge', label: LABEL.lodge, x: f.x + fx * 7.9, z: f.z + fz * 7.9, y: f.y + 0.1, fx, fz, feature: f }; pois.push(f.poi); }
}
export const poisOf = (kind) => pois.filter((p) => p.kind === kind);
export function nearestPoi(x, z, kinds) { let b = null, bd = Infinity; for (const p of pois) { if (kinds && !kinds.includes(p.kind)) continue; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; } } return b; }
