// The arsenal. All makers and models are invented. Row: name|maker|tier|metal,furniture|spec
import { hashStr, RNG, lerp, clamp } from '../core/util.js';

export const MAKERS = {
  tallow: ['Tallow & Sons', 'Walnut, steel and strong opinions.'], grackle: ['Grackle', 'Modular. Everything clips to everything.'], molotka: ['Molotka', 'Works underwater, in mud and in court.'], eisen: ['Eisenkraut', 'Over-engineered and proud of it.'], pellegra: ['Pellegra', 'Hand-engraved trouble.'],
  rowe: ['Rowe & Daughters', 'By appointment to nobody in particular.'], tetsuba: ['Tetsuba', 'Quiet, precise, slightly disappointed in you.'], lava: ['Lavasmith', 'Custom shop. Neon by request.'], quillon: ['Quillon', 'The magazine is in the back. So is the receipt.'], halberd: ['Halberd Arsenal', 'Fell off the back of a hovercraft.'],
  shed: ['Shed No. 9', 'Built with love and a hacksaw.'], barnacle: ['Barnacle Marine', 'Rust is a feature.'], oddwell: ['Dr. Oddwell', 'Peer review pending.'],
};
const TINT = { blued: '#333a45', black: '#24262a', steel: '#7f858c', nickel: '#c4c9ce', gold: '#c99a3c', bronze: '#7a5a34', tan: '#b09a72', olive: '#4d5338', white: '#e4e5e1', grey: '#565b61', walnut: '#5f3a20', cherry: '#7a2e1c', birch: '#b98a52', ivory: '#e6dcc3', carbon: '#1d1f22', teal: '#0f8f86', papaya: '#f07818', pink: '#e8447a', lime: '#9fd01e', violet: '#6a2fb0', red: '#b81d1d', blue: '#1b56b8', yellow: '#e8b81c', rust: '#7d4a2c', mint: '#8fd8c0', brown: '#4a3022', rose: '#c98a7a' };

