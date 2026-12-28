// Boots the game: loads the world behind the thermometer, then shows the title.
import { Game } from './game/game.js';
import { loadProfile } from './game/profile.js';
import { GUN } from './data/guns.js';
import { Traffic } from './game/traffic.js';
import { Flights } from './game/flights.js';
import { Peds } from './game/peds.js';
import { Talk } from './game/talk.js';
import { Venues } from './game/venues.js';
import { Heat } from './game/heat.js';
import { Spray } from './game/spray.js';
import { CashVan } from './game/cashvan.js';
import { Ascent } from './game/ascent.js';
import { Caldera } from './game/caldera.js';
import { Rig } from './game/platform.js';
import { Jackpot } from './game/jackpot.js';
import { Bullion } from './game/bullion.js';
import { Street } from './game/street.js';
import { Life } from './game/life.js';
import { Muscle } from './game/muscle.js';
import { Jobs } from './game/jobs.js';
import { Maps } from './ui/map.js';
import { Thumbs, Studio } from './ui/thumbs.js';
import { Hud } from './ui/hud.js';
import { UI } from './ui/ui.js';
import { ChatLog } from './ui/menus.js';
import './ui/shops.js';
import './ui/games.js';
import './ui/arcade.js';
import './ui/stalls.js';
import './ui/phone.js';
import './ui/music.js';
import { Flow, SHOTS } from './flow.js';
import { Touch } from './ui/touch.js';
import { Races } from './game/races.js';
import { Net } from './net/net.js';
import { Audio } from './audio/audio.js';
import { Voice } from './audio/voice.js';

const Q = new URLSearchParams(location.search), box = document.getElementById('load'), bar = box.querySelector('b'), txt = box.querySelector('p');
const say = (k, t) => { bar.style.width = Math.round(k * 100) + '%'; if (t) txt.textContent = t; };
const oops = (e) => { console.error(e); txt.innerHTML = 'The island didn’t load. ' + (/webgl/i.test(e?.message || '') ? 'This browser has no 3D graphics (WebGL 2) available.' : 'Reload the page to try again.'); };
async function boot() {
  const prof = loadProfile(); if (Q.has('q')) prof.set.q = +Q.get('q'); const g = new Game(document.getElementById('view'), prof); g.guns = GUN; if (Q.has('dev')) window.GAME = g; addEventListener('resize', () => g.resize());
  const im = new Image(); im.src = 'img/map.webp'; await g.load(say); await im.decode(); const maps = new Maps(g, im); g.maps = maps; const thumbs = new Thumbs(g), studio = new Studio(g), ui = new UI(g, maps, thumbs, studio); g.thumbs = thumbs; const hud = new Hud(g, maps, thumbs); ui.chat = new ChatLog(ui); g.chat = ui.chat;
  new Net(g); new Audio(g); new Voice(g); new Touch(g); new Street(g); g.systems.push(new Traffic(g), new Flights(g), new Peds(g), new Talk(g), new Venues(g), new Spray(g), new CashVan(g), new Ascent(g), new Caldera(g), new Rig(g), new Jackpot(g), new Bullion(g), new Heat(g), new Life(g), new Muscle(g), new Jobs(g), new Races(g)); g.on('ui', (dt) => { maps.blips = g.life.blips(); g.emit('blips', maps.blips); hud.update(dt); });
  for (const f of g.extra || []) f(g); const flow = new Flow(g, ui), s = SHOTS[0]; await g.preload((s.a[0] + s.b[0]) / 2, (s.a[2] + s.b[2]) / 2, say); flow.shot(s); addEventListener('pagehide', () => { if (g.player && !flow.keep) { prof.lastGun = g.player.gun; prof.save(true); } }); g.start(); if (Q.has('skip')) { box.remove(); await flow.play({ mode: Q.get('skip') || 'solo' }); } else { flow.title(true); setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 600); }, 250); } window.READY = true;
}
boot().catch(oops);
