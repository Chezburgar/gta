import { Game, SPAWN } from './game/game.js';
import { loadProfile } from './game/profile.js';
import { Traffic } from './game/traffic.js';
import { Peds } from './game/peds.js';
import { Heat } from './game/heat.js';

const Q = new URLSearchParams(location.search), prof = loadProfile(); if (Q.has('q')) prof.set.q = +Q.get('q');
const g = new Game(document.getElementById('view'), prof); if (Q.has('dev')) window.GAME = g; addEventListener('resize', () => g.resize());
const bar = document.getElementById('load'); await g.load((k, t) => { bar.textContent = Math.round(k * 100) + '% ' + t; });
const at = { x: +(Q.get('x') ?? SPAWN.x), z: +(Q.get('z') ?? SPAWN.z), yaw: +(Q.get('yaw') ?? 0) }; await g.preload(at.x, at.z, (k, t) => { bar.textContent = Math.round(k * 100) + '% ' + t; }); g.spawnPlayer(prof.look, at); g.systems.push(new Traffic(g), new Peds(g), new Heat(g)); g.player.equip('deacon-45'); g.input.blocked = false; bar.remove(); g.start(); window.READY = true;
