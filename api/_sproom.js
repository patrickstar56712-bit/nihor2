/* Spotify Wrapped rooms: the rules, on plain room objects (api/lobby.js loads and saves them as game "sp"; a leading "_" keeps Vercel from serving this file).
   A room: {code, n: room name, host: player id, players: [{id, name, av, seen}],
            cards: [{id, o: owner id, by: owner name, url, title, img, at}], v: version, created}
   Everyone in the room can add Wrapped share links (api/lobby.js checks them against spotify.com first) and remove their own;
   the host can remove any. Cards stay when their owner leaves. */
import { newCode, cleanMe } from "./_obroom.js";
export { newCode, cleanMe };

export const MAXP = 16, PER = 12, MAXC = 120, STALE = 2 * 3600e3;

export function create(me, name, now) {
  name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 30);
  return { code: newCode(), n: name, host: me.id, players: [{ ...me, seen: now }], cards: [], v: 0, created: now };
}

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
    const c = o.card;
    if (!c || !c.url) return "Geçersiz kart";
    if (r.cards.length >= MAXC) return "Oda dolu: daha fazla kart eklenemez";
    if (r.cards.filter(x => x.o === me.id).length >= PER) return `En fazla ${PER} kart ekleyebilirsin, birini sil`;
    if (r.cards.some(x => x.url === c.url)) return "Bu kart zaten eklenmiş";
    r.cards.push({ id: Math.random().toString(36).slice(2, 10), o: me.id, by: me.name, url: c.url, title: c.title, img: c.img, at: now });
    return "";
  }
  if (o.op === "del") {
    const c = r.cards.find(x => x.id === String(o.id));
    if (!c) return "";
    if (c.o !== me.id && r.host !== me.id) return "Sadece kendi kartını silebilirsin";
    r.cards = r.cards.filter(x => x !== c);
    return "";
  }
  return "Bilinmeyen işlem";
}

/* what the page sees */
export const view = (r, now) => ({ code: r.code, n: r.n, host: r.host, now, v: r.v, cards: r.cards,
  players: r.players.map(p => ({ id: p.id, name: p.name, av: p.av, here: now - p.seen < 20000 })) });
