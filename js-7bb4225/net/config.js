// Where players meet and how their connections get through firewalls.
export const TURN_USERNAME = 'c1e38c047beb8756a2a516c0';
/** Metered's servers. Without a password only the free STUN lookup is used. */
export const iceServers = (auth) => [{ urls: 'stun:stun.relay.metered.ca:80' }, ...(auth?.credential ? ['turn:global.relay.metered.ca:80', 'turn:global.relay.metered.ca:80?transport=tcp', 'turn:global.relay.metered.ca:443', 'turns:global.relay.metered.ca:443?transport=tcp'].map((urls) => ({ urls, username: auth.username || TURN_USERNAME, credential: auth.credential })) : [])];
/** Set this to e.g. 'wss://my-server.example/ws' to use a game server on another address. */
export const SERVER = '';
/** Where players find each other when the game is on plain web hosting without its own server (supabase/functions/heat-meet). */
export const MEET = 'https://bgoxonxxutkporbqbtbh.supabase.co/functions/v1/heat-meet';
/** The function that hands out the owner's radio stations (supabase/functions/heat-radio). '' leaves only the built-in ones. */
export const RADIO = 'https://bgoxonxxutkporbqbtbh.supabase.co/functions/v1/heat-radio';
/** Checks the password for grown-up voice lines (supabase/functions/heat-adult). '' leaves them off for everybody. */
export const ADULT = 'https://bgoxonxxutkporbqbtbh.supabase.co/functions/v1/heat-adult';
/** Looks for songs on YouTube: the same functions Orion uses, which keep the keys. */
export const MUSIC = 'https://bgoxonxxutkporbqbtbh.supabase.co/functions/v1/';
export const MAX_PLAYERS = 16;
/** Put data-online="off" on the <html> tag for a copy of the game without multiplayer. */
export const ONLINE = globalThis.document?.documentElement.dataset.online !== 'off';
