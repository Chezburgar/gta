// Homes for sale. The label is the key: saved games and the places in world/pois.js use it.
// lot: town (a flat at street level), house (detached), sky (on top of a tower, by lift), estate (a whole block of its own,
// laid out by world/estates.js: site). What is inside: data/plans.js. pays: what the place earns by itself, $ a minute and at most.
export const LOTS = { town: [20, 16], house: [24, 27], sky: [24, 23], estate: [30, 30] };
export const HOMES = {
  'Mirage Wells motel': { price: 24000, lot: 'town', H: 4.6, wall: 'stuccoPlain', tint: '#e9b98f', trim: '#1f7a78', text: 'Room 6, ground floor. The ice machine is louder than the neighbours.' },
  'Tinsel Heights flat': { price: 58000, lot: 'town', H: 34.7, wall: 'hotel', tint: '#f2a0ae', trim: '#b06bff', text: 'Ground floor, nine storeys of other people’s music above you.' },
  'Emberton bungalow': { price: 85000, lot: 'house', wall: 'siding', tint: '#c96f5a', roof: 'gable', text: 'Everything is orange, including the view of the volcano. The insurance is somebody else’s problem.' },
  'Gannet Point cottage': { price: 120000, lot: 'house', wall: 'siding', tint: '#cfdfe6', roof: 'gable', text: 'Two floors of sea air, a telescope on the roof terrace and gulls that know no mercy.' },
  'Highpine lodge': { price: 210000, lot: 'house', wall: 'siding', tint: '#8a5f3c', roof: 'gable', rh: 3.8, text: 'Logs, a hall as high as the roof, a sauna, and no phone signal worth mentioning.' },
  'Coral Strand condo': { price: 380000, lot: 'sky', floors: 7, wall: 'stuccoPlain', tint: '#ffffff', base: 'hotel', baseTint: '#a8dcd1', text: 'Seventh floor on the beach. Rattan, fish, a terrace and a hot tub.' },
  'Crown penthouse': { price: 950000, lot: 'sky', floors: 21, wall: 'stuccoPlain', tint: '#d8dcde', base: 'glassFin', baseTint: '#b9d9d3', text: 'The top two floors: black marble, gold taps, a cinema and a pool in the sky. Mind the edge, or bring a parachute.' },
  'Palisade Key villa': { price: 2400000, lot: 'house', wall: 'stuccoPlain', tint: '#ffffff', roof: 'flat', text: 'White, glass and water. Cinema, wine, a sauna, four places for cars, and neighbours who never ask.' },
  'Cardigan Row house': { price: 140000, lot: 'house', wall: 'brickPlain', tint: '#b5563e', roof: 'gable', text: 'Red brick, a library, stairs that creak and a very quiet street. So far.' },
  'Maplewood family home': { price: 185000, lot: 'house', wall: 'siding', tint: '#d9e2c9', roof: 'gable', text: 'Four bedrooms were promised. Two were built, and one of them belongs to a train.' },
  'Orchard End': { price: 98000, lot: 'house', wall: 'siding', tint: '#f0d9a8', roof: 'gable', text: 'Tomatoes in the greenhouse, wasps in summer, and a cat that comes with the place.' },
  'Vesper Lane villa': { price: 265000, lot: 'house', wall: 'stuccoPlain', tint: '#efe2c8', roof: 'tile', text: 'A grand piano, a cellar and a long table. The last owner left in a hurry, and left the wine.' },
  'Cane farmhouse': { price: 62000, lot: 'house', wall: 'siding', tint: '#f4efe2', roof: 'gable', text: 'A kitchen table for eight and sugar cane on every side. Nobody hears anything out here.' },
  'Dune Road casita': { price: 110000, lot: 'house', wall: 'stuccoPlain', tint: '#e6b48c', roof: 'flat', text: 'Thick walls round a courtyard, and a pool the size of a car. You can guess how they know.' },
  'Flamingo villa': { price: 1650000, lot: 'house', wall: 'stuccoPlain', tint: '#f7b7a8', roof: 'flat', text: 'Pink. Extremely pink. With its own nightclub, cinema and round bed. The pool is blue.' },
  'Zenith penthouse': { price: 9500000, lot: 'estate', site: 'spire', floors: 66, wall: 'stuccoPlain', tint: '#efe9dc', trim: '#23262b', base: 'glassFin', baseTint: '#8fb7c4', pays: [6000, 300000], text: 'Three floors on top of sixty-six others, a pool on the edge of the sky, a butler, and a helicopter on the roof. The rent from downstairs is yours too.' },
  'Nightfall bunker': { price: 16000000, lot: 'estate', site: 'bunker', wall: 'concrete', tint: '#8d938c', trim: '#5c646b', roof: 'flat', pays: [11000, 600000], text: 'A weather station that has never once reported any weather. Below it: a blast door, twelve cars, a war room, a press in the vault that prints what it likes, and a rocket. Nobody knows if the rocket works.' },
  'Seventh Heaven': { price: 60000000, lot: 'estate', site: 'cloud', wall: 'stuccoPlain', tint: '#fffaf0', trim: '#e3b64e', roof: 'flat', pays: [30000, 2000000], text: 'A castle on a cloud, 590 metres above the Palisade Key, with a throne, a treasury and a fountain of youth. The golden elevator is included. The cloud is load-bearing.' },
  'Velvet Quarter studio': { price: 340000, lot: 'town', H: 21, wall: 'deco', tint: '#7a3f63', trim: '#ff4fb0', text: 'A few rooms on a street that never goes to bed. Neither will you: half the living room is a dance floor, and the bar is bigger than the kitchen.' },
  'Silverspire sky suite': { price: 3200000, lot: 'sky', floors: 34, wall: 'stuccoPlain', tint: '#e8eef2', base: 'glassGrid', baseTint: '#8fb5c9', text: 'Thirty-fourth floor in the middle of Los Ventura. Two storeys of white stone, two arcade machines that like you, and a terrace among the towers.' },
  'Palmera villa': { price: 4800000, lot: 'house', wall: 'stuccoPlain', tint: '#f4e3c8', roof: 'tile', text: 'On the hill above the city, where the people live who own it. A cinema, a cellar, a ballroom for two, and every light of Los Ventura out of the bedroom window.' },
  'Old Quarter loft': { price: 290000, lot: 'town', H: 17, wall: 'brickArch', tint: '#9c4634', trim: '#ffb02e', text: 'An old print shop: brick, iron, a gallery to sleep on, and a press nobody could carry out.' },
};
export const homeOf = (label) => HOMES[label] || HOMES['Emberton bungalow'];
export const priceOf = (q) => homeOf(q.label).price;
