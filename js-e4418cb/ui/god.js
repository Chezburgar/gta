// What the secret code from the main menu opens besides the radio studio: a menu for doing as you please.
import { SCREENS, act, xb, el, $, svg } from './ui.js';
import { fmtMoney } from '../core/util.js';
import { AMMO } from '../data/guns.js';
import { rankOf, xpFor } from '../game/profile.js';

/** Right after the code: what it is good for. */
SCREENS.boss = (ui) => {
  const g = ui.g, touch = g.input.mode === 'touch', n = el(`<div class="shade"><div class="panel center" style="width:min(27em,calc(100vw - 24px))"><div class="head"><h2>Welcome back, boss</h2>${xb}</div><div class="form"><p><b>The god menu is on</b> until you close or reload this page. Start a game, then ${touch ? 'open it on your phone' : 'press <b>K</b>, or open it on your phone'}.</p><div style="display:flex;gap:.6em;flex-wrap:wrap"><button class="btn go" data-a="x">Got it</button><button class="btn" data-a="desk">${svg('music')} Radio studio</button></div></div></div></div>`);
  act(n, (a) => (a === 'x' ? ui.back() : ui.open('desk'))); return { el: n, hide: true };
};
SCREENS.god = (ui) => {
  const g = ui.g, P = g.prof, L = g.life, p = g.player; if (!g.godly || !p) return null; const n = el(`<div class="shade"><div class="panel center"><div class="head"><h2>God menu</h2><span class="money"></span>${xb}</div><div class="form scr"></div></div></div>`), f = $('.form', n);
  const two = (k, v, t, a, b) => `<div class="fld"><span>${t}</span><div class="opts"><button data-a="${k}" data-v="0" class="${v ? '' : 'on'}">${a}</button><button data-a="${k}" data-v="1" class="${v ? 'on' : ''}">${b}</button></div></div>`, row = (a, ic, t, s, dis) => `<button class="item plain" data-a="${a}" ${dis ? 'disabled' : ''}>${svg(ic)}<span><b>${t}</b><small>${s}</small></span><span class="pr"></span></button>`;
  const draw = () => {
    const y = f.scrollTop, sb = g.rules.sandbox, way = ui.maps.way; $('.money', n).textContent = sb ? 'Sandbox' : fmtMoney(P.cash);
    f.innerHTML = `${sb ? '' : `<div class="fld"><span>Money</span><div class="opts">${[1e5, 1e6, 1e7, 1e8].map((k) => `<button data-a="cash" data-v="${k}">+${fmtMoney(k)}</button>`).join('')}</div></div>`}<div class="two">${two('god', p.god, 'You and what you drive', 'Mortal', 'Invincible')}${two('ammo', p.endless, 'Ammo', 'Counted', 'Endless')}${two('law', g.rules.noHeat, 'Police', 'On duty', 'On holiday')}</div>
      <div class="rows" style="padding:0">${row('cars', 'cars', 'Any vehicle, free', 'Brought to you, or kept in your garage')}${row('guns', 'guns', 'Any gun, free', 'All of them, with ammo and armour')}${row('heal', 'heart', 'Fill me up', 'Health, armour and all ammo')}${row('fix', 'mods', 'Repair my vehicle', p.veh ? 'Good as new' : 'You’re not in one', !p.veh)}${row('go', 'flag', 'Take me to my waypoint', way ? 'Right now' : 'Set one on the map first', !way)}${sb ? '' : row('rank', 'star', 'Ten ranks up', `You’re rank ${P.rank}. Shops sell more to higher ranks`, P.rank >= 100)}${g.net?.on ? '' : row('world', 'gear', 'Time and weather', 'On your phone')}</div>`; f.scrollTop = y;
  };
  act(n, async (a, v) => {
    if (a === 'x') return ui.back(); if (a === 'cars' || a === 'guns') return ui.open(a, { gift: true }); if (a === 'world') return ui.open('phone', { app: 'world' });
    if (a === 'cash') { P.cash = Math.min(1e12, P.cash + +v); g.hud?.money(+v); g.sfx?.('buy'); P.save(); } else if (a === 'god') p.god = v === '1'; else if (a === 'ammo') { g.rules.endless = v === '1'; g.hud?.weapon(true); } else if (a === 'law') { g.rules.noHeat = v === '1'; if (g.rules.noHeat) g.heat.clear(); }
    else if (a === 'heal') { p.hp = p.maxHp; p.armor = 100; p.burnT = 0; for (const k in AMMO) L.giveAmmo(k, 1e6); P.save(); g.sfx?.('heal', p.p); g.hud?.weapon(true); ui.toast('Full up.'); } else if (a === 'fix') { p.veh?.repair(); g.sfx?.('spray', p.p); ui.toast('Good as new.'); } else if (a === 'rank') L.addXp(Math.max(1, xpFor(Math.min(100, rankOf(P.xp) + 10)) - P.xp));
    else if (a === 'go') { const w = ui.maps.way; if (!w) return; if (g.jobs?.cur) return ui.toast('Finish the job first.'); ui.close(); return L.cab(w.x, w.z, p.yaw); } draw();
  }); n.addEventListener('click', (e) => { if (e.target === n) ui.close(); }); draw(); return { el: n, toggle: 'god' };
};
