// The trunk of your own car: clothes and masks.
import { SCREENS, esc } from './ui.js';
import { counter } from './shops.js';
import { clothes } from '../game/likeness.js';
import { MASK } from '../game/closet.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
SCREENS.trunk = (ui, { v }) => {
  const g = ui.g, C = g.closet, P = g.prof, H = g.heat;
  return counter(ui, 'In the trunk', H?.level && H.seen ? 'They can see you. Whatever you put on now, they will know.' : `You’re wearing: ${esc(clothes(g.player.look))}.`, () => [
    ...P.outfits.map((o, i) => ['set:' + i, 'hanger', esc(cap(clothes(o))), 'Put it on. What you’re wearing stays here', '']),
    ...Object.entries(MASK).filter(([k]) => C.has(k)).map(([k, M]) => ['mask:' + k, 'mask', M.name, C.on && P.mask?.k === k ? 'You have it on' : 'Hides your face', C.on && P.mask?.k === k ? 'Take it off' : '']),
  ], (a) => { const [k, q] = a.split(':'); ui.close(); if (k === 'set') C.change(v, () => C.swap(+q)); else C.change(v, () => { if (C.on && P.mask?.k === q) C.on = false; else { C.pick(q); C.on = true; } C.sync(); }); });
};
