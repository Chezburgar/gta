// The small card at the top of the screen while the phone rings or a call is on.
import { el } from './hud.js';
import { svg } from './icons.js';
import { esc } from '../core/util.js';

export class CallCard {
  constructor(g) {
    this.g = g; this.key = ''; this.n = el('<div class="callcard" role="status" hidden></div>'); document.body.append(this.n); g.on('ui', () => this.update());
    this.n.addEventListener('pointerdown', (e) => { const a = e.target.closest('button')?.dataset.a, L = g.line; if (!a) return; e.preventDefault(); e.stopPropagation(); if (e.pointerType === 'touch') g.touch?.wake(); if (a === 'yes') L.answer(); else if (a === 'no') L.hang(); else if (L.cur) { L.cur.mute = !L.cur.mute; L.rev++; } });
  }
  update() {
    const g = this.g, s = !g.player || g.hud.root.hidden || g.cine || g.ui.cur?.name === 'phone' ? null : g.line.sign(), m = g.input.mode, T = m === 'touch', key = s ? [s.who, s.st, s.clock, s.mute, s.talk, s.more, m].join('|') : ''; if (key === this.key) return; this.key = key; this.n.hidden = !s; if (!s) return; const k = (t) => g.hud.keys(t), b = (a, c, i, t) => `<button data-a="${a}" class="${c}" tabindex="-1" aria-label="${t}">${svg(i)}</button>`;
    this.n.className = 'callcard ' + s.st + (s.talk ? ' talk' : ''); const pad = m === 'pad';
    this.n.innerHTML = `<i class="ph">${svg(s.st === 'on' && s.mute ? 'x' : 'phone')}</i><div><b>${esc(s.who)}</b><span>${s.st === 'in' ? `is calling${s.more ? `, ${s.more} more on the line` : ''}` : s.st === 'out' ? 'Ringing…' : s.clock + (s.mute ? ', you’re muted' : '')}</span></div>${T ? (s.st === 'in' ? b('no', 'red', 'x', 'Decline') + b('yes', 'grn', 'check', 'Answer') : (s.st === 'on' ? b('mute', s.mute ? 'off' : '', 'mic', 'Mute') : '') + b('no', 'red', 'x', 'Hang up')) : `<em>${s.st === 'in' ? (pad ? '' : k('[voice] answer ')) + k('[phone] open') : s.st === 'on' ? (pad ? '' : k(`[voice] ${s.mute ? 'unmute' : 'mute'} `)) + k('[phone] open') : k('[phone] open')}</em>`}`;
  }
}
