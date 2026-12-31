// Floor plans. x runs from left to right as seen from the street, z from the back (minus) to the street (plus), in metres.
// a, b: half width and half depth. door: x of the front door. lv: the storeys from the ground up, each with
//   t: ['|', x, doors, left, right] or ['-', z, doors, back, front]. doors: a place, a list of places or [place, width],
//      'open' for no wall at all, null for a wall without a door. A room is a string of things joined with + (see
//      MAKE in world/rooms.js), or [string, options]. 'solid' is closed off, 'void' has no floor, 'court' has no roof.
//   st: stairs up from here: [x, z, direction]. r: the outline when it is smaller than the house. back: more doors to the outside.
// Estates also have: tw (half the tower they stand on), up or deep (metres above or below the street), gate (width and height
//   of the front door), park (covered places outside), boast (what the agent says first).
// S: the taste of whoever lived there. Options of a room: w wall, f floor, ft its colour, win windows, l lamps, k wall covering.
export const PLANS = {
  // one shabby room, and neighbours one can hear
  'Mirage Wells motel': {
    a: 9.7, b: 7.4, door: 3.0, w: ['#d8c48f'],
    S: { floor: 'carpet', ft: [1.5, 0.95, 0.55], sofa: 'box', sc: '#c96f3a', cc: '#c96f3a', bed: 'plain', bc: '#2f7f86', wood: '#7a5230', lamp: 'panel', tv: 'old', old: true, kit: '#d9b45a', top: '#8a5a3a', table: 'wood', cur: '#c96f3a', dado: '#a8683a', green: ['snake'], art: ['art7', 'art2'], win: 'std', wet: '#e8c9a0' },
    lv: [{ t: ['|', -3.2, null, 'solid', ['|', 4.2, 1.4, ['-', -1.0, -1.6, ['-', -4.0, null, 'solid', ['|', 0.2, null, ['bath', { tub: false }], 'solid']], 'bed+snug+kitchen+closet+safe+juke+papers'], ['-', 0.5, null, 'solid', 'garage']]] }],
  },
  // neon, pallets and a machine that eats coins
  'Tinsel Heights flat': {
    a: 9.7, b: 7.4, door: 2.6, w: ['#4a3a5e', '#3a4a63'],
    S: { floor: 'lino', ft: [0.42, 0.42, 0.5], sofa: 'pallet', sc: '#4a6b7a', bc: '#d6254d', bed: 'pallet', wood: '#5a4636', lamp: 'strip', glow: [1, 0.72, 0.95], table: 'crate', kit: '#26282e', top: '#e8e8e8', cur: 'blind', green: ['snake', 'cactus'], pot: '#d6254d', art: ['art3', 'art5', 'art1'], neon: [1, 0.16, 0.6], win: 'std', wet: '#3f4a63', trim: '#17181b' },
    lv: [{ t: ['|', 4.0, 1.6, ['-', -1.4, [[-6.4, 1.1]], ['|', -3.4, -2.7, 'bed+closet+safe+neon', ['-', -4.0, null, 'solid', ['|', 0.4, null, ['bath', { tub: false }], 'solid']]], 'living+kitchen+juke+arcade+papers+rack+cups+neon'], ['-', 0.5, null, 'solid', 'garage']] }],
  },
  // a long table for people who get up at five
  'Cane farmhouse': {
    a: 10.8, b: 6.6, door: 1.2, w: ['#efe6cf', '#e3dcc0', '#dfe5d3'],
    S: { floor: 'parquet', ft: [1.1, 0.85, 0.62], sofa: 'wing', sc: '#8a4a2a', cc: '#5a6a45', bed: 'iron', bc: '#a33a2a', wood: '#8a5a34', metal: '#2a2c2f', lamp: 'lantern', table: 'plank', kit: '#6f8a6a', top: '#a9794e', cur: '#c9402f', skin: 'planks', fire: 'brick', green: ['fern', 'fiddle'], art: ['art2', 'art6'], win: 'std', beams: '#6e4a30', wet: '#e6efe6' },
    lv: [{ t: ['|', -2.4, [[2.6, 1.6]], ['kitchen+dining+fire', { seats: 8, island: false }], ['|', 4.4, [-3.4, 2.2], ['-', -0.4, 2.3, ['|', 0.5, -3.2, 'bath', 'hall+rack'], 'living+juke+papers+cups'], ['-', -0.6, null, 'bed+closet+safe', 'garage']]], back: [['n', -8.6, 1.3]] }],
  },
  // orange, brown and round
  'Emberton bungalow': {
    a: 10.8, b: 6.6, door: 1.2, w: ['#e0a75c', '#c9763a', '#ead2a0'],
    S: { floor: 'carpet', ft: [1.2, 0.62, 0.28], sofa: 'low', sc: '#c9562a', cc: '#e0a030', chair: 'round', bed: 'tall', bc: '#7a4a2a', wood: '#8a4a24', lamp: 'globe', glow: [1, 0.82, 0.55], table: 'marble', kit: '#c9662a', top: '#f0e6cf', cur: '#8a5a2a', skin: 'stripes', skin2: '#d9893f', green: ['palm', 'snake'], pot: '#e0a030', art: ['art5', 'art3', 'art6'], win: 'std', rug: '#e0a030', wet: '#e0b060' },
    lv: [{ t: ['|', -4.6, [-3.4, 1.8], ['-', -0.6, null, 'bed+closet+safe', 'garage'], ['|', 5.2, [[2.6, 2.6]], ['-', -1.2, [[-2.6, 1.4]], ['|', 1.0, -3.6, 'hall+rack+cups+desk', 'bath'], 'living+juke+papers+darts'], 'kitchen+dining']], back: [['n', 7.4, 1.6]] }],
  },
  // tomatoes, second-hand books and a cat
  'Orchard End': {
    a: 10.8, b: 6.6, door: 0.4, w: ['#e6ecd2', '#d5e0c0', '#f0e6cc'],
    S: { floor: 'parquet', ft: [1.2, 1.02, 0.78], sofa: 'chester', sc: '#4a6a45', cc: '#c98f2c', bed: 'poster', bc: '#c9708a', wood: '#a9794e', lamp: 'pendant', shade: '#e8dcc0', table: 'plank', kit: '#f0ead8', top: '#a9794e', cur: '#e6b8a8', dado: '#f4f2ec', green: ['fern', 'fiddle', 'palm'], pot: '#b5563e', art: ['art2', 'art4', 'art7'], win: 'std', wet: '#dcebd8' },
    lv: [{ t: ['|', 4.4, 2.0, ['|', -4.6, [3.4, [-3.4, 1.4]], ['-', 0.6, null, ['green', { win: 'wide' }], 'bed+closet+safe+rack'], ['-', -1.6, [[-2.6, 1.4], 2.7], ['|', 1.0, null, 'kitchen+dining', 'bath'], 'living+books+cat+juke+papers+cups+desk']], ['-', -0.2, 7.4, 'workshop', 'garage']], back: [['n', -7.6, 1.6]] }],
  },
  // thick walls round a court with cold water in it
  'Dune Road casita': {
    a: 10.8, b: 6.6, door: -1.6, w: ['#f0d3ae', '#e9c096', '#f6e3c8'],
    S: { floor: 'tiles', ft: [1.25, 0.72, 0.5], sofa: 'low', sc: '#1f7a78', cc: '#c96f3a', bed: 'plain', bc: '#c96f3a', wood: '#7a4a2a', metal: '#2a2c2f', lamp: 'lantern', glow: [1, 0.85, 0.62], table: 'plank', kit: '#2f7f86', top: '#e9c096', tile: '#2f9a94', cur: '#1f7a78', fire: 'modern', green: ['cactus', 'cactus', 'palm'], pot: '#b5563e', art: ['art6', 'art1', 'art3'], win: 'small', beams: '#5a3a22', wet: '#2f9a94', trim: '#1f7a78' },
    lv: [{ t: ['|', 4.4, [-1.7, 2.6], ['|', -3.4, [[-1.7, 1.4], [2.8, 1.8]], ['-', -0.4, -8.2, 'bed+closet+safe', 'kitchen+dining'], ['-', -0.6, [[0.5, 2.6]], ['court', { pool: [-1.7, -6.0, 2.7, -3.1], e: 'e' }], 'living+juke+papers+cups+fire+rack']], ['-', -0.4, null, 'bath', 'garage']] }],
  },
  // white boards, brass and a telescope on the roof
  'Gannet Point cottage': {
    a: 10.8, b: 6.6, door: 0.2, w: ['#f2f4f1', '#dfe9ec'],
    S: { floor: 'boardwalk', ft: [1.25, 1.2, 1.1], sofa: 'box', sc: '#2f5d8a', cc: '#c9402f', bed: 'iron', bc: '#2f5d8a', wood: '#c9a878', metal: '#c98f2c', lamp: 'lantern', table: 'crate', kit: '#cfdfe6', top: '#a9794e', cur: '#2f5d8a', skin: 'planks', fire: 'stone', green: ['fern'], pot: '#2f5d8a', art: ['art4', 'art2'], win: 'std', dado: '#2f5d8a', wet: '#cfe3ea', rail: 'wood' },
    lv: [
      { t: ['|', 4.4, [5.4, -3.6], ['|', -3.0, [[2.6, 1.6]], 'living+fire+juke+cups+boards', ['-', -0.8, [[0.0, 1.6]], 'kitchen+dining', 'hall+papers']], ['-', -0.2, 8.8, ['|', 7.4, null, 'bath', 'workshop'], 'garage']], st: [[3.72, 4.4, 'n']], back: [['n', 1.4, 1.2]] },
      { r: [-10.8, -6.6, 4.62, 6.6], t: ['|', -3.0, 3.0, ['bed+closet+safe+desk', { win: 'std' }], 'sofa+rack+books+art'], back: [['e', -3.4, 1.3]], deck: { r: [4.62, -6.6, 10.8, 6.6], k: 'scope+loungers', rail: 'wood' } },
    ],
  },
  // a library with a ladder's worth of books, and stairs that creak
  'Cardigan Row house': {
    a: 10.0, b: 6.4, door: -0.9, w: ['#3f5a4c', '#6a2f33', '#d9cdb0'],
    S: { floor: 'parquet', ft: [0.72, 0.46, 0.32], sofa: 'chester', sc: '#6a1f24', cc: '#2f4a3a', bed: 'poster', bc: '#5a2a3a', wood: '#4a2c1c', metal: '#c98f2c', lamp: 'chand', table: 'wood', kit: '#2f3a4a', top: '#f0ebe0', cur: '#6a1f24', skin: 'stripes', skin2: '#4a6858', dado: '#f0ebe0', fire: 'marble', green: ['fern', 'fiddle'], pot: '#2f3a4a', art: ['art4', 'art2', 'art6', 'art7'], win: 'tall', wet: '#dfe5e3', rail: 'wood' },
    lv: [
      { t: ['|', 3.8, 5.1, ['-', -0.8, [[-6.0, 1.6], 0.2], ['|', -1.4, null, 'kitchen+dining', ['library', { w: '#4a3a2a', skin: 'none' }]], ['|', -2.6, [[2.4, 1.5]], 'living+fire+juke+cups', 'hall+papers']], ['-', -0.2, 7, 'workshop', 'garage']], st: [[3.14, 4.4, 'n']], back: [['n', -7.6, 1.2]] },
      { t: ['|', -2.6, 2.4, ['-', -1.0, -7.6, ['dressing', { w: '#d9cdb0' }], 'bed+safe'], ['|', 3.8, -2.0, ['-', -3.0, 0.4, 'bath', 'hall+books'], ['desk+rack+darts+sofa', { w: '#6a2f33' }]]] },
    ],
  },
  // a train set, a pool table and a pool
  'Maplewood family home': {
    a: 10.4, b: 6.4, door: 0.9, w: ['#e9edd9', '#d3e0e6', '#f0dfc6'],
    S: { floor: 'parquet', ft: [1.15, 0.95, 0.72], sofa: 'box', sc: '#5a7a8a', cc: '#c98f2c', bed: 'plain', bc: '#3a5a7a', wood: '#b98a5a', lamp: 'pendant', shade: '#f0ebe0', table: 'wood', kit: '#f2f0ea', top: '#6a6f74', cur: '#7f9a94', art: ['art1', 'art2', 'art7', 'art5'], win: 'std', wet: '#cfe0ea', rail: 'wood' },
    lv: [
      { t: ['|', -4.2, 5.1, ['-', -0.2, -7, 'workshop', 'garage'], ['|', 2.4, [[1.8, 2.2]], ['-', -1.6, [-2.9, [0.6, 1.2]], ['|', -1.6, null, 'bath', 'billiard'], 'hall+papers'], ['-', -0.8, 'open', 'kitchen+dining', 'living+juke+cups']]], st: [[-3.52, 4.4, 'n']], back: [['n', 6.0, 2.2]] },
      { t: ['|', 2.4, 3.6, ['|', -4.2, [-2.6, 5.2], ['-', -0.4, null, ['bath', { tub: true }], ['kids', { w: '#a8d0e0' }]], 'hall+desk+books'], ['-', -0.8, 7.4, 'dressing+rack', 'bed+safe']] },
    ],
  },
  // a hall as high as the roof, with a gallery round it
  'Highpine lodge': {
    a: 10.8, b: 6.6, door: -0.8, w: ['#b9854e', '#a87440'],
    S: { floor: 'parquet', ft: [0.85, 0.58, 0.38], sofa: 'chester', sc: '#7a2a24', cc: '#4a5a3a', bed: 'poster', bc: '#4a5a3a', wood: '#5f3d22', metal: '#2a2c2f', lamp: 'wheel', glow: [1, 0.8, 0.52], table: 'plank', kit: '#7a5230', top: '#3b4147', cur: '#7a2a24', skin: 'logs', fire: 'stone', green: ['fern', 'snake'], art: ['art2', 'art4'], win: 'std', beams: '#4a2f1a', wet: '#8f9a8a', rail: 'wood' },
    lv: [
      { t: ['|', 4.4, [-3.2, 5.3], ['|', -5.6, [-2.4, [3.2, 1.6]], ['-', -0.6, null, ['|', -8.2, -2.4, 'sauna', 'bath'], 'kitchen+dining'], ['living+fire+juke+papers+cups+trophy', { l: 'none' }]], ['-', -0.4, null, 'bar+darts', 'garage']], st: [[3.74, 4.2, 'n']], back: [['n', -3.6, 1.3]] },
      { t: ['|', 4.4, -3.0, ['|', -5.6, -3.0, ['-', 0.4, -8.0, 'dressing', 'bed+safe'], ['-', -0.3, 'open', 'desk+rack+books', ['void', { l: 'wheel' }]]], 'billiard+arcade+trophy'] },
    ],
  },
  // tiles, arches and a cellar full of other people's wine
  'Vesper Lane villa': {
    a: 10.8, b: 6.6, door: 0.6, w: ['#f1e0bf', '#e6c9a0', '#efe6d6'],
    S: { floor: 'tiles', ft: [1.3, 0.92, 0.7], sofa: 'round', sc: '#7a2a4a', cc: '#c98f2c', bed: 'poster', bc: '#7a2a4a', wood: '#5a3622', metal: '#c98f2c', lamp: 'chand', glow: [1, 0.86, 0.64], table: 'wood', kit: '#7f8f5a', top: '#f0e6d2', tile: '#2f6d9a', cur: '#7a2a4a', fire: 'marble', green: ['palm', 'fiddle'], pot: '#b5563e', art: ['art6', 'art4', 'art2', 'art7'], win: 'tall', beams: '#5a3622', wet: '#c9dfe0' },
    lv: [{ t: ['|', 4.6, [2.2], ['|', -4.2, [[2.6, 2.0], -3.6], ['-', -1.0, null, 'bed+closet+safe', 'kitchen+dining'], ['-', -1.6, [[-2.2, 1.4]], ['|', 0.2, -3.8, 'hall+rack+desk', ['bath', { tub: true }]], ['living+fire+piano+juke+papers+cups', { }]]], ['-', -0.4, 7.6, ['wine', { w: '#8a6a4a', f: 'concrete' }], 'garage']], back: [['n', -2.6, 1.4]] }],
  },
  // iron, brick, a press nobody could carry out, and a bed under the skylights
  'Old Quarter loft': {
    a: 9.7, b: 7.4, door: 2.7, w: ['#a5624a', '#8d8f90'],
    S: { floor: 'concrete', ft: [0.85, 0.85, 0.86], sofa: 'chester', sc: '#3a2c26', cc: '#6a3a2a', bed: 'pallet', bc: '#3f4a52', wood: '#6a4a32', metal: '#17181b', lamp: 'pendant', shade: '#17181b', table: 'crate', kit: '#2b2d31', top: '#a9794e', cur: 'blind', skin: 'brick', skin2: '#7d3f2c', green: ['snake', 'fiddle'], pot: '#17181b', art: ['art3', 'art5', 'art1'], win: 'grid', neon: [1, 0.55, 0.1], wet: '#4a4f55', rail: 'steel', trim: '#17181b', cloth: '#2f4a6a' },
    lv: [
      { h: 3.0, t: ['|', 4.0, [-2.4, 1.4], ['-', -1.2, 'open', 'kitchen+dining+bar+press', ['living+juke+papers+billiard+arcade', { l: 'none' }]], ['-', 0.4, null, 'bath', 'garage']], st: [[-8.86, 3.4, 'n', { L: 4.6 }]] },
      { h: 3.3, t: ['|', 4.0, -4.4, ['-', -1.2, 'open', 'bed+closet+safe+desk+rack+cups+books', ['void', { l: 'pendant' }]], ['dance', { w: '#3a3d42', l: 'none' }]] },
    ],
  },
  // plum walls, half the living room a dance floor, and a bar bigger than the kitchen
  'Velvet Quarter studio': {
    a: 9.7, b: 7.4, door: 2.6, w: ['#5a2a4a', '#2f2438', '#7a3f63'],
    S: { floor: 'parquet', ft: [0.42, 0.26, 0.24], sofa: 'round', sc: '#a3245a', cc: '#e0a030', bed: 'round', bc: '#7a1f4a', wood: '#3a2430', metal: '#d9a441', lamp: 'globe', glow: [1, 0.66, 0.78], table: 'glass', kit: '#2b1f2e', top: '#d9a441', cur: '#7a1f4a', skin: 'stripes', skin2: '#6a3458', green: ['palm'], pot: '#17181b', art: ['art5', 'art3', 'art7'], neon: [1, 0.2, 0.7], win: 'tall', wet: '#4a2a44', trim: '#d9a441', rug: '#a3245a', cloth: '#5a1a4a' },
    lv: [{ t: ['|', 4.0, 1.8, ['-', -1.6, [[-6.6, 1.2]], ['|', -2.8, -3.0, 'bed+closet+safe', ['-', -4.2, null, 'solid', ['|', 0.8, null, ['bath', { tub: false }], 'solid']]], ['|', -2.2, 'open', 'living+kitchen+juke+papers', ['dance+bar+rack+neon', { w: '#2f2438' }]]], ['-', 0.5, null, 'solid', 'garage']] }],
  },
  // white stone, blue glass and two arcade machines
  'Silverspire sky suite': {
    a: 11, b: 6.6, door: -0.6, w: ['#eef2f4', '#cfdde6', '#2a3a4e'],
    S: { floor: 'marble', ft: [1.0, 1.08, 1.16], sofa: 'box', sc: '#2a4a6e', cc: '#d8e2e8', chair: 'round', bed: 'tall', bc: '#2a4a6e', wood: '#4a5560', metal: '#c3c8cb', lamp: 'spot', glow: [0.86, 0.94, 1], table: 'glass', kit: '#dfe6ea', top: '#2a3a4e', cur: '#cfdde6', fire: 'modern', green: ['snake', 'fiddle'], pot: '#2a3a4e', art: ['art6', 'art1', 'art4'], win: 'wide', wet: '#dbe6ec', rail: 'glass', trim: '#8fa6b8', rug: '#8fb5c9', cloth: '#17324a' },
    lv: [
      { t: ['|', 5.0, [5.5, -3.2], ['|', -4.2, [[2.8, 2.6]], ['bar+billiard', {}], ['-', -2.0, [[-2.4, 1.6]], ['|', 1.0, -3.8, 'lift+papers', ['hall+trophy', {}]], ['living+fish+juke+cups', { l: 'none' }]]], ['-', 0.2, null, ['arcade+arcade+cups', { w: '#2a3a4e', f: 'carpet', ft: [0.2, 0.3, 0.46] }], 'kitchen+dining']], st: [[4.32, 4.5, 'n', { L: 4.3 }]] },
      { r: [-11, -6.6, 11, 6.6], t: ['|', 5.0, -1.4, ['|', -4.2, -1.8, ['-', -0.8, -7.6, 'dressing+safe', 'bed+scope'], ['-', 0.2, 'open', ['-', -2.8, [-2.2, 2.8], ['|', 0.2, null, ['bath', { tub: true }], 'sofa+desk+books'], 'gallery'], ['void', { l: 'chand' }]]], ['-', 0.2, 8, 'gym+rack', ['cinema', { w: '#17202c', f: 'carpet', ft: [0.16, 0.24, 0.4] }]]] },
    ],
    out: { tub: [-8.6, 5.4], loungers: [[-5.2, 6.4], [-3.2, 6.4], [0.8, 6.4]], umbrella: [-4.2, 5.8] },
  },
  // terracotta, dark beams, and a room only for dancing
  'Palmera villa': {
    a: 11.0, b: 6.8, door: 0.0, w: ['#f2e2c6', '#d9a878', '#8a4a34'],
    S: { floor: 'tiles', ft: [1.2, 0.86, 0.62], sofa: 'chester', sc: '#7a3a24', cc: '#1f5f5a', bed: 'poster', bc: '#1f5f5a', wood: '#5a3420', metal: '#d9a441', lamp: 'lantern', glow: [1, 0.84, 0.6], table: 'plank', kit: '#1f5f5a', top: '#f0e2c6', tile: '#1f7a78', cur: '#8a4a34', fire: 'stone', art: ['art2', 'art6', 'art4', 'art1'], win: 'tall', beams: '#4a2a1a', green: ['palm', 'fiddle'], pot: '#b5563e', wet: '#8fc0b8', rail: 'wood', trim: '#5a3420', rug: '#8a4a34', piano: '#3a2018', cloth: '#1f5f5a' },
    lv: [
      { t: ['|', 4.6, [[-3.6, 1.2], 5.4], ['|', -4.8, [[2.6, 2.2], [-3.6, 1.2]], ['-', -0.4, null, ['wine', { w: '#8a5a3a', f: 'concrete' }], 'kitchen+dining'], ['-', -1.4, [[-2.2, 2.0]], ['library+desk', { skin: 'none' }], 'living+fire+piano+juke+papers+cups']], ['-', -0.6, null, ['cinema', { w: '#4a2418', f: 'carpet', ft: [0.5, 0.22, 0.14] }], 'garage']], st: [[3.92, 4.6, 'n']], back: [['n', -7.6, 1.6]] },
      { r: [-11, -6.8, 4.82, 6.8], t: ['|', -4.8, [2.8], ['-', -1.0, -7.6, 'dressing+safe', 'bed'], ['-', -2.2, [[-2.8], 1.6], ['|', -0.6, null, ['bath', { tub: true }], 'rack+trophy'], ['dance', { w: '#8a4a34', l: 'chand' }]]], back: [['e', 5.6, 1.4]], deck: { r: [4.82, -6.8, 11, 6.8], k: 'tub+loungers+bbq+scope', rail: 'wood' } },
    ],
    pool: [-4.6, -10.6, 4.4, 1.9, 'e'],
  },
  // rattan, fish and a warm wind
  'Coral Strand condo': {
    a: 11, b: 6.6, door: -0.6, w: ['#f6f6f0', '#cfeae4', '#ffe6d6'],
    S: { floor: 'boardwalk', ft: [1.35, 1.25, 1.1], sofa: 'rattan', sc: '#f0ebe0', cc: '#2f9a94', bed: 'plain', bc: '#2f9a94', wood: '#c9a878', lamp: 'pendant', shade: '#c39a5f', table: 'glass', kit: '#bfe3dc', top: '#f6f6f0', cur: '#f6f6f0', art: ['art4', 'art1', 'art7'], win: 'wide', wet: '#9fd6cf', rug: '#8fd0c8' },
    lv: [{ t: ['|', 4.6, [[2.6, 1.5]], ['|', -4.2, [[2.4, 2.6]], ['kitchen+dining+bar', {}], ['-', -1.4, [[-1.9, 1.6], 3.0], ['|', 1.2, null, 'lift+papers+desk', ['bath', { win: 'none' }]], 'living+fish+juke+cups']], ['-', -1.0, 7.6, ['closet+rack+boards+arcade', {}], 'bed+safe+scope']] }],
    out: { tub: [8.6, 5.2], loungers: [[-7.6, 5], [-5.4, 5]], umbrella: [-6.5, 4.4] },
  },
  // black stone, gold taps and nobody above you
  'Crown penthouse': {
    a: 11, b: 6.6, door: -0.6, w: ['#2f3136', '#3b2f3a', '#26323a'],
    S: { floor: 'marble', ft: [0.32, 0.32, 0.35], sofa: 'low', sc: '#2b2d33', cc: '#c98f2c', bed: 'tall', bc: '#5a2a3a', wood: '#231a16', metal: '#d9a441', lamp: 'chand', glow: [1, 0.84, 0.6], table: 'marble', kit: '#17181b', top: '#d9c9a0', cur: '#5a2a3a', fire: 'marble', art: ['art4', 'art3', 'art6', 'art7'], win: 'wide', gold: true, green: ['palm'], pot: '#d9a441', wet: '#2a2c31', rail: 'glass', trim: '#d9a441', rug: '#5a2a3a', cloth: '#5a1a24' },
    lv: [
      { t: ['|', 5.0, [5.5, -3.6], ['|', -4.6, [[2.6, 2.6]], ['kitchen+dining', { island: true }], ['-', -1.8, [[-2.6, 1.6]], ['|', 0.8, -3.6, 'lift+papers', ['hall+cups', {}]], ['living+fire+juke', { l: 'none' }]]], ['-', -0.2, null, ['cinema', { w: '#3a1a22', f: 'carpet', ft: [0.5, 0.14, 0.18] }], 'bar+arcade+piano']], st: [[4.32, 4.5, 'n', { L: 4.3 }]] },
      { r: [-11, -6.6, 11, 6.6], t: ['|', 5.0, -1.4, ['|', -4.6, -1.6, ['-', -0.6, -8, 'dressing+safe', 'bed+scope'], ['-', 0.2, 'open', ['-', -2.8, [-2.4, 2.8], ['|', 0.0, null, ['bath', { tub: true }], 'books+sofa+desk'], 'gallery'], ['void', { l: 'chand' }]]], ['-', -0.2, 8, 'rack+gym', 'billiard']] },
    ],
    out: { tub: [8.6, 5.4], pool: [-6.6, 5.0, 4.2, 1.7], loungers: [[0.2, 6.6], [2.2, 6.6]], umbrella: [1.2, 6.0] },
  },
  // pink
  'Flamingo villa': {
    a: 11.0, b: 6.8, door: 0.0, w: ['#f7c2c4', '#f2a0b4', '#ffe0d6'],
    S: { floor: 'marble', ft: [1.25, 0.82, 0.86], sofa: 'round', sc: '#e0569a', cc: '#a24bd6', bed: 'round', bc: '#a24bd6', wood: '#e8c0c8', metal: '#d9a441', lamp: 'globe', glow: [1, 0.78, 0.82], table: 'marble', kit: '#f08aa8', top: '#ffffff', cur: '#ffd0dc', art: ['art1', 'art5', 'art3', 'art7'], win: 'wide', gold: true, green: ['palm'], pot: '#ffffff', neon: [1, 0.12, 0.55], wet: '#f2a0b4', rail: 'glass', trim: '#ffffff', rug: '#ff8ab8', piano: '#ffffff', cloth: '#d6256a' },
    lv: [
      { t: ['|', 4.6, [[-3.6, 1.2], 5.4], ['|', -4.4, [[2.6, 2.4], [-3.6, 1.2]], ['-', -0.6, null, ['bar+arcade', { w: '#a24b8a' }], 'kitchen+dining'], ['-', -1.0, [[-1.8, 2.0]], ['dance', { w: '#7a2a6a', l: 'none' }], 'living+piano+juke+papers+cups']], ['-', -0.4, null, ['cinema', { w: '#6a1f4a', f: 'carpet', ft: [0.9, 0.2, 0.5] }], 'garage']], st: [[3.92, 4.6, 'n']], back: [['n', -7.4, 1.8]] },
      { r: [-11, -6.8, 4.82, 6.8], t: ['|', -4.4, [2.8], ['-', -0.8, -7.4, 'dressing+safe', 'bed'], ['-', -2.0, [[-2.6], 1.6], ['|', -0.6, null, ['bath', { tub: true }], ['gym', { w: '#ffe0d6' }]], 'rack+desk+gallery']], back: [['e', 5.6, 1.4]], deck: { r: [4.82, -6.8, 11, 6.8], k: 'tub+loungers+bbq+scope', rail: 'glass' } },
    ],
    pool: [-4.6, -10.6, 4.4, 1.9, 'e'],
  },
  // white, glass, water, and four places for cars
  'Palisade Key villa': {
    a: 11.2, b: 6.9, door: -1.2, w: ['#f6f5f0', '#e3e8ea', '#dcd6ca'],
    S: { floor: 'marble', ft: [1.12, 1.12, 1.1], sofa: 'low', sc: '#f0ece2', cc: '#17324a', bed: 'tall', bc: '#17324a', wood: '#8a6a4a', metal: '#c3c8cb', lamp: 'spot', table: 'glass', kit: '#ffffff', top: '#2b2d31', cur: '#e6e2d8', fire: 'modern', green: ['fiddle', 'snake'], pot: '#ffffff', art: ['art4', 'art6', 'art2', 'art3'], win: 'wide', wet: '#e8ecec', rail: 'glass', trim: '#17181b', rug: '#c9c2b4', cloth: '#17324a' },
    lv: [
      { t: ['|', 4.6, 5.3, ['|', -4.4, [[2.4, 2.8], [-3.8, 1.2]], ['-', -0.8, null, 'bar+fish+billiard', ['kitchen+dining', { island: true }]], ['-', -1.6, [[-3.4, 1.3], [2.9, 1.4]], ['|', -1.1, null, 'wine', ['cinema', { w: '#23303a', f: 'carpet', ft: [0.2, 0.3, 0.4], l: 'none' }]], ['living+fire+piano+juke+papers', { l: 'none' }]]], 'garage'], st: [[3.9, 4.4, 'n', { L: 4.6 }]], back: [['n', -8, 2.4]] },
      { r: [-11.2, -6.9, 4.82, 6.9], t: ['|', -4.4, [-3.6], ['-', -1.2, -7.4, 'dressing+safe', 'bed+scope'], ['-', -0.2, 'open', ['-', -3.1, [-2.2], ['|', 0.5, -4.6, ['bath', { tub: true }], 'sauna'], 'gallery+cups+desk+rack'], ['void', { l: 'chand' }]]], back: [['e', -1.7, 1.4]], deck: { r: [4.82, -6.9, 11.2, 6.9], k: 'tub+loungers+bbq', rail: 'glass' } },
    ],
    pool: [-4.4, -10.7, 5.2, 1.9, 'e'], spa: [6.6, -10.6],
  },
  // cream marble, brass and nothing above it but weather
  'Zenith penthouse': {
    a: 17, b: 8.6, oz: -7.6, tw: [20, 17], door: -0.6, gate: [1.9, 2.5], park: 6, boast: ['a helipad with a helicopter', 'a butler', 'a pool on the edge of the roof'], w: ['#f3efe6', '#e2d9c9', '#d3dde0'],
    S: { floor: 'marble', ft: [1.2, 1.13, 1.02], sofa: 'low', sc: '#efe8da', cc: '#b98a4a', bed: 'tall', bc: '#1f3a4a', wood: '#4a2f20', metal: '#d9a441', lamp: 'chand', glow: [1, 0.9, 0.72], table: 'marble', kit: '#23262b', top: '#e9e2d2', cur: '#efe8da', fire: 'marble', green: ['palm', 'fiddle'], pot: '#d9a441', art: ['art4', 'art6', 'art3', 'art2'], win: 'wide', gold: true, wet: '#dfe5e3', rail: 'glass', trim: '#d9a441', rug: '#a88f62', cloth: '#1f3a4a', piano: '#17181b' },
    lv: [
      { h: 3.4, t: ['|', 7.2, [[4.7, 2.0], -5.0], ['|', -7.0, [[4.4, 2.8], -5.4], ['-', -2.2, -14.6, ['|', -12.2, null, 'bath', 'wine'], ['kitchen+dining+fish', { island: true, seats: 10 }]], ['-', -2.0, [[0.0, 2.4]], 'lift+papers+butler+cups', ['living+fire+piano+juke', { l: 'none' }]]], ['-', -0.6, null, ['cinema', { w: '#1f2f3a', f: 'carpet', ft: [0.16, 0.26, 0.36], l: 'none' }], 'bar+billiard+slots']], st: [[6.52, 3.2, 'n', { L: 4.6 }]] },
      { h: 3.1, t: ['|', 7.2, [-5.0], ['|', -7.0, [[-1.95, 0.95]], ['-', 0.4, -12, ['plunge+sauna', { pw: 6.4, pd: 3.6 }], 'gym+darts'], ['-', -1.4, 'open', 'gallery', ['void', { l: 'chand' }]]], ['-', -0.4, 12, 'library+desk', ['dance', { w: '#2a2430', l: 'none' }]]], st: [[-6.32, -2.6, 'n', { L: 4.6 }]] },
      { h: 3.2, r: [-17, -8.6, 1.4, 8.6], t: ['|', -7.0, [4.0], ['-', -0.6, -15, ['bath+dressing+safe', { tub: true }], 'bed+fire'], 'desk+rack+scope+sofa+books'], back: [['e', 3.2, 2.0]], deck: { r: [1.4, -8.6, 17, 8.6], k: 'pad', rail: 'none' } },
    ],
    out: { tub: [15.6, 3.4], pool: [-3.2, 12.6, 9.4, 2.1], loungers: [[-15.6, 6.4], [-13.2, 6.4], [-10.8, 6.4], [-8.4, 6.4]], umbrella: [[-14.4, 5.6], [-9.6, 5.6]] },
  },
  // concrete, steel, tinned peaches and a button
  'Nightfall bunker': {
    a: 24, b: 11.5, oz: -15.5, deep: 8.7, door: -11, gate: [1.4, 2.3], port: [6.2, 3.1], boast: ['a rocket', 'a vault that prints money', 'a shooting range'], w: ['#8f958c', '#a59d8a', '#7d8986'],
    S: { floor: 'concrete', ft: [0.82, 0.84, 0.82], sofa: 'chester', sc: '#4a5a45', cc: '#8a4a2a', bed: 'plain', bc: '#4a5a45', wood: '#5a4634', metal: '#9aa3a8', lamp: 'strip', glow: [0.98, 0.98, 1], table: 'crate', kit: '#5c646b', top: '#c3c8cb', cur: 'blind', fire: 'stone', green: ['snake', 'fern'], pot: '#3b4147', art: ['art3', 'art5', 'art6'], win: 'none', wet: '#a3b0ac', rail: 'steel', trim: '#2b2d31', rug: '#5a3a2a', cloth: '#2f5a44', neon: [1, 0.55, 0.1] },
    lv: [
      { h: 3.7, t: ['|', 9, [[7.4, 1.4]], ['|', -9, [[8.8, 1.6]], ['-', 4.6, [[-16, 2.0]], ['-', -3.6, [[-19.5, 1.6]], ['kitchen+dining', { island: true, seats: 10 }], 'living+fire+juke+darts'], 'hall+papers+cups'], ['-', -1.5, [[-6.6, 1.4]], ['silo', { l: 'none' }], 'garage']], ['-', 2.6, [[12, 1.4]], ['range', { l: 'strip' }], 'armory+workshop']], st: [[-9.72, 3.2, 'n', { L: 5.2 }]] },
      { h: 3.0, t: ['|', 9, [[6.4, 1.2]], ['|', -9, [[5.4, 1.2]], ['|', -12.1, [-7, 7], ['-', 0.6, null, 'bed+safe+fish+dressing', ['spa+sauna+bath', { tub: false }]], 'books+rack'], ['-', -1.5, 'open', ['void', { l: 'none', hatch: [-2.7, -9.2, 2.7, -3.8] }], ['war+desk', { w: '#3f4a52' }]]], ['-', 1.4, [[12.6, 1.2]], ['|', 16.2, [-6], ['vault', { w: '#6a7068' }], ['green', { w: '#d9c9e0', l: 'grow' }]], ['|', 16.2, [6], 'gym+arcade', ['cinema', { w: '#3a2a22', f: 'carpet', ft: [0.5, 0.3, 0.16], l: 'none' }]]]] },
    ],
  },
  // white, gold and a very long way down
  'Seventh Heaven': {
    a: 24, b: 15, oz: -22, up: 590, door: 0, gate: [2.6, 3.5], park: 8, boast: ['a throne', 'a treasury', 'a fountain of youth'], w: ['#fbf6ea', '#f1e6d0', '#e6eef5'],
    S: { floor: 'marble', ft: [1.34, 1.29, 1.18], sofa: 'round', sc: '#ffffff', cc: '#d3e2ee', bed: 'round', bc: '#e8c56a', wood: '#e6d6b0', metal: '#d9a441', lamp: 'chand', glow: [1, 0.94, 0.8], table: 'marble', kit: '#ffffff', top: '#e8c56a', cur: '#fff2cf', fire: 'marble', green: ['palm', 'fiddle'], pot: '#d9a441', art: ['art6', 'art4', 'art2', 'art7'], win: 'castle', gold: true, wet: '#f4f7fa', rail: 'glass', trim: '#d9a441', rug: '#e0c988', cloth: '#3a6a9a', piano: '#ffffff', frame: '#d9a441' },
    lv: [
      { h: 4.6, t: ['|', 8, [[9, 2.4], [-9, 1.6]], ['|', -8, [[9, 2.4], [-9, 1.6]], ['-', 0, [[-16, 2.0]], 'library+snug+fire', ['kitchen+dining+cat', { island: true, seats: 12 }]], ['throne', { l: 'none' }]], ['-', 0, [[16, 2.0]], ['plunge+sauna', { pw: 9, pd: 5 }], ['dance+piano+bar+juke', { l: 'none' }]]], st: [[-7.3, -2.8, 's', { L: 6.4, w: 1.3 }], [7.3, -2.8, 's', { L: 6.4, w: 1.3 }]] },
      { h: 3.6, t: ['|', 8, [[9, 1.6]], ['|', -8, [[9, 1.6]], ['-', 1.0, [[-12, 1.4]], ['|', -16.4, [-7], ['bath', { tub: true }], 'dressing+safe+rack'], 'bed+fire+fish'], ['-', 3.6, 'open', ['void', { l: 'chand' }], 'gallery+cups']], ['-', 1.0, [[12, 1.4], [20, 1.2]], ['|', 16, null, ['cinema', { w: '#22324a', f: 'carpet', ft: [0.2, 0.3, 0.55], l: 'none' }], ['treasury', { w: '#e8d8b0' }]], 'billiard+arcade+darts']], st: [[-3.4, 14.16, 'e', { L: 5.2 }]] },
      { h: 3.4, r: [-8, 3.6, 8, 15], t: 'desk+scope+books+sofa+papers', back: [['w', 8, 1.8], ['e', 8, 1.8]], deck: [{ r: [-24, -15, -8, 15], k: 'loungers+bbq+tub', rail: 'gold' }, { r: [8, -15, 24, 15], k: 'loungers+tub', rail: 'gold' }] },
    ],
  },
};
export const planOf = (label) => PLANS[label] || PLANS['Emberton bungalow'];

/** Where the garage door is, in metres from the middle of the house; null when there is none. */
export function garageAt(label) { const P = planOf(label), find = (n, x0, x1) => { if (!Array.isArray(n) || (n[0] !== '|' && n[0] !== '-')) return (Array.isArray(n) ? n[0] : n).split('+')[0] === 'garage' ? (x0 + x1) / 2 : null; return n[0] === '|' ? find(n[3], x0, n[1]) ?? find(n[4], n[1], x1) : find(n[3], x0, x1) ?? find(n[4], x0, x1); }; return find(P.lv[0].t, -P.a, P.a); }
