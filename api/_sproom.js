/* Spotify Wrapped rooms, a guessing game: the rules, on plain room objects (api/lobby.js loads and saves them as game "sp";
   a leading "_" keeps Vercel from serving this file).
   A room: {code, n: room name, host: player id, st: "lobby" | "play" | "end", players: [{id, name, av, seen}],
            cards: [{id, o: owner id, by: owner name, url, title, img, at}],
            order: [card id] (shuffled when the game starts), k: card index, guesses: {playerId: guessed player id},
            rev: time the answer was shown (0 = not yet), scores: {playerId: points}, v: version, created}
   In the lobby everyone adds Wrapped share links (api/lobby.js checks them against spotify.com first); nobody sees whose
   a card is. Then the cards come one at a time: everyone but its owner guesses whose Wrapped it is, the answer shows,
   a right guess is a point. view() hides the owners until the answer is shown. */
import { newCode, cleanMe } from "./_obroom.js";
export { newCode, cleanMe };

export const MAXP = 16, PER = 12, MAXC = 120, STALE = 2 * 3600e3, GONE = 20000, NEXT = 15000;
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const here = (r, now) => r.players.filter(p => now - p.seen < GONE);
const cur = r => r.cards.find(c => c.id === r.order[r.k]);

export function create(me, name, now) {
  name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 30);
  return { code: newCode(), n: name, host: me.id, st: "lobby", players: [{ ...me, seen: now }], cards: [], order: [], k: 0, guesses: {}, rev: 0, scores: {}, v: 0, created: now };
}

function reveal(r, now) {
  const c = cur(r);
  r.rev = now;
  if (c) for (const [pid, g] of Object.entries(r.guesses)) if (g === c.o) r.scores[pid] = (r.scores[pid] || 0) + 1;
}
function advance(r) {
  r.k++; r.guesses = {}; r.rev = 0;
  if (r.k >= r.order.length) r.st = "end";
}
const toLobby = r => { r.st = "lobby"; r.order = []; r.k = 0; r.guesses = {}; r.rev = 0; r.scores = {} };

/* one request from a player; returns an error text or "" (o.card = {url, title, img}, already checked, for "add") */
export function op(r, me, o, now) {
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
  if (o.op === "add") {
    if (r.st !== "lobby") return "Oyun başladı, şimdi kart eklenemez";
    const c = o.card;
    if (!c || !c.url) return "Geçersiz kart";
    if (r.cards.length >= MAXC) return "Oda dolu: daha fazla kart eklenemez";
    if (r.cards.filter(x => x.o === me.id).length >= PER) return `En fazla ${PER} kart ekleyebilirsin, birini sil`;
    if (r.cards.some(x => x.url === c.url)) return "Bu kart zaten eklenmiş";
    r.cards.push({ id: Math.random().toString(36).slice(2, 10), o: me.id, by: me.name, url: c.url, title: c.title, img: c.img, at: now });
    return "";
  }
  if (o.op === "del") {
    if (r.st !== "lobby") return "Oyun başladı, şimdi kart silinemez";
    const c = r.cards.find(x => x.id === String(o.id));
    if (c && c.o === me.id) r.cards = r.cards.filter(x => x !== c);
    return "";
  }
  if (o.op === "guess") {
    if (r.st !== "play" || r.rev) return "";
    const c = cur(r);
    if (!c) return "";
    if (c.o === me.id) return "Bu senin kartın, tahmin yapamazsın";
    if (!r.players.some(x => x.id === String(o.pid))) return "Böyle biri odada yok";
    r.guesses[me.id] = String(o.pid);
    return "";
  }
  if (r.host !== me.id) return "Bunu sadece oda sahibi yapabilir";
  if (o.op === "start") {
    if (r.st === "play") return "";
    if (new Set(r.cards.map(c => c.o)).size < 2) return "Başlamak için en az 2 kişi kart eklemiş olmalı";
    r.order = shuf(r.cards.map(c => c.id)); r.k = 0; r.guesses = {}; r.rev = 0; r.scores = {}; r.st = "play";
    return "";
  }
  if (o.op === "skip") { if (r.st === "play" && !r.rev) reveal(r, now); return "" }   // the host shows the answer without the missing guesses
  if (o.op === "next") { if (r.st === "play" && r.rev) advance(r); return "" }
  if (o.op === "lobby") { toLobby(r); return "" }
  return "Bilinmeyen işlem";
}

/* time passing: the answer shows once everyone here (but the owner) guessed, then the next card comes by itself.
   Returns true when the room changed. */
export function tick(r, now) {
  let ch = false;
  if (!r.players.some(x => x.id === r.host && now - x.seen < GONE)) { const h = here(r, now)[0]; if (h && h.id !== r.host) { r.host = h.id; ch = true } }
  if (r.st !== "play") return ch;
  const c = cur(r);
  if (!c) { r.st = "end"; return true }
  if (!r.rev) {
    const live = here(r, now).filter(x => x.id !== c.o);
    if (live.length && live.every(x => r.guesses[x.id] !== undefined)) { reveal(r, now); ch = true }
  } else if (now - r.rev >= NEXT) { advance(r); ch = true }
  return ch;
}

const card = (c, full) => ({ id: c.id, img: c.img, title: c.title, ...(full ? { url: c.url, o: c.o, by: c.by } : {}) });

/* what the page sees (me = the player asking): owners show only for the card whose answer is shown and, once the game is over, for all */
export function view(r, now, me = "") {
  const c = r.st === "play" ? cur(r) : null, rev = !!r.rev;
  const counts = {}; for (const x of r.cards) counts[x.o] = (counts[x.o] || 0) + 1;
  return {
    code: r.code, n: r.n, host: r.host, now, v: r.v, st: r.st, k: r.k, total: r.order.length, rev: r.rev, ncards: r.cards.length,
    players: r.players.map(p => ({ id: p.id, name: p.name, av: p.av, here: now - p.seen < GONE, cards: counts[p.id] || 0, score: r.scores[p.id] || 0 })),
    mine: r.cards.filter(x => x.o === me).map(x => card(x, true)),
    cur: c ? { ...card(c, rev), mine: c.o === me } : null,
    guesses: rev ? r.guesses : Object.fromEntries(Object.entries(r.guesses).map(([k, g]) => [k, k === me ? g : -1])),
    all: r.st === "end" ? r.cards.map(x => card(x, true)) : [],
  };
}
