// Homes for sale. The label is the key: saved games and the places in world/pois.js use it.
// lot: town (a flat at street level, one car), house (detached, two cars), sky (on top of a tower, by lift).
export const LOTS = { town: [20, 16], house: [24, 27], sky: [24, 23] };
export const HOMES = {
  'Mirage Wells motel': { price: 24000, lot: 'town', H: 4.6, wall: 'stuccoPlain', tint: '#e9b98f', sofa: '#c96f3a', bed: '#2f7f86', trim: '#1f7a78', text: 'Room 6, ground floor. The ice machine is louder than the neighbours.' },
  'Tinsel Heights flat': { price: 58000, lot: 'town', H: 34.7, wall: 'hotel', tint: '#f2a0ae', sofa: '#4a6b7a', bed: '#7a4a6a', trim: '#b06bff', text: 'Ground floor, nine storeys of other people’s music above you.' },
  'Emberton bungalow': { price: 85000, lot: 'house', wall: 'siding', tint: '#c96f5a', roof: 'gable', sofa: '#5a6a45', bed: '#8a5a3a', text: 'View of the volcano. The insurance is somebody else’s problem.' },
  'Gannet Point cottage': { price: 120000, lot: 'house', wall: 'siding', tint: '#cfdfe6', roof: 'gable', fire: true, sofa: '#2f5d8a', bed: '#3a5a7a', text: 'Sea air, a fireplace and gulls that know no mercy.' },
  'Highpine lodge': { price: 210000, lot: 'house', wall: 'siding', tint: '#8a5f3c', roof: 'gable', rh: 3.8, fire: true, inn: '#d8b98c', sofa: '#7a2a24', bed: '#4a5a3a', text: 'Logs, a fire and no phone signal worth mentioning.' },
  'Coral Strand condo': { price: 380000, lot: 'sky', floors: 7, wall: 'stuccoPlain', tint: '#ffffff', base: 'hotel', baseTint: '#a8dcd1', sofa: '#e08a5a', bed: '#2f9a94', text: 'Seventh floor on the beach, with a terrace and a hot tub.' },
  'Crown penthouse': { price: 950000, lot: 'sky', floors: 21, wall: 'stuccoPlain', tint: '#d8dcde', base: 'glassFin', baseTint: '#b9d9d3', sofa: '#2b2d33', bed: '#5a2a3a', text: 'The whole top floor. Mind the edge, or bring a parachute.' },
  'Palisade Key villa': { price: 2400000, lot: 'house', wall: 'stuccoPlain', tint: '#ffffff', roof: 'flat', pool: true, sofa: '#f0ece2', bed: '#17324a', text: 'Pool, palms and neighbours who never ask.' },
  'Cardigan Row house': { price: 140000, lot: 'house', wall: 'brickPlain', tint: '#b5563e', roof: 'gable', sofa: '#4a6b7a', bed: '#7a4a6a', text: 'Red brick, two parking places and a very quiet street. So far.' },
  'Maplewood family home': { price: 185000, lot: 'house', wall: 'siding', tint: '#d9e2c9', roof: 'gable', pool: true, sofa: '#8a5a3a', bed: '#3a5a7a', text: 'Four bedrooms were promised. One was built. There is a pool.' },
  'Orchard End': { price: 98000, lot: 'house', wall: 'siding', tint: '#f0d9a8', roof: 'gable', sofa: '#5a6a45', bed: '#7a5a2a', text: 'Apples in autumn, wasps in summer.' },
  'Vesper Lane villa': { price: 265000, lot: 'house', wall: 'stuccoPlain', tint: '#efe2c8', roof: 'tile', pool: true, sofa: '#7a2a4a', bed: '#2f5d5a', text: 'A quiet villa with a pool. The last owner left in a hurry.' },
  'Cane farmhouse': { price: 62000, lot: 'house', wall: 'siding', tint: '#f4efe2', roof: 'gable', fire: true, sofa: '#8a5a3a', bed: '#7a3a2a', text: 'Sugar cane on every side. Nobody hears anything out here.' },
  'Dune Road casita': { price: 110000, lot: 'house', wall: 'stuccoPlain', tint: '#e6b48c', roof: 'flat', pool: true, sofa: '#1f7a78', bed: '#c96f3a', text: 'Thick walls, cool floors and a pool the size of a car. You can guess how they know.' },
  'Flamingo villa': { price: 1650000, lot: 'house', wall: 'stuccoPlain', tint: '#f7b7a8', roof: 'flat', pool: true, sofa: '#f2a0ae', bed: '#a24bd6', text: 'Pink. Extremely pink. The pool is blue.' },
  'Old Quarter loft': { price: 290000, lot: 'town', H: 17, wall: 'brickArch', tint: '#9c4634', inn: '#c98a6a', sofa: '#3a3d42', bed: '#4a4f55', trim: '#ffb02e', text: 'An old print shop with high windows and ink in the floorboards.' },
};
export const homeOf = (label) => HOMES[label] || HOMES['Emberton bungalow'];
export const priceOf = (q) => homeOf(q.label).price;
