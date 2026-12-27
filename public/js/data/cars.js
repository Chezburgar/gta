// The showroom. Every brand and model here is invented for Heat Island.
// Row: name; class; body; tier 0-1; colours; head grille tail [wing]; extras; rim|tyre[:rim colour]; tweaks
export const BRANDS = {
  falcetti: ['Falcetti', 'Loud, low and red. Repairs billed by the gram.', `
Volpina V8;super;super;.3;c4161c;slim mouth round2;intake,diffuser,splitter;five|low;L4.42 H1.16
Volpina Spider;super;super;.34;f2c516;slim mouth round2;intake,diffuser,rollbar;five|low:2a2c30;L4.42 H1.14 open
Libeccio;sports;gt;.75;8a1015;tear oval round2;gill,diffuser;split|low;L4.6 H1.27
Corsaro 12;super;hyper;.55;d5121b;dots shark round1;intake,splitter,diffuser,stripes;blade|low;g.A0=.24
Fulmine GT;sports;gt;.95;f4f1e8,c4161c;slim shark round2 lip;hoodvents,gill,diffuser,stripes;ten|low:202226;L4.72 H1.25 A0=.4 A1=.56
Rapace;super;super;.7;ee8a12;wedge fang bar gt;intake,splitter,diffuser,skirt;mesh|low:1c1d20;L4.6 H1.1 W2.04
Lupara 512;classic;wedge;.8;c4161c;popup slot rect;strakes,louvers;five|low;L4.5 W1.98 H1.13
Notturna;classic;wedge;.6;15171a;popup slot round2;louvers,nostrils;holes|low:c9a04a;L4.1 H1.05
Vulcano LM;race;lemans;.8;d5121b,f4f1e8;tear none round2 big;splitter,diffuser,stripes;fan|slick;
Tempesta;super;super;.9;c4161c;bar mouth round2 wing;intake,scoops,splitter,diffuser;split|low:c9a04a;L4.66 H1.12 hipR.07
Carezza 250;classic;curvy;.95;a50f14;oval oval round1;vents,gill;wire|mid;L4.4 H1.18
Sirenetta;classic;roadster50;.7;d23a2a;oval oval round1;vents;wire|mid;L4.2
Pugnale;sports;gt;.6;1e4fa3;wedge mouth round2 duck;gill,splitter;star|low;L4.45 H1.28`],
  moravane: ['Moravane', 'Hypercars built by three people and a wind tunnel.', `
Aether R;super;hyper;.75;101820;slim fang bar;intake,splitter,diffuser,skirt;turbine|low:c9a04a;center2
Parallax;super;hyper;.6;5d2ba8;dots fang slim wing;intake,splitter,diffuser;blade|low;L4.6 H1.13
Singularis;super;hyper;1;f2f0ea,15171a;slim fang bar gt;intake,scoops,splitter,diffuser,stripes;mesh|low:1c1d20;L4.75 W2.08 H1.06 center4
Perihel;super;super;.82;0f7f86;bar shark bar;intake,splitter,diffuser;aero|low;L4.7 H1.1 center2
Umbra;super;hyper;.9;0b0c0e;slim fang slim big;intake,splitter,diffuser,skirt;blade|low:15161a;L4.7 H1.08 center4
Apogee GT;sports;gt;1;c9c4b4;slim mouth bar lip;gill,hoodvents,splitter,diffuser;turbine|low;L4.8 W1.98 H1.24
Terminus LM;race;lemans;1;ff6b14,101114;slim none bar big;splitter,diffuser;fan|slick:ff6b14;L4.9 W2.04
Solstice Zero;super;super;.95;e5e35a;bar mouth slim wing;intake,splitter,diffuser,scoops;three|low:15161a;L4.55 H1.09 center2`],
  rowe: ['Kestrel Rowe', 'Leather, walnut and a persistent drip of oil.', `
Marlowe GT;sports;gt;.55;1c3b2c;oval egg round1;gill;turbine|low;L4.72 H1.3
Goshawk V12;sports;gt;.85;5b6770;tear egg slim lip;gill,diffuser;ten|low;L4.8 H1.27
Sparrowhawk;sports;roadster;.6;1c3b2c;oval oval round1;hoops;split|low;L4.05 seat=tan
Redcap;classic;roadster50;.4;8f1f24;bugeye oval round1;;wire|mid;L3.7 W1.55 wb2.15 fo.72 seat=tan
Thornbury;classic;curvy;.75;b9bdc0;round1 egg round1;gill;wire|mid;L4.55 W1.72 H1.32 seat=red
Winterbourne;lux;lux;.8;2b2a33;stack upright vert;chromeline;turbine|low;L5.4 H1.55
Pemberley;lux;lux;1;e9e4d6,3a2a24;slim upright vert;chromeline;turbine|low;L5.75 H1.62 wb3.45 two=top
Fenwick Brake;sports;brake;.6;3f4f3a;oval egg round1;gill,rack;turbine|low;L4.75
Ashdown 4x4;suv;bigsuv;.7;20342a;round1 mesh vert;rack,sunroof;ten|mid;L5.0 H1.86
Tintagel;coupe;coupe;.7;4a1524;stack egg ell;chromeline;split|low;L4.85 H1.4
Merrow Six;classic;box80;.35;6b7f5a;round2 egg vert;chromeline;cap|mid;L4.6 chromeB
Bramble;compact;mini;.5;1c3b2c,f1efe8;round1 egg oval;spots,stripes;holes|mid;L3.1 two=top`],
  adlerhof: ['Adlerhof', 'Engine in the back, opinions in the front.', `
T77;sports;jdm;.6;8d9298;round1 smile bar duck;;five|low;L4.35 H1.3 g.C0=.93 g.C1=.6 cF.9 nF2.3 fo.92 rear
R9 Turbo;sports;jdm;.85;e8e6df;round1 mouth bar whale;intake,splitter;five|low:2a2c30;L4.38 W1.88 H1.29 g.C0=.93 g.C1=.6 cF.9 nF2.3 fo.92 hipR.09 rear
Habicht;super;super;.45;5c6166;tear mouth bar;intake,diffuser;split|low;L4.48 H1.18
Falke RS;sports;jdm;.95;f2c516;round1 wide bar gt;splitter,skirt,hoodvents;ten|low:15171a;L4.4 W1.9 H1.27 g.C0=.93 g.C1=.6 cF.9 nF2.3 hipR.09 rear
Sperber GT3;race;jdm;.55;f4f1e8,c4161c;round1 mouth bar big;splitter,skirt,diffuser,stripes;ten|slick:c9a04a;L4.5 W1.98 H1.22 g.C0=.93 g.C1=.6 cF.9 nF2.3 hipR.1 rear liv=num5
Kolibri;classic;curvy;.35;5aa7b0;round1 slot round1;;cap|mid;L3.95 W1.62 H1.28 rear
Eisvogel;sports;roadster;.55;1b5fa8;tear smile slim;hoops;star|low;L4.3
Milvus;suv;coupeSuv;.8;4a5158;tear wide bar;sunroof;five|low;L4.9
Storch LM-24;race;lemans;.9;f4f1e8,1b5fa8;round1 none dots big;splitter,diffuser,stripes;fan|slick:f4f1e8;L4.8 liv=num2`],
  weissner: ['Weissner', 'Sensible sedans that would very much like to race.', `
W25 Compact;compact;hatch;.7;e8e6df;wedge twin ell roof;;five|low;L4.3 H1.42 rwd
W40 Sprint;sedan;sedan;.75;1660b8;dots twin ell lip;splitter;split|low:2a2c30;L4.65 H1.42
W60 Autobahn;sedan;sedan;.85;5d6469;wedge twin ell;sunroof;ten|low;L4.95 W1.9 H1.46 wb2.95
W60 Kombi;sedan;wagon;.7;17304f;wedge twin vert;rack;split|low;L4.95 W1.9
W80 Kanzler;lux;lux;.6;0d0e10;slim twin ell;chromeline,sunroof;turbine|low;L5.25
Konsul 190;sedan;box80;.5;8f9498;rect egg rect;chromeline;holes|mid;L4.5
Konsul Evo;sports;boxcoupe;.7;0d0e10;quad twin rect gt;splitter,skirt,lowstripe;mesh|low;L4.4 W1.82 fl.03
Sturmwagen V8;muscle;coupe;.85;b9bdc0;dots twin ell duck;hoodvents,splitter,gill;ten|low:15171a;L4.8 W1.95 H1.37
Landgraf;suv;suv;.7;24282c;wedge twin ell;rack,sunroof;split|low;L4.95 H1.74
Burgmeister;offroad;box4;.75;2f3a33;round1 hbars vert;spare,steps,lightbar;five|high;L4.6 H1.96 archTrim=paint
Nachtfalter;coupe;coupe;.8;3b2350;dots twin ell;splitter;turbine|low;L4.7 H1.36`],
  norrholm: ['Norrholm', 'Safest cars on the island. One of them does 400.', `
Lagom;compact;hatch;.4;c9d2c8;round1 smile vert;sunroof;aero|low;L4.2
Fjord 9;sedan;sedan;.55;31526b;wedge split vert;;five|low;L4.8 H1.47
Trygg Estate;sedan;boxwagon;.3;7a5a3a;rect hbars vert;rack,bump80;steel|mid;L4.85 H1.48
Trygg Turbo;sedan;boxwagon;.6;8a1015;rect mesh vert;bump80,lowstripe;cross|low;L4.85 H1.45
Midsommar;coupe;boxcoupe;.45;e2c04a;round1 egg round1;chromeline;holes|mid;L4.4 H1.34 chromeB
Vinter X;suv;suv;.6;dfe3e4;slim split vert;rack,cladding;six|mid;L4.85
Skerry Cross;suv;wagon;.5;5a6b52;wedge split vert;rack,cladding;ten|mid;L4.85 H1.52 ride.06
Nordlys;super;hyper;.97;e8edf0,0f5fa8;slim mouth bar wing;intake,splitter,diffuser,sidestripe;three|low;L4.62 H1.12 center2`],
  isamu: ['Isamu', 'Mountain-pass legends. Smells faintly of clutch.', `
Kitsune RS;sports;jdm;.5;f4f1e8;popup smile rect lip;;five|low;L4.4
Kitsune Touge;sports;boxcoupe;.35;f4f1e8,15171a;popup smile rect;lowstripe;holes|low:15171a;L4.2 W1.68 H1.32 two=low
Raijin GT-4;sports;jdm;.9;5d6b7d;rect mouth round2 wing;hoodvents,splitter,diffuser;six|low:2a2c30;L4.6 W1.86 H1.35 cF.42 nF3.6 awd
Raijin V;sports;jdm;1;17308a;dots mouth round2 wing;hoodvents,splitter,diffuser,skirt;ten|low:c9a04a;L4.65 W1.9 H1.34 cF.42 nF3.6 awd
Hayabane;sports;jdm;.7;d23a1e;tear mouth round1 hoop;gill;five|low;L4.52 H1.26
Onibi;sports;jdm;.55;7b1fa2;popup slot bar;diffuser;split|low;L4.3 W1.78 H1.23
Kaminari Rally;sports;rally;.75;1d4fb0,f2c516;round1 mesh rect wing;scoop,spots;gold|low:d8a93a;L4.4 H1.4 doors4 awd
Tengu Evo;sports;sedan;.8;c4161c;wedge mouth vert wing;hoodvents,splitter,scoop;six|low;L4.5 W1.83 H1.41 awd
Tengu GT500;race;jdm;.75;f07818,15171a;slim mouth round2 big;splitter,skirt,diffuser,hoodvents;ten|slick:15171a;L4.7 W2.0 H1.18 fl.03 liv=num1
Yokai V6;super;super;.25;c4161c;popup smile bar;intake;five|low;L4.4 W1.85 H1.17
Tsubame;sports;roadster;.4;1660b8;popup smile oval;;star|low;L3.95 W1.68
Shiosai S;sports;roadster;.5;e8e6df;wedge smile round1;hoops,splitter;ten|low;L4.1
Mikado R;coupe;coupe;.55;25282d;wedge wide round2 lip;;turbine|low;L4.7
Ronin 240;sports;jdm;.45;9a9ea3;rect slot rect duck;;mesh|low;L4.5 H1.29`],
  hoshiro: ['Hoshiro', 'Starts every morning. Asks nothing. Judges silently.', `
Mochi;compact;kei;.15;f0c8d0;round1 smile vert;;steel|mid;
Bento;van;keivan;.1;f1efe8;round1 none vert;;steel|mid;
Tanuki 4WD;offroad;shorty;.3;5f8f42;round1 slots rect;spare;steel|off;L3.4 W1.5 H1.68 wb2.05 fo.6 rF.33 rR.33
Sakana;compact;hatch;.45;e0301e;oval wide vert roof;;five|low;L4.15 H1.42
Sakana R;compact;hatch;.95;f4f1e8;wedge mouth ell gt;splitter,hoodvents,skirt,diffuser;ten|low:c4161c;L4.35 W1.86 H1.4 center4
Commuter EX;sedan;sedan;.25;b8a88c;wedge hbars rect;;cap|mid;L4.6
Commuter Hybrid;sedan;sedan;.35;c4ccd0;slim smile slim;;aero|mid;L4.6 H1.46
Umi;van;minivan;.3;7a8f9a;wedge wide vert;;five|mid;
Nagai;sedan;wagon;.35;40565f;oval hbars vert;rack;five|mid;L4.7
Daruma;compact;supermini;.4;c4161c;round1 smile round1;;three|low;
Omusubi;compact;kei;.3;2e2f33,f1efe8;round1 smile vert;rack;steel|mid;two=top
Kabuto;suv;suv;.35;8d9298;wedge mesh rect;rack,cladding;five|mid;L4.6 H1.7
Hako 70;classic;boxcoupe;.5;8d9298;round2 full round2;;holes|mid:15171a;L4.35 W1.66 H1.36 chromeB fl.03 hatpaint`],
  brawley: ['Brawley', 'Displacement is a personality.', `
Haymaker;muscle;muscle;.55;17181b,f1efe8;round2 full tri;stripes,scoop;dish|mid;
Haymaker 455;muscle;muscle;.8;f07818,15171a;round2 full tri duck;shaker,stripes;dish|mid;
Uppercut;muscle;muscle;.45;1d4fb0,f1efe8;round1 split tri;stripes;five|mid;L4.7 g.C0=.83 g.C1=.66
Knuckleduster;muscle;muscle;.7;6a1b7a,15171a;round2 full bar;blackhood,blower;dish|mid;L4.95
Big Dipper;muscle;land;.5;0f7f6e;round2 egg tri;chromeline;cap|white;L5.3 H1.38 g.C0=.86
Hellbent;muscle;muscle;.9;c4161c,15171a;round2 split bar duck;blower,sidestripe,exhaustUp;star|mid:2a2c30;L4.9 hipR.07
Tombstone;muscle;muscle;.6;4a4d50;round1 toothy round2;scoop;steel|mid:15171a;L4.75 H1.3
Prizefighter GT;muscle;modern;.7;f2c516,15171a;dots wide tri lip;hoodvents,splitter,stripes;ten|low:15171a;
Prizefighter R;muscle;modern;1;1c6e3a,15171a;dots mouth tri gt;hoodvents,splitter,skirt,diffuser,stripes;ten|low:15171a;W2.0 hipR.07
Brimstone;muscle;modern;.8;ee5a12,15171a;round2 full bar lip;scoop,blackhood,splitter;star|low:2a2c30;L5.0 H1.42 cF.38 nF4.2
Brimstone Demoness;muscle;modern;.95;15171a,c4161c;round2 full bar lip;scoop,nostrils,splitter,skirt,sidestripe;five|low:15171a;L5.0 W2.04 H1.41 cF.38 nF4.2 fl.04
Sledge;muscle;utegt;.6;c4161c,f1efe8;dots wide tri;stripes;five|low;cover
Catapult;muscle;ute;.4;c9a04a,17181b;round2 split tri;stripes,scoop;dish|mid;
Widowmaker;muscle;muscle;1;0b0c0e;round1 mouth round2 big;blower,skirt,pipes,exhaustUp;star|slick:c4161c;L4.9 W2.04 fl.05
Roughneck;sedan;land;.3;5a6b52;quad full rect;;steel|mid;L5.4 H1.45 doors4 g.B=.57 g.C0=.8`],
  comstock: ['Comstock', 'Chrome by the ton since 1928.', `
Rocketeer;classic;fifties;.6;0f8f86,f1efe8;round2 toothy fin;fins,spear;cap|white;two=top
Bandleader;classic;fifties;.5;d9637a,f1efe8;round2 egg fin;fins,chromeline;cap|white;two=side
Rocketeer Drop-top;classic;fifties;.7;c4161c,f1efe8;round2 toothy fin;fins,spear;wire|white;open.44-.76 seat=white
Holloway;classic;fifties;.35;2f3f55;round1 toothy round1;spear;cap|white;L5.1 H1.6
Lead Sled;classic;fifties;.55;4a1230;round1 egg round1;skirts,spear;cap|white;L5.2 H1.36
Luau Wagon;classic;fifties;.45;1f6f5a;round1 toothy round1;wood,surf;cap|white;L5.1 H1.6 g.C1=.88 g.C0=.96 g.X=2pil
Hi-Fi;classic;fifties;.4;e9a23b,f1efe8;round2 full tri;chromeline;cap|white;two=top g.C0=.82 H1.48
Coaster;pickup;oldpickup;.3;5aa7a0;round1 toothy round1;;cap|white;
Coaster Custom;pickup;oldpickup;.6;c4161c;round1 egg round1;blower;dish|white;H1.55
Gas Baron;classic;land;.55;14402f,f1efe8;stack egg tri;chromeline;wire|white;two=top
Soda Jerk;vintage;hotrod;.5;c4161c;hot;blower,flames;dish|mid;
Ripsaw 32;vintage;hotrod;.75;15171a;hot;blower,flames;five|mid;
Moonshiner;vintage;tourer;.35;2f3f2f;hot;;wire|mid:c9a04a;
Boxcar 28;vintage;tourer;.2;15171a;hot;;wire|mid;`],
  marquessa: ['Marquessa', 'For people who arrive.', `
Santa Lucia;classic;land;.65;6a1b7a;round2 egg tri;chromeline,skirts;wire|white:d8a93a;H1.34
Santa Lucia Drop;classic;convertible;.75;0f5f9f;round2 egg tri;chromeline,skirts;wire|white:d8a93a;seat=white
Velour 78;lux;land;.3;5a1f28;stack upright vert;chromeline,continental;wire|white;L5.8 H1.42 roof=cloth
Duchess;lux;lux;.4;e8e2d0;slim egg vert;chromeline;turbine|low;
Vesper;lux;sedan;.7;25232b;slim egg slim;chromeline,sunroof;turbine|low;L5.0 W1.92
Boulevardier;coupe;coupe;.6;7a1a22;slim egg vert;chromeline;turbine|low;L5.0 W1.93 H1.4
Chandelier;lux;limo;.7;f1efe8;slim upright vert;chromeline;turbine|low;
Chandelier Noir;lux;limo;.85;0b0c0e;slim upright bar;chromeline,sunroof;ten|low:15171a;
Contessa XL;suv;bigsuv;.8;0d0e10;stack egg vert;rack,steps,chromeline;ten|mid;
Contessa Caldera;suv;bigsuv;1;100e0d,c99a3c;stack egg vert;rack,steps,chromeline;ten|mid:c99a3c;special two=top
Montrose 66;classic;land;.45;b8a26a,f1efe8;stack full tri;chromeline;cap|white;L5.7 doors4 g.B=.56 two=top
Maharani V16;lux;lux;.95;123a36,c9a04a;slim upright bar;chromeline,hoodvents;turbine|low:c9a04a;L5.6 two=top`],
  buckthorn: ['Buckthorn', 'Hauls hay, boats and grudges.', `
Hickory;pickup;pickup;.35;8a2a1e;quad truck vert;;six|high;
Hickory HD;pickup;pickup;.55;20344f;stack truck vert;steps,bullbar;truck|high;L5.8 H1.98
Fencepost;pickup;single;.2;c9b78c;rect hbars vert;;steel|high;
Sawtooth;pickup;pickup;.8;ee5a12,15171a;dots mesh vert;steps,lightbar,hoodvents,scoop;bead|off:15171a;W2.12 fl.06 archTrim=1 r.45
Homesteader;suv;bigsuv;.4;5a4a35;stack truck vert;rack,wood;five|mid;
Big Sky;suv;bigsuv;.55;24465f;wedge truck vert;rack,steps;ten|mid;
Haybaler;pickup;oldpickup;.15;7f9a86;round1 hbars round1;;steel|high;
Timberline;suv;suv;.45;2f4a34;rect mesh vert;crate,cladding;six|high;H1.82
Drifter;pickup;single;.45;15171a,c4161c;rect mesh vert;sidestripe,rollbar;dish|mid;H1.72 ride-.1
Sasquatch;offroad;pickup;.85;2f7d32,f2c516;quad truck vert;lightbar,exhaustUp;bead|off:f2c516;monster
Barn Find;pickup;oldpickup;.05;7a4a30;round1 none none;;steel|high:5a4030;rust`],
  tusk: ['Tusk', 'Goes up things. Occasionally comes down.', `
Boar;offroad;box4;.45;b8a26a;round1 slots vert;spare,bullbar;bead|off;
Boar Shorty;offroad;shorty;.4;d9541e;round1 slots vert;spare;bead|off;
Boar Safari;offroad;box4;.6;d8c9a0,6b4a2a;round1 slots vert;spare,bullbar,snorkel,crate,lightbar;steel|off;two=top
Ibex;offroad;shorty;.65;2f6f8f;round1 slots vert;spare,rollbar,lightbar;bead|off:15171a;open.36-.84 noroof
Peccary;suv;suv;.3;7f8a5a;round1 mesh rect;rack,cladding;six|high;L4.4 H1.7
Mammut;offroad;box4;.75;4d5338;square slots vert;steps,lightbar,snorkel;truck|off;L4.75 W2.2 H1.98
Walrus;suv;bigsuv;.6;f1efe8;rect mesh vert;crate,snorkel,bullbar;steel|off;H2.0
Gnu Dakar;offroad;coupeSuv;.8;f4f1e8,c4161c;dots mesh vert;crate,lightbar,snorkel,sidestripe;bead|off;H1.86 ride.1 liv=num4
Badlander;offroad;rally;.7;f2c516,15171a;round2 mesh rect;spots,rack,cladding,lightbar;bead|off;H1.55 ride.13
Dune Rat;offroad;buggy;.45;f07818;bug;;bead|off;
Sand Flea;offroad;buggy;.65;2aa7b4;bug;lightbar;bead|off:f07818;
Quad Damage;offroad;quad;.35;c4161c;quadbike;;bead|off;`],
  pellicano: ['Pellicano', 'Tiny, furious, double-parked.', `
Pulce 500;compact;mini;.15;f0dfa8;round1 none oval;sunroof;cap|mid;L3.0 W1.36
Topolo;compact;mini;.3;7fb8a8;round1 toothy round1;;cap|white;L3.2 H1.38
Zanzara;compact;supermini;.75;c4161c;round1 mesh vert roof;lowstripe,splitter;holes|low;L3.75 W1.74
Peperone Turbo;compact;rally;.85;c4161c,f1efe8;quad mesh rect rally;hoodvents,spots;cross|low;L3.9
Grillo Rally;sports;rally;.95;f4f1e8,1b5fa8;quad mesh round2 rally;spots,scoop,sidestripe;gold|low;L4.0 W1.94 awd liv=num0
Biscotto;van;keivan;.15;e2c04a;round1 none vert;;cap|mid;liv=slice
Espresso GTi;compact;hatch;.65;17181b;rect mesh rect;lowstripe,bump80;holes|low;L3.95 H1.4 cF.3 nF4
Limoncello;classic;roadster50;.3;f2d83a;round1 oval round1;;wire|mid;L3.75 W1.56 wb2.2 fo.72
Formica;compact;supermini;.35;4f9fd0;oval smile round1;;five|low;
Cicala;compact;mini;.45;f07818,f1efe8;round1 egg round1;stripes,rack;five|mid;L3.2`],
  delacourt: ['Delacourt', 'Engineered by poets. Serviced by nobody.', `
Escargot;compact;mini;.1;8fb0b8;bugeye hbars vert;;steel|mid;L3.75 H1.56 wb2.4 fo.62 W1.46 g.A0=.3
Hirondelle;classic;curvy;.55;1f1f22,b9bdc0;oval none round1;skirts;cap|mid;L4.85 W1.8 H1.46 wb3.1 doors4 g.B=.6 g.C1=.7 g.C0=.93 two=top
Fauve GTi;compact;supermini;.7;c4161c;rect hbars rect;lowstripe,bump80;holes|low;L3.72 cF.3 nF4
Papillon;coupe;coupe;.4;2aa7b4;slim smile slim;sunroof;turbine|low;L4.6 H1.36
Boulanger;van;van;.2;c9b78c;round1 hbars vert;;steel|high;L4.6 H2.1 liv=slice
Sardine;compact;supermini;.25;b9bdc0;oval smile vert;;steel|mid;
Meduse;suv;coupeSuv;.45;5b4a8a;bar none bar;cladding,sunroof;aero|low;L4.5
Croque Turbo;compact;rally;.8;f2c516,15171a;rect mesh rect duck;scoops,hoodvents;three|low;L3.75 hipR.12
Chanteuse;classic;roadster50;.6;1b2f5f;round1 egg round1;hoops;wire|white;L4.5 seat=red`],
  krasnik: ['Krasnik', 'Repairable with a hammer. Any hammer.', `
Babushka;sedan;box80;.05;b8a26a;round1 hbars rect;chromeline;steel|mid;L4.1 W1.62 H1.46 chromeB
Babushka Sport;sedan;box80;.4;e2541e,15171a;round2 mesh rect duck;lowstripe,spots;steel|low:15171a;L4.1 W1.66 H1.4
Pelmeni 1200;compact;mini;.08;9aa27a;round1 none round1;;steel|mid;L3.4 H1.4
Buran 4x4;offroad;shorty;.35;8d9298;round1 hbars vert;bullbar,rack;steel|off;L3.75 H1.72
Komissar;lux;land;.5;0d0e10;stack egg vert;chromeline;cap|mid;L5.9 H1.52 doors4 g.B=.56
Samovar;van;bus60;.15;6f8f8a,f1efe8;round1 hbars round1;crate;steel|high;two=top H2.05
Zimnik;suv;boxwagon;.2;40566b;rect hbars vert;crate,bullbar;steel|high;ride.1`],
  voltine: ['Voltine', 'Silent. Smug. Shockingly quick.', `
Ohm;compact;supermini;.35;e8edf0;bar none bar;;aero|low;
Amp City;compact;kei;.2;5ac8b0;dots none vert;;aero|mid;L3.0 H1.58
Joule;sedan;sedan;.8;f1f3f4;slim smile bar;sunroof;aero|low;L4.95 W1.94 H1.43
Joule Plaid Shirt;sedan;sedan;1;c4161c;slim smile bar lip;diffuser,splitter;turbine|low:15171a;L4.95 W1.96 H1.41
Conductor;suv;coupeSuv;.75;20262b;bar none bar;sunroof;aero|low;L4.85
Static;coupe;coupe;.75;7f8f9f;bar none bar;diffuser;aero|low;L4.65 H1.34
Blackout R;super;hyper;.88;0d0e10;bar fang bar;splitter,diffuser,intake;aero|low:2a2c30;L4.65
Kilowatt;pickup;pickup;.9;b4b9bd;bar none bar;lightbar;aero|high;L5.7 crownP8 crease.5 cover cF.2 nF6 bare
Arc One;super;roadster;.5;d23a1e;slim mouth slim;hoops,diffuser,intake;star|low;L4.1 W1.88 H1.14`],
  halcyon: ['Halcyon', 'The island brand. Rust-proof, mostly.', `
Coral Cruiser;classic;convertible;.4;ef7a6a,f1efe8;round2 full tri;chromeline;cap|white;seat=white L5.1
Palmetto;sedan;sedan;.2;f2b51c;rect hbars rect;;steel|mid;L4.9 H1.5 cF.36 nF4
Palmetto Taxi;sedan;sedan;.22;f2b51c;rect hbars rect;taxi;steel|mid;L4.9 H1.5 cF.36 nF4 special
Sunburn;sports;roadster;.5;f07818;oval smile round1;hoops;five|low;
Flip-Flop;compact;mini;.05;2aa7b4;bugeye smile round1;;cap|mid;L2.6 wb1.7 fo.45 W1.36
Tidepool;offroad;buggy;.3;2ac0b0;bug;surf;steel|off;
Boardwalk;suv;shorty;.35;f1d9a0;round1 slots vert;surf;steel|high;H1.82
Lanai;van;minivan;.4;f1efe8;wedge hbars vert;surf;five|mid;
Mulligan;compact;cart;.02;f1efe8;cart;;steel|mid;
Tiki Trike;compact;tuk;.05;0f8f86,f2c516;tuk;;steel|mid;
Regatta;coupe;coupe;.35;17308a;oval smile round1;sunroof;five|low;`],
  dromedary: ['Dromedary', 'Two humps, sleeps six.', `
Courier;van;van;.35;f1efe8;rect hbars vert;;steel|high;
Bactrian;van;van;.45;4a5a66;wedge wide vert;;five|high;L5.6 H2.4 glassy
Pelican Parcel;van;van;.3;f4f1e8;rect hbars vert;;steel|high;liv=parcel special
Mako Plumbing;van;van;.3;1b4c86;rect hbars vert;crate;steel|high;H2.1 special livw=mako
Daydreamer;van;bus60;.35;f07818,f1efe8;round1 none round1;surf;cap|white;two=top
Daydreamer Sunroof;van;bus60;.45;5ac0c8,f1efe8;round1 none round1;crate;cap|white;two=top L4.4
Oasis Camper;van;van;.4;e6d8b8,8a5a34;round1 hbars vert;crate;steel|high;L5.8 H2.6 two=low glassy
Shuttle 12;van;van;.25;b9bdc0;rect hbars vert;;steel|high;L5.7 H2.3 glassy
Hump;suv;minivan;.5;3b4a3a;stack mesh vert;crate,cladding,bullbar;bead|off;H1.95 ride.12`],
  garrison: ['Garrison', 'Government issue. Lowest bidder.', `
Pursuit Sedan;emergency;sedan;.45;14161a,f1efe8;rect mesh rect;siren,bullbar;steel|mid:2a2c30;L5.1 W1.92 H1.48 two=side cF.4 nF4 liv=police
Pursuit Interceptor;emergency;modern;.9;14161a,f1efe8;dots mesh bar lip;siren,splitter;ten|low:2a2c30;two=side liv=police
Pursuit SUV;emergency;suv;.55;14161a,f1efe8;wedge mesh vert;siren,bullbar;steel|mid:2a2c30;two=side liv=police
Ranger Truck;emergency;pickup;.5;5a4a30,d8c9a0;quad truck vert;siren,bullbar,lightbar;steel|high:2a2c30;two=side liv=sheriff
Riot Van;emergency;van;.4;1a2230;rect mesh vert;siren,bullbar;steel|high:2a2c30;L5.6 H2.45 liv=police
Unmarked;emergency;sedan;.75;2a2c30;rect mesh rect;;steel|mid:2a2c30;L5.1 W1.92 H1.47 cF.4 nF4
Ambulance;emergency;van;.4;f4f1e8;rect hbars vert;siren;steel|high;L5.8 H2.6 liv=ambulance
Halberd Scout;military;shorty;.5;4d5338;round1 slots vert;spare,bullbar;steel|off:4d5338;open.36-.84 noroof matte
Halberd Hauler;military;box4;.6;4d5338;square slots vert;steps,lightbar,snorkel;truck|off:3a3f2a;L4.9 W2.25 H2.0 matte
Aegis;armored;van;.7;2a3038;square mesh vert;bullbar,steps;truck|high:2a2c30;L5.9 H2.5 glassless`],
};