/** cls: label, wheel slot, damage, rpm, magazine, reload s, range m, spread deg, kick, price, mode */
export const GCLS = {
  pistol: { n: 'Pistol', slot: 1, dmg: [19, 32], rpm: [330, 470], mag: [8, 20], rel: [1.7, 1.2], range: [60, 95], spr: [1.7, 0.8], kick: [1.5, 1.1], price: [280, 9800], fam: 'pistol' },
  cannon: { n: 'Hand cannon', slot: 1, dmg: [55, 118], rpm: [115, 190], mag: [5, 8], rel: [2.9, 2.0], range: [70, 120], spr: [1.5, 0.7], kick: [4.2, 3.6], price: [900, 24e3], fam: 'revolver' },
  mpistol: { n: 'Machine pistol', slot: 2, dmg: [14, 19], rpm: [780, 1150], mag: [18, 36], rel: [1.7, 1.3], range: [38, 58], spr: [3.6, 2.2], kick: [1.3, 1.0], price: [1900, 21e3], fam: 'pistol', auto: 1 },
  smg: { n: 'SMG', slot: 2, dmg: [16, 24], rpm: [560, 1050], mag: [25, 50], rel: [2.3, 1.6], range: [55, 85], spr: [2.5, 1.2], kick: [1.1, 0.75], price: [1500, 38e3], fam: 'smg', auto: 1 },
  shotgun: { n: 'Shotgun', slot: 3, dmg: [8.5, 14], rpm: [62, 90], mag: [4, 9], rel: [3.4, 2.4], range: [26, 40], spr: [5.6, 3.6], kick: [5.5, 4.4], price: [700, 34e3], fam: 'shotgun', pellets: 9 },
  rifle: { n: 'Assault rifle', slot: 4, dmg: [23, 36], rpm: [560, 860], mag: [25, 40], rel: [2.6, 1.8], range: [120, 190], spr: [1.5, 0.65], kick: [1.35, 0.9], price: [3200, 72e3], fam: 'rifle', auto: 1 },
  dmr: { n: 'Marksman rifle', slot: 4, dmg: [48, 78], rpm: [210, 330], mag: [10, 20], rel: [2.6, 2.0], range: [220, 340], spr: [0.7, 0.28], kick: [2.4, 1.8], price: [6800, 84e3], fam: 'rifle', zoom: 3 },
  sniper: { n: 'Sniper rifle', slot: 5, dmg: [130, 330], rpm: [38, 62], mag: [4, 10], rel: [3.4, 2.5], range: [420, 850], spr: [0.18, 0.02], kick: [6, 4.5], price: [5200, 165e3], fam: 'sniper', zoom: 6 },
  lmg: { n: 'Machine gun', slot: 6, dmg: [25, 38], rpm: [520, 940], mag: [75, 200], rel: [5.2, 3.8], range: [140, 220], spr: [2.4, 1.3], kick: [1.2, 0.8], price: [9800, 128e3], fam: 'lmg', auto: 1, slow: 0.88 },
  mini: { n: 'Minigun', slot: 6, dmg: [19, 26], rpm: [2100, 3400], mag: [500, 1200], rel: [6.5, 5], range: [130, 190], spr: [3.0, 1.9], kick: [0.45, 0.3], price: [145e3, 420e3], fam: 'lmg', auto: 1, slow: 0.72, spin: 0.7 },
  launcher: { n: 'Launcher', slot: 7, dmg: [180, 420], rpm: [40, 95], mag: [1, 6], rel: [3.8, 2.8], range: [260, 420], spr: [0.8, 0.3], kick: [7, 5], price: [22e3, 380e3], fam: 'launcher', slow: 0.86 },
  odd: { n: 'Curiosity', slot: 8, dmg: [20, 60], rpm: [120, 600], mag: [12, 40], rel: [2.6, 1.8], range: [60, 160], spr: [1.2, 0.5], kick: [1.6, 1], price: [4200, 460e3], fam: 'odd' },
  melee: { n: 'Melee', slot: 0, dmg: [26, 88], rpm: [70, 150], mag: [0, 0], rel: [0, 0], range: [1.6, 2.3], spr: [0, 0], kick: [0, 0], price: [15, 7800], fam: 'melee' },
  thrown: { n: 'Throwable', slot: 9, dmg: [140, 260], rpm: [55, 75], mag: [1, 1], rel: [0.6, 0.6], range: [35, 45], spr: [0, 0], kick: [0, 0], price: [90, 900], fam: 'thrown' },
};
const ROWS = {
pistol: `
Deacon .45|tallow|.3|blued,walnut|mag8
Deacon Commander|tallow|.42|steel,black|L.17 mag8 muz=comp
Deacon Longslide|tallow|.62|nickel,ivory|L.235 mag9 vent
Pocket Preacher|tallow|.08|nickel,walnut|L.13 gl.075 mag6 h.028
Sexton Officer's|tallow|.36|black,cherry|L.155 mag7
Churchyard Shift|tallow|.55|black,black|mag8 muz=supp
Fledgling 9|grackle|.12|black,black|sty=poly poly mag15
Full Flight 9|grackle|.34|black,tan|sty=poly poly L.2 mag17 light
Night Heron 9|grackle|.58|black,black|sty=poly poly mag17 muz=supp s=dot
Magpie Micro|grackle|.18|black,pink|sty=poly poly L.14 gl.08 mag10 h.029
Jackdaw 10mm|grackle|.52|tan,tan|sty=poly poly L.21 mag15 full light
Corvid Match|grackle|.86|grey,black|sty=poly poly L.23 mag20 muz=comp s=dot full
Samovar|molotka|0|steel,brown|L.16 gl.085 mag8
Tovarisch|molotka|.16|blued,brown|L.195 w.024 mag8
Sputnik 9|molotka|.38|black,black|sty=poly poly mag17
Babka Compact|molotka|.1|rust,brown|L.15 mag8
Kniegelenk|eisen|.4|blued,walnut|sty=toggle L.17 a.42 mag8
Kniegelenk Lang|eisen|.66|blued,walnut|sty=toggle L.28 a.42 mag12 st=wood
Handfeger|eisen|.46|steel,birch|sty=broom L.2 a.16 mag10
Handfeger Karabiner|eisen|.72|blued,birch|sty=broom L.34 a.16 mag20 st=wood
Nachtwache|eisen|.56|black,black|poly mag16 light s=dot
Kleinlaut|eisen|.24|black,grey|L.15 mag9 muz=supp
Serenata Nove|pellegra|.32|black,black|L.21 vent mag15
Serenata Inox|pellegra|.5|nickel,carbon|L.21 vent mag15
Canzone Compatta|pellegra|.28|nickel,rose|L.16 gl.085 mag10
Tenore Lungo|pellegra|.74|gold,ivory|L.255 vent mag15
Pain au Plomb|quillon|.2|grey,olive|L.19 mag9
Petit Souci|quillon|.06|steel,black|L.12 gl.07 mag6 h.027
Suzume T-2|tetsuba|.44|white,carbon|sty=poly poly mag14
Tsuru T-5|tetsuba|.8|white,red|sty=poly poly L.215 mag18 s=dot muz=comp
Gilded Gecko|lava|.9|gold,teal|L.2 vent mag16 muz=comp
Pink Slip|lava|.48|pink,white|sty=poly poly mag15
Teal Appeal|lava|.54|teal,ivory|mag10 vent
Sunset Strip|lava|.7|papaya,violet|sty=poly poly L.205 mag17 s=dot
Standard Issue|halberd|.3|tan,tan|sty=poly poly mag17 full
Quiet Quitting|halberd|.68|olive,black|sty=poly poly mag17 muz=fat s=dot light
Finders Keepers|shed|.02|rust,rust|L.165 mag7`,
cannon: `
Frontier Six|tallow|.14|blued,walnut|L.13 mag6 lug0
Frontier Longhorn|tallow|.34|steel,ivory|L.2 mag6 lug0
Sheriff's Regret|tallow|.42|nickel,ivory|L.15 mag6 lug0
Snubnose Nancy|tallow|.08|blued,brown|L.05 mag5 r.019
Widow's Peak .357|tallow|.4|blued,cherry|L.11 mag6 g=square
Big Regret .44|tallow|.66|steel,black|L.18 mag6 rib g=square lug=full r.023
Last Eruption|lava|1|gold,red|L.2 mag6 rib g=square lug=full r.026 br.012 muz=comp fx=boombolt dmg170 rpm150 uniq
Bigger Regret .500|tallow|.9|steel,black|L.24 mag5 rib g=square lug=full r.026 br.012 muz=comp
Constable Mk IV|rowe|.12|blued,walnut|L.12 mag6 g=square
Brigadier Mk VI|rowe|.36|blued,birch|L.15 mag6 g=square lug=full
Commissar R-95|molotka|.1|blued,brown|L.11 mag7 g=square lug0
Commissar Silent|molotka|.5|black,brown|L.11 mag7 g=square lug0 muz=supp
Rosetta .38|pellegra|.26|nickel,rose|L.075 mag6 g=square
Rosetta Bersaglio|pellegra|.7|black,birch|L.2 mag6 rib g=square lug=full s=dot
Le Mistral|quillon|.6|nickel,black|L.16 mag6 rib g=square lug=full
Dreizack .44|eisen|.74|steel,carbon|L.17 mag6 rib g=square lug=full s=dot
Magma .44|lava|.8|papaya,black|L.19 mag6 rib g=square lug=full r.023
Tiki Torch|lava|.58|bronze,teal|L.14 mag6
Double Trouble|tallow|.76|blued,walnut|L.17 mag9 dbl r.026
Hand Howitzer|shed|.84|steel,rust|L.09 mag5 r.029 br.015 g=square
Buntline Betty|tallow|.52|nickel,walnut|L.32 mag6 lug0 st=wood
Mesa .50|tallow|.62|steel,black|fam=pistol sty=big L.27 h.04 w.031 mag7 gd.052
Mesa .50 Midas|lava|.94|gold,black|fam=pistol sty=big L.27 h.04 w.031 mag7 gd.052
Mesa Tiger|lava|.86|papaya,black|fam=pistol sty=big L.3 h.04 w.031 mag8 gd.052 muz=comp`,
mpistol: `
Stutterbird|grackle|.3|black,black|sty=poly poly mag33 ext.06
Murmuration|grackle|.72|black,grey|sty=poly poly mag36 ext.07 muz=comp s=dot st=wire
Magpie Auto|grackle|.18|grey,pink|sty=poly poly L.16 mag20 ext.03
Nachtwache Schnell|eisen|.46|black,black|poly mag30 ext.05 st=wire
Handfeger Schnell|eisen|.6|blued,birch|sty=broom L.24 a.16 mag20 st=wood
Chatterbox|molotka|.24|blued,brown|L.21 mag20 st=wood
Raffica|pellegra|.52|black,black|L.22 vent mag20 ext.03 fg=vert
Hachi T-8|tetsuba|.84|white,carbon|sty=poly poly L.19 mag30 ext.05 s=dot
Frelon|quillon|.36|grey,olive|L.18 mag24 ext.04
Wasp Nest|lava|.66|yellow,black|sty=poly poly mag33 dmag s=dot
Backup Plan|halberd|.56|olive,olive|sty=poly poly mag30 ext.05 fg=vert
Rattler|shed|.06|rust,brown|L.17 mag18 ext.04
Pool Party|lava|.9|teal,papaya|sty=poly poly L.2 mag36 dmag muz=comp
House Edge|pellegra|1|gold,cherry|L.24 vent mag77 ext.07 fg=vert muz=comp s=dot rpm1177 dmg24 uniq`,
smg: `
Levanter Nine|quillon|.16|black,black|sty=box mag25
Levanter Mini|quillon|.3|black,black|sty=box L.06 mag25 ml.07
Levanter Suppressed|quillon|.5|grey,black|sty=box mag32 muz=fat s=dot
Ten Cents|tallow|.12|black,black|sty=box L.05 mag30 ml.11
Ten Cents Hush Money|tallow|.4|black,black|sty=box L.05 mag30 ml.11 muz=fat
Plumber's Mate|rowe|.02|steel,steel|sty=tube sidemag mag32
Plumber's Mate Mk V|rowe|.22|blued,walnut|sty=tube sidemag mag32 st=wood
Grease Monkey|tallow|.08|grey,grey|sty=tube mag30 st=wire
Chicago Typist|tallow|.44|blued,walnut|sty=tommy mag50
Chicago Typist Junior|tallow|.28|blued,walnut|sty=tommy mag=box ml.13 mag30
Typist Gold Edition|lava|.92|gold,ivory|sty=tommy mag50
Trench Broom|eisen|.2|blued,birch|sty=tube mag=box st=wood mag32 L.12
Kurzschluss 9|eisen|.48|black,black|sty=mp mag30
Kurzschluss 9 Leise|eisen|.62|black,black|sty=mp mag30 muz=fat st=wire
Kurzschluss K|eisen|.42|black,black|sty=mp L.03 mag30 st=none fg=vert
Kurzschluss Zehn|eisen|.7|black,grey|sty=mp mag30 ml.17 mag=box s=dot rail
Dedushka|molotka|.26|blued,birch|sty=tube mag=drum ml.12 mag71 st=wood
Bizonchik|molotka|.56|black,black|sty=mp hg=poly mag=box mag64 st=wire
Kikimora|molotka|.34|black,brown|sty=mp mag30 st=wire
Skorpionka|molotka|.32|blued,birch|sty=box L.04 mag20 ml.06
Dodici|pellegra|.24|grey,black|sty=tube mag32 L.08
Staffetta|pellegra|.64|black,carbon|sty=mp mag30 rail s=holo st=thumb fg=vert
Kaiten T-9|tetsuba|.78|white,carbon|sty=pup mag50 clear
Hayabusa SMG|tetsuba|.86|white,red|sty=vec mag30 s=holo
Kitsunebi|tetsuba|.66|grey,carbon|sty=pup mag40
Starling|grackle|.36|black,tan|sty=vec mag25 s=dot
Starling Silent|grackle|.68|black,black|sty=vec mag30 muz=fat s=dot
Shrike PCC|grackle|.54|tan,tan|sty=mp hg=rail rail s=holo mag33 mag=box st=tube
Cuckoo Clock|grackle|.46|grey,black|sty=mp hg=rail rail mag=drum mag50 st=tube s=dot
Guêpe Royale|quillon|.6|black,olive|sty=pup mag50
Mitraillette Marie|quillon|.38|steel,walnut|sty=tube mag32 st=wood
Hot Lava|lava|.82|papaya,black|sty=vec mag36 ml.18 s=holo muz=comp
Neon Tetra|lava|.74|violet,lime|sty=pup mag50 s=holo
Miami Voice|lava|.58|white,pink|sty=box mag40 ml.13 muz=comp s=dot
Boarding Party|barnacle|.4|olive,olive|sty=mp mag30 st=wire fg=vert
Garden Sten|shed|.04|rust,rust|sty=tube mag28 st=wire
Halberd PDW|halberd|.8|tan,tan|sty=vec mag40 ml.18 s=holo fg=vert`,
shotgun: `
Barnstorm 12|tallow|.1|blued,walnut|sty=pump mag5
Barnstorm Tactical|tallow|.38|black,black|sty=pump pg st=tube mag7 heat shells s=dot
Barnstorm Shorty|tallow|.24|black,black|sty=pump pg L.3 mag4 tube.7
Trench Sweeper|tallow|.34|blued,walnut|sty=pump heat mag6 L.48
Coach Gun|tallow|.16|steel,walnut|sty=double L.42 mag2
Lever Lady|tallow|.46|nickel,cherry|sty=lever L.42 mag6
Lever Lady Mare's Leg|tallow|.4|blued,walnut|sty=lever L.26 mag5 st=none pg
Sawn-Off Sally|shed|.06|rust,walnut|sty=sawn L.22 mag2
Sally's Twin|shed|.3|rust,brown|sty=sawn L.28 mag2 ou
Doorbell|halberd|.52|black,black|sty=pump pg L.32 mag6 heat s=dot st=tube
Holland Park Side-by-Side|rowe|.76|steel,walnut|sty=double L.7 mag2
Over & Under Duchess|rowe|.7|steel,cherry|sty=double L.72 mag2 ou
Groundskeeper|rowe|.2|blued,birch|sty=pump mag5 L.56
Doppietta|pellegra|.6|nickel,rose|sty=double L.66 mag2 ou
Semiauto Soprano|pellegra|.64|black,black|sty=auto mag7 rpm210 L.52
Soprano Tattico|pellegra|.8|black,black|sty=auto pg st=thumb mag8 rpm230 s=holo shells
Spazzino 12|pellegra|.56|black,black|sty=pump pg st=wire heat mag8 L.44
Kosmonaut|molotka|.58|blued,birch|sty=pump mag4 L.52 big
Saigak Drum|molotka|.74|black,black|sty=drum mag12 rpm260 hg=poly
Volna Pump|molotka|.18|rust,birch|sty=pump mag5
Eisenregen|eisen|.72|black,black|sty=auto mag8 rpm240 pg st=thumb s=dot
Dreiläufer|eisen|.66|steel,walnut|sty=double L.62 mag3 ou
Hornbill|grackle|.5|tan,tan|sty=pump pg st=tube mag7 heat s=holo shells
Rookery AA|grackle|.92|black,tan|sty=drum mag20 rpm320 s=holo
Shoebill Bullpup|grackle|.68|black,black|sty=pup mag14
Le Canard|quillon|.44|grey,olive|sty=auto mag6 rpm180
Boîte à Bruit|quillon|.62|grey,olive|sty=pup mag12
Kaminari 12|tetsuba|.88|white,carbon|sty=auto pg st=thumb mag10 rpm260 s=holo
Luau Lead|lava|.54|papaya,ivory|sty=pump mag7 heat
Party Popper|lava|.84|pink,teal|sty=drum mag16 rpm280 s=dot
Gilt Trip|lava|.95|gold,cherry|sty=double L.4 mag2
Exact Change|halberd|1|gold,black|sty=drum L.42 mag24 rpm300 s=holo dmg15 uniq
Marine Boarding 12|barnacle|.36|nickel,black|sty=pump mag8 L.5 pg st=fixed
Riot Act|halberd|.48|olive,olive|sty=pump pg st=tube mag8 L.5 heat`,
rifle: `
Grackle Standard|grackle|.2|black,black|mag30 hg=rib handle st=tube
Grackle Standard CQB|grackle|.36|black,black|L.26 hl.16 mag30 fg=vert s=dot
Grackle Standard Marksman|grackle|.5|tan,black|L.44 hl.26 mag30 s=scope fg=bipod
Grackle Standard Boom|grackle|.66|black,tan|mag30 gl s=holo
Raven Carbine|grackle|.44|black,tan|L.3 hl.2 mag30 s=holo fg=ang hc
Raven Blackout|grackle|.7|black,black|L.24 hl.18 mag30 muz=fat s=holo
Bird of Prey|grackle|.88|grey,black|L.36 hl.27 mag40 s=holo fg=ang muz=brake
Albatross SBR|grackle|.62|white,black|L.22 hl.15 mag30 s=dot fg=vert muz=comp
Weekend Patriot|tallow|.28|black,black|L.46 hl.28 hg=rib handle st=fixed mag20
Homestead 5.56|tallow|.4|blued,walnut|L.4 hl.24 hg=poly st=wood mag30 s=iron hc
Molotka MT-7|molotka|.14|blued,cherry|sty=ak mag30
Molotka MT-7 Folding|molotka|.26|blued,cherry|sty=ak st=wire mag30
Molotka MT-7P|molotka|.38|black,brown|sty=ak mag30 muz=brake
Molotka MT-12|molotka|.68|black,black|sty=ak mag30 muz=brake s=holo st=tube fg=vert
Molotka Krinka|molotka|.32|black,cherry|sty=ak L.24 mag30 muz=cone st=wire
Dacha Special|molotka|.06|rust,birch|sty=ak mag30
Golden Bear|lava|.94|gold,cherry|sty=ak mag30 magc
Gorynych Bullpup|molotka|.54|black,black|sty=pup mag30 muz=brake
Sturmkatze|eisen|.3|blued,birch|sty=old mag30
Altmeister|eisen|.42|black,black|sty=fal hg=poly mag20 st=fixed dmg34
Durchblick|eisen|.56|black,black|sty=block mag30 handle s=tube
Eisenkraut E-4|eisen|.78|tan,tan|mag30 s=holo fg=vert st=thumb L.34
Eisenkraut E-4 Kompakt|eisen|.72|black,black|L.24 hl.16 mag30 s=dot fg=ang muz=brake
Nebelkrähe|eisen|.86|grey,grey|sty=block mag30 muz=fat s=holo
Vespro|pellegra|.6|tan,tan|sty=block mag30 s=holo L.4
Settanta|pellegra|.34|blued,black|sty=fal hg=rib mag30 st=skel
Opera Buffa|pellegra|.82|nickel,rose|sty=fal hg=wood mag30 st=wood s=tube
Clairon F1|quillon|.36|black,olive|sty=pup handle mag25
Clairon F2|quillon|.52|grey,olive|sty=pup mag30 s=holo
Clairon Commando|quillon|.64|black,black|sty=pup L.26 mag30 s=dot fg=vert
Tavernier|quillon|.74|tan,tan|sty=pup mag30 s=holo muz=brake
Rowe Inside-Out|rowe|.22|olive,olive|sty=pup mag30 s=scope
Rowe Jungle Carbine|rowe|.48|olive,walnut|sty=fal hg=wood mag20 st=wood
Tetsuba Kaze|tetsuba|.58|black,carbon|sty=block mag30 s=holo
Tetsuba Ghost|tetsuba|.84|white,carbon|sty=block mag30 muz=fat s=holo fg=vert
Tetsuba Oni|tetsuba|.96|white,red|sty=block mag36 s=holo muz=brake L.42
Halberd Regular|halberd|.46|tan,tan|mag30 s=scope fg=ang L.4
Halberd Spear|halberd|.8|tan,tan|sty=block mag25 muz=fat s=tube dmg36
Halberd Grunt|halberd|.18|olive,olive|L.4 hl.24 hg=poly hc st=fixed mag30 handle
Magma AR|lava|.76|papaya,black|mag30 s=holo muz=brake fg=ang mag=clear
Vice Grip|lava|.64|pink,teal|mag30 L.3 hl.2 s=dot hc magc
Reef Shark|lava|.7|teal,black|mag30 s=holo muz=comp fg=vert
Killer Queen|lava|.9|violet,gold|mag40 s=holo fg=ang muz=brake mag=drum
Tiger Lily|lava|.68|papaya,ivory|sty=ak mag30 magc s=dot
Barnacle Deck Rifle|barnacle|.3|nickel,black|L.4 hg=poly hc st=skel mag30
Prime Time|tetsuba|1|white,red|sty=block mag50 rpm820 s=holo muz=supp fg=vert L.42 dmg40 uniq
Backyard Special|shed|.02|rust,brown|mag20 hg=rib st=wire handle L.32`,
dmr: `
Woodpecker 7.62|grackle|.4|black,black|L.48 hl.28 mag20 s=scope fg=bipod
Kestrel DMR|grackle|.66|tan,tan|L.5 hl.3 mag20 s=long fg=bipod muz=brake
Grand Ol' Party|tallow|.24|blued,walnut|sty=fal hg=wood st=wood mag8 ml.03 L.5
Fourteen Karat|tallow|.44|blued,walnut|sty=fal hg=wood st=wood mag20 L.52 s=scope
Free Armful|quillon|.34|blued,walnut|sty=fal mag20 L.5
Free Armful Para|quillon|.5|black,black|sty=fal mag20 L.42 st=wire s=dot
Dragoon|molotka|.48|blued,birch|fam=sniper sty=semi hg=poly L.56 mag10 st=thumb s=scope muz=flash fg0
Dragoon Polymer|molotka|.62|black,black|fam=sniper sty=semi hg=poly L.56 mag10 st=thumb s=scope muz=brake fg0
Vintorka|molotka|.74|black,brown|fam=sniper sty=semi hg=poly L.28 mag20 muz=fat s=scope fg0
Eisenkraut Geduld|eisen|.82|black,black|fam=sniper sty=semi hg=poly L.6 mag10 s=long
Rowe Warden|rowe|.7|olive,olive|sty=block L.5 mag20 s=long fg=bipod
Tetsuba Kyudo|tetsuba|.9|white,carbon|sty=block L.52 mag20 s=long muz=fat fg=bipod
Halberd Overwatch|halberd|.78|tan,tan|L.5 hl.3 mag20 s=long muz=fat fg=bipod
Sundowner|lava|.86|papaya,violet|sty=block L.5 mag15 s=long muz=brake
Cane Cutter|shed|.1|rust,birch|sty=ak L.46 mag10 s=scope`,
sniper: `
Farmhand .30|tallow|.06|blued,walnut|mag5 s=scope L.56
Long Tuesday|tallow|.34|blued,walnut|mag5 L.64
Whitetail Magnum|tallow|.5|nickel,black|sty=chassis mag5 L.64
Buffalo Bill Due|tallow|.62|blued,cherry|L.78 mag1 dmg300 br.014 s=iron
Rowe No. 4|rowe|.18|blued,birch|mag10 L.6 s=scope rpm62
Rowe Gamekeeper|rowe|.44|steel,walnut|mag5 L.62
Rowe Arctic|rowe|.72|white,olive|sty=chassis mag5 L.68
Rowe Arctic Magnum|rowe|.86|black,olive|sty=chassis mag5 L.74 flute
Mosina|molotka|.1|blued,birch|mag5 L.7 s=scope
Mosina Winter|molotka|.3|white,birch|mag5 L.7
Event Horizon|molotka|.88|black,tan|sty=chassis mag5 L.8 flute s=huge
Deep Six|barnacle|1|teal,gold|sty=semi L.86 br.02 mag6 rpm80 muz=brake s=huge shroud fx=boombolt dmg250 uniq
Karabiner Opa|eisen|.14|blued,walnut|mag5 L.6 s=scope
Scharfblick|eisen|.66|grey,black|sty=chassis mag8 L.64
Fernweh .338|eisen|.8|black,black|sty=chassis mag6 L.72 muz=brake s=huge
Pellegra Cacciatore|pellegra|.4|nickel,rose|mag4 L.6
Tetsuba Shizuka|tetsuba|.76|white,carbon|sty=chassis mag6 L.6 muz=fat
Tetsuba Yumi|tetsuba|.92|white,red|sty=chassis mag8 L.7 s=huge flute
Mauvais Temps|quillon|.38|black,birch|mag10 L.6 s=scope
Hécatombe|quillon|.94|black,black|sty=chassis mag7 L.8 br.016 s=huge st=skel
Osprey Bolt|grackle|.58|tan,tan|sty=chassis mag10 L.62
Condor .50|grackle|.96|black,tan|fam=sniper sty=semi L.85 br.017 mag10 rpm95 muz=brake s=huge hg=rail
Halberd Anti-Everything|halberd|1|olive,olive|sty=semi L.88 br.018 mag10 rpm90 muz=brake s=huge shroud
Sea Fog|barnacle|.52|grey,grey|sty=chassis mag5 L.6 muz=supp
Lava Tube|lava|.84|papaya,black|sty=chassis mag6 L.7 flute s=huge
Copperhead|lava|.7|bronze,teal|sty=chassis mag6 L.66
Fence Sitter|shed|.02|rust,brown|mag3 L.54 s=scope`,
lmg: `
Pancake 27|molotka|.22|blued,birch|sty=pan mag47 st=wood
Pavlova|molotka|.5|blued,birch|mag100 st=wood
Medved|molotka|.76|black,black|mag150 muz=brake s=tube
Sägewerk|eisen|.6|blued,birch|mag100 rpm1150 st=wood
Kettensäge|eisen|.84|black,black|mag150 rpm1000 s=holo
Barn Burner|tallow|.34|blued,walnut|sty=drum mag75 st=wood
Pig Iron 60|tallow|.42|black,black|mag100
Brenda|rowe|.28|blued,walnut|sty=drum mag75 st=wood L.52
Murder of Crows|grackle|.56|black,tan|mag200 s=holo hg=rail rpm850
Flock Off|grackle|.8|tan,tan|mag200 s=holo hg=rail rpm900 muz=brake
Quillon Bavarde|quillon|.64|black,olive|mag200 s=dot rpm880
Tetsuba Taiko|tetsuba|.9|white,carbon|mag150 s=holo hg=rail
Halberd Long Speech|halberd|.7|olive,olive|mag100 dmg40
Mai Tai Fighter|lava|.86|papaya,teal|mag150 s=holo rpm900
Deckhand's Lament|barnacle|.38|rust,black|mag100
Extra Time|eisen|1|gold,black|mag200 rpm950 s=holo muz=brake dmg39 uniq
Water-Cooled Wilma|rowe|.46|olive,brown|sty=drum mag100 L.56 rpm560`,
mini: `
Halberd Lawnmower|halberd|.5|black,black|sty=mini mag600
Gatling Grandma|tallow|.2|bronze,walnut|sty=mini mag500 rpm1800 n8
Hurricane Party|lava|1|gold,papaya|sty=mini mag1000`,
launcher: `
RPG-Dva|molotka|.2|blued,birch|sty=rpg mag1 fx=rocket
RPG-Dva Birthday|lava|.44|gold,pink|sty=rpg mag1 fx=rocket bird
Stovepipe|halberd|.5|olive,black|sty=tube mag1 fx=rocket
Clingy|halberd|.86|tan,black|sty=tube mag1 fx=homing
Four Horsemen|halberd|.96|olive,olive|sty=quad mag4 rpm95 fx=rocket
Thumper|tallow|.24|blued,walnut|sty=gl1 mag1 fx=grenade
Six Pack|quillon|.66|black,olive|sty=gl6 mag6 rpm130 fx=grenade
Six Pack Sticky|grackle|.8|grey,papaya|sty=gl6 mag6 rpm120 fx=sticky
Fourth of Always|lava|.36|red,blue|sty=mortar mag5 rpm110 fx=firework
Mirv Your Enthusiasm|eisen|.92|black,red|sty=mortar mag3 rpm70 fx=cluster
Tear Jerker|halberd|.3|grey,black|sty=gl1 mag1 fx=gas`,
odd: `
Atomic Hairdryer|oddwell|.62|nickel,red|sty=ray mag30 rpm260 fx=ray dmg34
Atomic Hairdryer XL|oddwell|.8|gold,teal|sty=ray glow=g mag40 rpm420 fx=ray dmg38
Straight Line|oddwell|.95|white,carbon|sty=rail mag4 rpm45 fx=rail dmg420 zoom6 range900
Marshmallow Toaster|halberd|.5|olive,black|sty=flame mag120 rpm900 fx=flame dmg9 range17
Garden Dragon|shed|.2|rust,brown|sty=flame mag80 rpm900 fx=flame dmg7 range13
Hush Bow|grackle|.4|black,black|sty=bow mag1 rpm48 fx=bolt dmg120 zoom3 range160
Boom Bow|grackle|.76|black,red|sty=bow mag1 rpm44 fx=boombolt dmg210 zoom3 range160
Fish Finder|barnacle|.3|steel,black|sty=harpoon mag1 rpm44 fx=bolt dmg150 range90
Static Cling|oddwell|.86|bronze,walnut|sty=tesla mag60 rpm480 fx=tesla dmg22 range28
Cold Shoulder|oddwell|.78|white,blue|sty=freeze mag80 rpm700 fx=freeze dmg6 range18
Coconut Express|lava|.56|bronze,teal|sty=coco mag8 rpm85 fx=coconut dmg90 range90
Super Drencher|lava|.04|lime,blue|sty=soak mag60 rpm700 fx=water dmg1 range16
Help Me|barnacle|.1|papaya,papaya|sty=flare mag1 rpm50 fx=flare dmg70 range120`,
melee: `
Knuckle Sandwich|shed|.1|bronze,bronze|sty=knuckle dmg30 rpm150
Home Run Derby|tallow|.16|steel,birch|sty=bat
Home Wrecker|shed|.4|steel,walnut|sty=bat nails dmg58
Nine Iron|rowe|.24|nickel,black|sty=club
Cane Machete|barnacle|.42|steel,brown|sty=machete dmg62
Loose Change|barnacle|.12|steel,black|sty=knife dmg48 rpm140
Tight Fit|shed|.08|red,red|sty=wrench
Alibi|shed|.14|blue,blue|sty=crowbar
Breakfast Is Served|shed|.2|black,walnut|sty=pan
Lumber Party|tallow|.46|red,birch|sty=axe dmg74 rpm72
Structural Engineer|shed|.6|steel,birch|sty=hammer dmg92 rpm52
Up The Creek|lava|.3|papaya,birch|sty=paddle
Lawn Ornament|lava|.36|pink,pink|sty=flamingo
Catch of the Day|barnacle|.64|blue,blue|sty=swordfish dmg80
Last Encore|lava|.5|red,walnut|sty=guitar
Honourable Mention|tetsuba|.9|steel,black|sty=katana dmg96 rpm105
Batteries Included|halberd|.1|black,black|sty=torch dmg28
Right of Way|shed|.26|red,red|sty=sign dmg50
Lawn Care|halberd|.85|papaya,black|sty=saw dmg22 rpm600 auto`,
thrown: `
Pineapple|halberd|.4|olive,olive|sty=frag fx=frag dmg210
Clingfilm|halberd|.8|black,tan|sty=sticky fx=stick dmg240
House Red|shed|.2|red,ivory|sty=molotov fx=fire dmg60
Vanishing Act|halberd|.3|grey,white|sty=smoke fx=smoke dmg0
Coconut|lava|0|brown,brown|sty=coconut fx=bonk dmg45
Coconut Surprise|lava|.6|brown,brown|sty=coconut fuse fx=frag dmg190
Road Flare|barnacle|.05|red,red|sty=flare fx=flarestick dmg20`,
};
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const GUN = {}, GLIST = [];
const round3 = (v) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); return Math.round(v / p) * p; };
const STAT = new Set(['dmg', 'rpm', 'range', 'zoom', 'auto', 'fx', 'fam']);
for (const cls in ROWS) for (const row of ROWS[cls].trim().split('\n')) {
  const [name, mk, tier, cols, spec] = row.split('|'), C = GCLS[cls], S = {}, o = {}, t = +tier, r = new RNG(hashStr('gun' + name)), j = (k) => 1 + (r.next() - 0.5) * k;
  for (const w of (spec || '').split(/\s+/)) { if (!w) continue; let m, k, v; if ((m = w.match(/^([a-z]+)=(.+)$/))) { k = m[1]; v = m[2]; } else if ((m = w.match(/^([A-Za-z]+?)(\.?\d[\d.]*)$/))) { k = m[1]; v = +m[2]; } else { k = w; v = 1; } if (k === 'mag' && typeof v === 'number') o.mag = v; else if (STAT.has(k)) o[k] = v; else S[k] = v; }
  const L = (a) => lerp(a[0], a[1], t), id = slug(name), [m1, m2] = cols.split(',');
  const g = { id, name, mk, maker: MAKERS[mk][0], cls, clsName: C.n, slot: C.slot, tier: t, fam: o.fam || C.fam, S, cols: [TINT[m1], TINT[m2]], metal: !['white', 'papaya', 'pink', 'teal', 'lime', 'violet', 'red', 'blue', 'yellow', 'mint', 'tan', 'olive'].includes(m1), rough: m1 === 'rust' ? 0.85 : ['gold', 'nickel'].includes(m1) ? 0.18 : 0.38,
    dmg: o.dmg ?? +(L(C.dmg) * j(0.1)).toFixed(1), rpm: Math.round(o.rpm ?? L(C.rpm) * j(0.12)), mag: o.mag ?? Math.round(L(C.mag)), reload: +(L(C.rel) * j(0.1)).toFixed(2), range: Math.round(o.range ?? L(C.range) * j(0.08)), spread: +(L(C.spr) * j(0.12)).toFixed(3), kick: +(L(C.kick) * j(0.14)).toFixed(2), auto: !!(o.auto ?? C.auto), pellets: C.pellets || 1, zoom: o.zoom || C.zoom || (S.s === 'scope' ? 3 : S.s === 'long' ? 5 : S.s === 'holo' || S.s === 'dot' || S.s === 'tube' ? 1.6 : 1.35), fx: o.fx || null, silent: S.muz === 'supp' || S.muz === 'fat' || ['bow', 'harpoon'].includes(S.sty), slow: C.slow || 1, spin: C.spin || 0,
    price: round3(C.price[0] * Math.pow(C.price[1] / C.price[0], Math.pow(t, 0.92))) };
  if (S.sty === 'semi' && cls === 'sniper') g.rpm = o.rpm || 95; if (cls === 'shotgun' && g.rpm > 150) g.auto = S.sty === 'drum'; if (S.muz === 'supp' || S.muz === 'fat') g.dmg = +(g.dmg * 0.94).toFixed(1); if (S.big) g.dmg *= 1.35; if (cls === 'shotgun' && S.sty === 'sawn') { g.spread *= 1.5; g.dmg *= 1.15; } if (cls === 'shotgun' && g.mag <= 3) { g.rpm = 200; g.reload = Math.min(g.reload, 2.3); }
  g.rank = Math.round(Math.pow(t, 1.35) * ({ mini: 40, launcher: 32, sniper: 24, lmg: 26, odd: 24, rifle: 20, dmr: 20, smg: 14, shotgun: 14, mpistol: 12, cannon: 12, pistol: 7, melee: 5, thrown: 8 }[cls] ?? 10)); if (cls === 'mini') g.rank = 26 + Math.round(t * 10);
  const dps = g.dmg * g.pellets * g.rpm / 60; g.bars = cls === 'melee' || cls === 'thrown' ? [clamp(g.dmg / (cls === 'melee' ? 100 : 250), 0.03, 1), clamp(g.rpm / 160, 0.03, 1), clamp(g.range / (cls === 'melee' ? 2.4 : 45), 0.03, 1), 0.5] : [clamp(Math.log2(g.dmg * g.pellets / 12) / 5, 0.04, 1), clamp(Math.log2(g.rpm / 30) / 6, 0.04, 1), clamp(1 - g.spread / 6 * 0.9, 0.04, 1), clamp(Math.log2(g.range / 16) / 5.5, 0.04, 1)]; g.dps = Math.round(dps);
  /* ammo pool shared by class */ g.ammo = cls === 'cannon' ? 'heavy' : { pistol: 'light', mpistol: 'light', smg: 'light', shotgun: 'shell', rifle: 'rifle', dmr: 'rifle', sniper: 'long', lmg: 'rifle', mini: 'rifle', launcher: 'boom', odd: 'cell', thrown: id }[cls] || null;
  /* one of a kind: no shop has it */ if (S.uniq) { g.uniq = true; g.price = 0; g.rank = 0; }
  if (GUN[id]) throw new Error('duplicate gun ' + id); GUN[id] = g; GLIST.push(g);
}
export const AMMO = { light: ['Pistol & SMG rounds', 300, 1.2], heavy: ['Magnum rounds', 90, 4], shell: ['Shells', 80, 5], rifle: ['Rifle rounds', 400, 2.4], long: ['Sniper rounds', 50, 14], boom: ['Rockets & grenades', 15, 450], cell: ['Odd ammo', 160, 8] };
export const FIREARMS = GLIST.filter((g) => g.cls !== 'melee' && g.cls !== 'thrown');
export const ofClass = (...c) => GLIST.filter((g) => c.includes(g.cls));
