# Heat Island

An original open-world online crime sandbox that runs in the browser. One volcanic island, 12 by 12 km, with a big city, beaches, farmland, desert, forest and snow. There are 319 vehicles, 299 weapons, 33 jobs, police that hunt you, shops, homes, a garage, nine radio stations, and room for up to 16 players in one session.

It is its own game: the island, the characters, the vehicles, the weapons, the sounds and the music were all made for it.

![Driving along the beach at sunset, a night chase in the rain, a helicopter over the volcano and a shootout on the boardwalk](docs/screens.jpg)

## Play it

**[Play it on GitHub Pages](https://chezburgar.github.io/gta/)**, with other people too. Nothing to install.

To run it on your own computer, you need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
```

```bash
npm start
```

Then open <http://localhost:3000>.

| On the title screen | What it does |
| --- | --- |
| Play online | Puts you on a public island with whoever is there. |
| Private room | Gives you a code and a link to send to friends. |
| Play solo | The same island and the same save, without other people. |
| Sandbox | Everything is unlocked and free. Your normal save is left alone. |

It runs on a computer with keyboard and mouse, with a gamepad, and on phones and tablets with buttons on the screen.

## Switch on the relay

Most players connect to each other directly. Some networks (mobile data, offices, schools) block that, and then the traffic has to go through your Metered TURN server. Its addresses and user name are already filled in. **The password is not, because this repository is public.**

1. Copy `.env.example` to a new file called `.env`.
2. Write the password after `TURN_CREDENTIAL=`.
3. Restart the server.

`.env` is ignored by git, so the password stays on your machine. On a hosting service, set `TURN_CREDENTIAL` as an environment variable instead.

The server gives the password to everyone who joins, because their browser needs it to use the relay. That is how TURN works everywhere. If somebody misuses it, make a new one in your Metered dashboard.

## Put it online

Any host that runs Node and allows WebSockets will do. The start command is `npm start`, and the port comes from `PORT`. Use an `https` address.

It also works on plain web hosting: publish the `public` folder. There is no server of your own then, so players find each other through the free public PeerJS service, and each player who needs the relay has to type its password under Settings.

The GitHub Pages copy works like that. It is the `public` folder on the `gh-pages` branch. To update it, commit your changes and run:

```bash
npm run pages
```

| Setting | Meaning |
| --- | --- |
| `TURN_CREDENTIAL` | Password of the TURN server. |
| `TURN_USERNAME` | Only if you switch to another Metered user. |
| `ICE_SERVERS` | A complete list of your own servers as JSON, instead of the built-in one. |
| `ICE_POLICY` | `relay` sends everything through the relay. Handy for testing it. |
| `MAX_PLAYERS` | Players per island, 16 at most. |
| `PORT` | 3000 if not set. |

## Controls

| | |
| --- | --- |
| Move, look | `W` `A` `S` `D`, mouse |
| Sprint, jump or climb, crouch, roll | `Shift`, `Space`, `C`, `X` |
| Fire, aim, reload | left button, right button, `R` |
| Weapon wheel, last weapon | hold `Tab`, `Q` |
| Get in or out, get in as passenger | `F`, `G` |
| Use, talk, buy | `E` |
| Handbrake, nitro, horn, radio | `Space`, `Shift`, `H`, `N` |
| Helicopter or plane up and down | `Space`, `C` |
| Parachute | `Space` while falling |
| Phone, map, jobs, chat | `B`, `M`, `J`, `T` |

The full list is under Controls on the title screen.

## Good to know

- Your progress is saved in your browser, on that device.
- Players are connected to each other directly and every computer runs its own surroundings. That keeps hosting cheap, but it also means a determined cheater can cheat. For fair fights, use a private room.
- Automated tests have run with up to five players at once. Sixteen is the limit in the code, not something that has been tried.
- The relay was tested with a local TURN server, not with Metered, because that needs your password. The route for plain web hosting was tested with a local copy of the PeerJS server, not the public one.
- The game lowers its own resolution when it runs slowly. Graphics quality is under Settings.

## Changing the game

There is no build step: edit a file, reload the page.

| To change | Look in |
| --- | --- |
| Vehicles, their speed and price | `public/js/data/vehicles.js` |
| Weapons | `public/js/data/guns.js` |
| Jobs | `public/js/data/jobs.js` |
| Towns, roads, coast and mountains | `public/js/world/layout.js` |
| Shops and their screens | `public/js/ui/shops.js` |
| Radio stations | `public/js/audio/radio.js` |
| Network | `public/js/net/`, `server/server.js` |
| A copy without multiplayer | add `data-online="off"` to the `<html>` tag in `public/index.html` |

If you change the shape of the island, paint the two map images again. This needs Playwright with Chromium:

```bash
node tools/bake-map.mjs
```

Three.js draws the graphics (MIT licence, in `public/vendor`). The fonts are Shrikhand and Barlow Condensed (Open Font License, in `public/fonts`).
