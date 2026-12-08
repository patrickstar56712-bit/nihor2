/* Spotify Wrapped rooms, a guessing game: the rules, on plain room objects (api/lobby.js loads and saves them as game "sp";
   a leading "_" keeps Vercel from serving this file).
   A room: {code, n: room name, host: player id, st: "lobby" | "play" | "end", players: [{id, name, av, seen}],
            cards: [{id: picture id, o: owner id, by: owner name}]  (one picture per player; the picture itself is in lobby_sp_img),
            order: [card id] (shuffled when the game starts), k: card index, guesses: {playerId: guessed player id},
            hist: {card id: {playerId: guessed player id}} (guesses of the cards already done), scores, v: version, created}
   In the lobby everyone adds one Wrapped picture; nobody sees whose it is. Then the pictures come one at a time: everyone
   but its owner guesses whose it is, and the next one comes once everyone has guessed (nothing is shown in between).
   When all are done the owners show, with who guessed right (a right guess is a point). view() keeps the owners and the
   other players' guesses back until then. */
import { newCode, cleanMe } from "./_obroom.js";
export { newCode, cleanMe };

export const MAXP = 16, STALE = 2 * 3600e3, GONE = 20000;
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const here = (r, now) => r.players.filter(p => now - p.seen < GONE);
const cur = r => r.cards.find(c => c.id === r.order[r.k]);

export function create(me, name, now) {
  name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 30);
  return { code: newCode(), n: name, host: me.id, st: "lobby", players: [{ ...me, seen: now }], cards: [], order: [], k: 0, guesses: {}, hist: {}, scores: {}, v: 0, created: now };
}

/* the card is done: its guesses are kept; the next card comes, or the game ends and the points are counted */
function advance(r) {
  const c = cur(r);
  if (c) r.hist[c.id] = r.guesses;
  r.k++; r.guesses = {};
  if (r.k >= r.order.length) {
    r.st = "end"; r.scores = {};
    for (const x of r.cards) for (const [pid, g] of Object.entries(r.hist[x.id] || {})) if (g === x.o) r.scores[pid] = (r.scores[pid] || 0) + 1;
  }
}
const toLobby = r => { r.st = "lobby"; r.order = []; r.k = 0; r.guesses = {}; r.hist = {}; r.scores = {} };

/* one request from a player; returns an error text or "".
   o.imgId = the id of the picture api/lobby.js has just stored, for "add"; o.freed gets the ids of pictures that are no longer used */
export function op(r, me, o, now) {
  o.freed = [];
  const p = r.players.find(x => x.id === me.id);
  if (o.op === "join") {
    if (p) { p.name = me.name; p.av = me.av; p.seen = now; return "" }
    r.players = r.players.filter(x => now - x.seen < STALE);   // players who went away long ago make room
    if (r.players.length >= MAXP) return "Oda dolu";
    if (r.players.some(x => x.name.toLowerCase() === me.name.toLowerCase())) return "Bu ad odada var, başka bir ad seç";
    r.players.push({ ...me, seen: now });
    if (!r.players.some(x => x.id === r.host)) r.host = me.id;
    return "";
  }
  if (!p) return "Bu odada değilsin";
  p.seen = now;
  if (o.op === "add") {   // one picture each: a new one replaces the old
    if (r.st !== "lobby") return "Oyun başladı, şimdi görsel eklenemez";
    if (!o.imgId) return "Geçersiz görsel";
    for (const c of r.cards) if (c.o === me.id) o.freed.push(c.id);
    r.cards = r.cards.filter(c => c.o !== me.id);
    r.cards.push({ id: o.imgId, o: me.id, by: me.name });
    return "";
  }
  if (o.op === "del") {
    if (r.st !== "lobby") return "Oyun başladı, şimdi görsel silinemez";
    for (const c of r.cards) if (c.o === me.id) o.freed.push(c.id);
    r.cards = r.cards.filter(c => c.o !== me.id);
    return "";
  }
  if (o.op === "guess") {
    if (r.st !== "play") return "";
    const c = cur(r);
    if (!c) return "";
    if (c.o === me.id) return "Bu senin görselin, tahmin yapamazsın";
    if (String(o.pid) === me.id) return "Kendini seçemezsin";
    if (!r.players.some(x => x.id === String(o.pid))) return "Böyle biri odada yok";
    r.guesses[me.id] = String(o.pid);
    return "";
  }
  if (r.host !== me.id) return "Bunu sadece oda sahibi yapabilir";
  if (o.op === "start") {
    if (r.st === "play") return "";
    if (r.cards.length < 2) return "Başlamak için en az 2 kişi görsel eklemiş olmalı";
    r.order = shuf(r.cards.map(c => c.id)); r.k = 0; r.guesses = {}; r.hist = {}; r.scores = {}; r.st = "play";
    return "";
  }
  if (o.op === "skip") { if (r.st === "play") advance(r); return "" }   // the host goes on without the missing guesses
  if (o.op === "lobby") { toLobby(r); return "" }
  return "Bilinmeyen işlem";
}

/* time passing: the next picture comes once everyone here (but the owner) has guessed.
   Returns true when the room changed. */
export function tick(r, now) {
  let ch = false;
  if (!r.players.some(x => x.id === r.host && now - x.seen < GONE)) { const h = here(r, now)[0]; if (h && h.id !== r.host) { r.host = h.id; ch = true } }
  if (r.st !== "play") return ch;
  const c = cur(r);
  if (!c) { advance(r); return true }
  const live = here(r, now).filter(x => x.id !== c.o);
  if (live.length && live.every(x => r.guesses[x.id] !== undefined)) { advance(r); ch = true }
  return ch;
}

/* what the page sees (me = the player asking): who a picture belongs to and what the others guessed show only when the game is over */
export function view(r, now, me = "") {
  const c = r.st === "play" ? cur(r) : null, end = r.st === "end";
  const has = new Set(r.cards.map(x => x.o));
  return {
    code: r.code, n: r.n, host: r.host, now, v: r.v, st: r.st, k: r.k, total: r.order.length, ncards: r.cards.length,
    players: r.players.map(p => ({ id: p.id, name: p.name, av: p.av, here: now - p.seen < GONE, img: has.has(p.id), score: end ? (r.scores[p.id] || 0) : 0 })),
    mine: (r.cards.find(x => x.o === me) || {}).id || "",
    cur: c ? { id: c.id, mine: c.o === me } : null,
    gcount: Object.keys(r.guesses).length, my: r.guesses[me] || "",
    all: end ? r.cards.map(x => ({ id: x.id, o: x.o, by: x.by, guesses: r.hist[x.id] || {} })) : [],
  };
}
