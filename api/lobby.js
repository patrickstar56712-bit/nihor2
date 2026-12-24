/* 123 Lobby (its files live in api/_lobby/, which Vercel does not serve by itself). Open to everyone: no sign-in is asked.
   GET  /123lobby/<page>    (rewritten here, ?p=<page>) -> the lobby for everyone; a signed-in account (the admin) is told to the page
   GET  /123lobby/giris     -> the sign-in page, linked from nowhere: for the admin (Kontrol paneli)
   GET  /123lobby/png/<f>   (rewritten here, ?f=<f>) -> a lobby picture
   POST /api/lobby {register: {u, p}} -> makes an account and signs in
   POST /api/lobby {login: {u, p}}    -> signs in: lobby cookie (random token, HttpOnly, 30 days; only its hash is stored)
                                         5 wrong passwords from one address lock it for 15 minutes; 5 new accounts per address per hour
   POST /api/lobby {logout: true}     -> this browser's lobby cookie ends
   GET  /api/lobby?users=1            -> (lobby admin) every account: [{u, name, created, admin}]
   GET  /api/lobby?check=<code>       -> can this Instagram post be shown here: {ok} or {ok: false, why: "broken" | "photo"}
                                         (Instagram's own embed page tells it; when Instagram does not answer the link is let through)
   POST /api/lobby {deleteUser: u}    -> (lobby admin) removes that account and signs it out everywhere (admins can not be removed)
   POST /api/lobby {renameUser: {u, to}} -> (lobby admin) a new name for an account; it stays signed in (an admin's name can change only in its capitals)
   GET  /api/lobby?sp=<code>&me=<id>  -> a Spotify Wrapped room, a guessing game (the player is marked as here); 404 when there is none
   GET  /api/lobby?spimg=<id>         -> a room's picture (the id is random; nothing in it tells whose it is)
   POST /api/lobby {sp: {op: "create", me, n}} -> a new room: {code}
   POST /api/lobby {sp: {op, code, me, ...}}    -> join / add {img: data URL of a jpeg, png or webp, up to ~600 KB} / del / start / guess {pid} / skip / lobby
                                                   (api/_sproom.js has the rules; one picture per player, it replaces the old one)
   GET  /api/lobby?ob=<code>&me=<id> -> an O mu? Bu mu? room (the player is marked as here); 404 when there is none
   POST /api/lobby {ob: {op: "create", me, t, n, size}} -> a new room, the player is its owner: {code}
   POST /api/lobby {ob: {op, code, me, ...}}           -> join / leave / vote {side} / start / lobby / skip (api/_obroom.js has the rules)
   Rooms live in lobby_rooms (one JSON per room, saved only when its version is still the one read) and go after 6 quiet hours.
   Passwords are kept as scrypt hashes with their own salt. */
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { client, missing, hash, isAdmin } from "./_db.js";
import * as OBR from "./_obroom.js";
import * as SPR from "./_sproom.js";

const TRIES = 5, LOCK = 15 * 60, AGE = 30 * 86400, REGS = 5;
const cookie = (v, age) => `nh_lb=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const tok = req => (/(?:^|;\s*)nh_lb=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || "") || [])[1] || "";
const ipOf = req => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "?";
const pwHash = (p, salt) => scryptSync(p, salt, 32).toString("hex");
const U_OK = /^[a-zA-Z0-9_.-]{3,20}$/;
/* lobby admins (lowercase names); such a name can be signed up only from a browser signed in to the tracker's Control Panel */
const ADMINS = new Set((process.env.LOBBY_ADMINS || "preju").split(",").map(s => s.trim().toLowerCase()).filter(Boolean));

let ready;
const setup = () => ready ??= (async () => {
  await client().batch([
    "CREATE TABLE IF NOT EXISTS lobby_users (u TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, ph TEXT NOT NULL, ip TEXT NOT NULL DEFAULT '', created TEXT NOT NULL DEFAULT (datetime('now')))",
    "CREATE TABLE IF NOT EXISTS lobby_sessions (h TEXT PRIMARY KEY, u TEXT NOT NULL DEFAULT '', created TEXT NOT NULL DEFAULT (datetime('now')))",
    "CREATE TABLE IF NOT EXISTS lobby_fails (ip TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS lobby_sp_img (id TEXT PRIMARY KEY, code TEXT NOT NULL, ty TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS lobby_rooms (code TEXT PRIMARY KEY, game TEXT NOT NULL, data TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0)"
  ], "write");
  /* a lobby_sessions table from the first (one password) version has no user column */
  try { await client().execute("ALTER TABLE lobby_sessions ADD COLUMN u TEXT NOT NULL DEFAULT ''") } catch (e) {}
  await client().execute("DELETE FROM lobby_sessions WHERE u = ''");
})().catch(e => { ready = null; throw e });

/* the signed-in user {u, name, admin}, or null */
async function signedIn(req) {
  const t = tok(req);
  if (!t) return null;
  const row = (await client().execute({ sql: "SELECT u.u, u.name FROM lobby_sessions s JOIN lobby_users u ON u.u = s.u WHERE s.h = ?", args: [hash(t)] })).rows[0];
  return row ? { u: String(row.u), name: String(row.name), admin: ADMINS.has(String(row.u)) } : null;
}
/* a Wrapped picture sent as a data URL: only jpeg, png or webp (checked by their first bytes, not by what the sender says), small */
const IMG_MAX = 900000;
function picOf(d) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(d || ""));
  if (!m || m[2].length > IMG_MAX) return null;
  const b = Buffer.from(m[2], "base64"), h = b.subarray(0, 12).toString("latin1");
  const ty = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : h.startsWith("\x89PNG") ? "image/png" : h.startsWith("RIFF") && h.slice(8, 12) === "WEBP" ? "image/webp" : "";
  return ty ? { ty, data: m[2] } : null;
}

/* the lobby page, told who is signed in (it then shows that user, not its own login box) */
const lobbyPage = me => me ? file("index.html").toString("utf8").replace("<head>",
  "<head><script>window.LB_ME=" + JSON.stringify({ name: me.name, admin: me.admin }).replace(/</g, "\\u003c") + "</script>") : file("index.html");
/* read a room, let fn change it (true = save), save it only if nobody saved it meanwhile (else read again); an empty room goes */
async function obChange(code, fn, game = "ob", mod = OBR, meId = "") {
  if (!/^[A-Z0-9]{4,8}$/.test(code)) return null;
  for (let i = 0; i < 5; i++) {
    const row = (await client().execute({ sql: "SELECT data, v FROM lobby_rooms WHERE code = ? AND game = ?", args: [code, game] })).rows[0];
    if (!row) return null;
    const rm = JSON.parse(String(row.data)), now = Date.now();
    if (!fn(rm, now)) return mod.view(rm, now, meId);
    if (!rm.players.length) { await client().execute({ sql: "DELETE FROM lobby_rooms WHERE code = ?", args: [code] }); return null }
    const v = Number(row.v) + 1;rm.v = v;
    const x = await client().execute({ sql: "UPDATE lobby_rooms SET data = ?, v = ?, updated = ? WHERE code = ? AND v = ?", args: [JSON.stringify(rm), v, now, code, Number(row.v)] });
    if (x.rowsAffected) return mod.view(rm, now, meId);
  }
  throw new Error("Oda şu an çok meşgul, tekrar dene");
}
async function startSession(res, u) {
  const t = randomBytes(32).toString("hex");
  await client().execute({ sql: "INSERT INTO lobby_sessions (h, u) VALUES (?, ?)", args: [hash(t), u] });
  res.setHeader("Set-Cookie", cookie(t, AGE));
}

const file = p => readFileSync(new URL("./_lobby/" + p, import.meta.url));
const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml" };

const SIGNIN = `<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><base href="/123lobby/"><title>123 Lobby · Giriş</title><link rel="icon" type="image/png" href="png/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&display=swap" rel="stylesheet">
<style>
:root{--panel:#0e0e0e;--ink:#f2f2f2;--mute:#9a9a9a;--line:#2a2a2a;--gold:#8b5cf6;--jade:#06b6d4;--hl:#1c1530;color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}
html{background:#070514}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:transparent;color:var(--ink);font-family:"Bricolage Grotesque",system-ui,sans-serif}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:-1;
  background:linear-gradient(rgba(6,4,18,.2),rgba(6,4,18,.2)),url(png/bg.webp) center/cover no-repeat,
    radial-gradient(900px 600px at 15% 0%,color-mix(in srgb,var(--gold) 22%,transparent),transparent 70%),
    radial-gradient(800px 600px at 90% 20%,color-mix(in srgb,var(--jade) 18%,transparent),transparent 70%),#070514}
.box{width:100%;max-width:360px;padding:26px 24px;border:1px solid var(--line);border-radius:16px;background:color-mix(in srgb,var(--panel) 88%,transparent);backdrop-filter:blur(6px);display:grid;gap:14px}
h1{margin:0;font-size:26px;color:var(--gold)}
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border:1px solid var(--line);border-radius:12px;background:#000}
.tabs button{padding:8px;border:0;border-radius:9px;background:transparent;color:var(--mute);font:inherit;font-weight:700;cursor:pointer}
.tabs button[aria-selected=true]{background:var(--hl);color:var(--gold)}
form{display:grid;gap:10px}
label{display:grid;gap:5px;font-size:13px;color:var(--mute)}
input{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:#000;color:var(--ink);font:inherit;font-size:15px}
input:focus{outline:2px solid var(--gold);outline-offset:1px}
.go{margin-top:4px;padding:11px;border-radius:10px;border:1px solid var(--gold);background:var(--hl);color:var(--gold);font:inherit;font-size:15px;font-weight:800;cursor:pointer}
.go:disabled{opacity:.6;cursor:wait}
.e{color:#ff6b6b;min-height:1.2em;font-size:13px}small{color:var(--mute);font-size:12px}
</style></head><body>
<div class="box">
  <h1>123 Lobby</h1>
  <div class="tabs" role="tablist"><button role="tab" id="tIn" aria-selected="true">Giriş yap</button><button role="tab" id="tUp" aria-selected="false">Kayıt ol</button></div>
  <form id="fIn">
    <label>Kullanıcı adı<input name="u" autocomplete="username" required autofocus></label>
    <label>Şifre<input name="p" type="password" autocomplete="current-password" required></label>
    <button class="go">Giriş yap</button><div class="e" role="alert"></div>
  </form>
  <form id="fUp" hidden>
    <label>Kullanıcı adı<input name="u" autocomplete="username" minlength="3" maxlength="20" pattern="[A-Za-z0-9_.\\-]{3,20}" required></label>
    <small>3-20 karakter: harf, rakam, _ . -</small>
    <label>Şifre<input name="p" type="password" placeholder="Basit şifre yazın" autocomplete="new-password" minlength="6" maxlength="100" required></label>
    <label>Şifre (tekrar)<input name="p2" type="password" placeholder="Basit şifre yazın" autocomplete="new-password" minlength="6" maxlength="100" required></label>
    <button class="go">Kayıt ol</button><div class="e" role="alert"></div>
  </form>
</div>
<script>
const tab=up=>{tIn.setAttribute("aria-selected",!up);tUp.setAttribute("aria-selected",up);fIn.hidden=up;fUp.hidden=!up;(up?fUp:fIn).u.focus()};
tIn.onclick=()=>tab(false);tUp.onclick=()=>tab(true);
async function send(f,kind){const b=f.querySelector(".go"),er=f.querySelector(".e");er.textContent="";
  if(kind==="register"&&f.p.value!==f.p2.value){er.textContent="Şifreler aynı değil";return}
  b.disabled=true;
  try{const r=await fetch("/api/lobby",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({[kind]:{u:f.u.value.trim(),p:f.p.value}})});
    const d=await r.json().catch(()=>({}));if(r.ok){location.href="/123lobby/";return}er.textContent=d.error||"Olmadı, tekrar dene";}
  catch(x){er.textContent="Sunucuya ulaşılamadı"}
  b.disabled=false}
fIn.onsubmit=e=>{e.preventDefault();send(fIn,"login")};
fUp.onsubmit=e=>{e.preventDefault();send(fUp,"register")};
</script></body></html>`;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  const miss = missing();
  if (miss.length) return res.status(500).send("Missing in Vercel Environment Variables: " + miss.join(", "));
  try {
    await setup();
    if (req.method === "GET") {
      if (req.query?.ob) {   // an O mu? Bu mu? room, read every second or two by its players
        const code = String(req.query.ob).toUpperCase(), id = String(req.query.me || "");
        const out = await obChange(code, (rm, now) => { const p = rm.players.find(x => x.id === id); let ch = false;
          if (p && now - p.seen > 5000) { p.seen = now; ch = true }   // "here" is written at most every 5 s
          return OBR.tick(rm, now) || ch });
        return out ? res.status(200).json(out) : res.status(404).json({ error: "Oda bulunamadı" });
      }
      if (req.query?.spimg) {   // a room's picture: its id is random and says nothing about its owner
        const id = String(req.query.spimg);
        const row = /^[a-z0-9]{8,24}$/.test(id) ? (await client().execute({ sql: "SELECT ty, data FROM lobby_sp_img WHERE id = ?", args: [id] })).rows[0] : null;
        if (!row) return res.status(404).send("Not found");
        res.setHeader("Content-Type", String(row.ty));
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, max-age=3600");
        return res.status(200).send(Buffer.from(String(row.data), "base64"));
      }
      if (req.query?.sp) {   // a Spotify Wrapped room, read every few seconds by the people in it
        const code = String(req.query.sp).toUpperCase(), id = String(req.query.me || "");
        const out = await obChange(code, (rm, now) => { const p = rm.players.find(x => x.id === id);
          let ch = false;
          if (p && now - p.seen > 5000) { p.seen = now; ch = true }   // "here" is written at most every 5 s
          return SPR.tick(rm, now) || ch }, "sp", SPR, id);
        return out ? res.status(200).json(out) : res.status(404).json({ error: "Oda bulunamadı" });
      }
      if (req.query?.check) {   // a reels link before it is saved in a room
        const c = String(req.query.check);
        if (!/^[A-Za-z0-9_-]{5,40}$/.test(c)) return res.status(400).json({ ok: false, why: "broken" });
        try {
          const r = await fetch(`https://www.instagram.com/p/${c}/embed/`, { signal: AbortSignal.timeout(5000) });
          const t = r.ok ? await r.text() : "";
          if (/EmbedBrokenMedia/.test(t)) return res.status(200).json({ ok: false, why: "broken" });
          if (/EmbeddedMediaImage/.test(t) && !/EmbeddedMediaVideo|video_url|"is_video":true/.test(t)) return res.status(200).json({ ok: false, why: "photo" });
          return res.status(200).json({ ok: true, unknown: !t });
        } catch (e) { return res.status(200).json({ ok: true, unknown: true }) }
      }
      if (req.query?.users) {   // the accounts, for the lobby's Kontrol paneli
        const me = await signedIn(req);
        if (!me || !me.admin) return res.status(403).json({ error: "Sadece admin" });
        const rows = (await client().execute("SELECT u, name, created FROM lobby_users ORDER BY created DESC")).rows;
        return res.status(200).json(rows.map(x => ({ u: String(x.u), name: String(x.name), created: String(x.created), admin: ADMINS.has(String(x.u)) })));
      }
      const f = String(req.query?.f || "");
      if (f) {   // a picture of the lobby
        const m = /^[a-z0-9_-]+\.([a-z]+)$/i.exec(f), ty = m && TYPES[m[1].toLowerCase()];
        if (!ty) return res.status(404).send("Not found");
        try { res.setHeader("Content-Type", ty); return res.status(200).send(file("png/" + f)) } catch (e) { return res.status(404).send("Not found") }
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      const me = await signedIn(req), p = String(req.query?.p || "").replace(/\/$/, "");
      return res.status(200).send(p === "giris" && !me ? SIGNIN : lobbyPage(me));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (b.sp && typeof b.sp === "object") {
      const o = b.sp, me = SPR.cleanMe(o.me);
      if (!me) return res.status(400).json({ error: "Önce bir ad ve avatar seç (2-20 karakter)" });
      const now = Date.now();
      if (o.op === "create") {
        const rm = SPR.create(me, o.n, now);
        await client().execute("DELETE FROM lobby_rooms WHERE updated < " + (now - 6 * 3600e3));   // old rooms go
        await client().execute("DELETE FROM lobby_sp_img WHERE created < " + (now - 8 * 3600e3));   // and their pictures
        for (let i = 0; i < 5; i++) {
          const x = await client().execute({ sql: "INSERT OR IGNORE INTO lobby_rooms (code, game, data, v, updated) VALUES (?, 'sp', ?, 0, ?)", args: [rm.code, JSON.stringify(rm), now] });
          if (x.rowsAffected) return res.status(200).json({ code: rm.code });
          rm.code = SPR.newCode();
        }
        return res.status(500).json({ error: "Oda kurulamadı, tekrar dene" });
      }
      const code = String(o.code || "").toUpperCase();
      let imgId = "";
      if (o.op === "add") {   // the picture is kept before the room is touched
        const pic = picOf(o.img);
        if (!pic) return res.status(400).json({ error: "Görsel olmadı: jpeg, png veya webp, en fazla ~600 KB" });
        if (!/^[A-Z0-9]{4,8}$/.test(code)) return res.status(404).json({ error: "Oda bulunamadı" });
        imgId = randomBytes(9).toString("hex");
        await client().execute({ sql: "INSERT INTO lobby_sp_img (id, code, ty, data, created) VALUES (?, ?, ?, ?, ?)", args: [imgId, code, pic.ty, pic.data, now] });
        o.imgId = imgId;
      }
      let err = "";
      const out = await obChange(code, (rm, now) => { err = SPR.op(rm, me, o, now); SPR.tick(rm, now); return !err }, "sp", SPR, me.id);
      /* pictures that are no longer in the room (replaced or removed, or the new one when the room refused it) go */
      const gone = (o.freed || []).concat(imgId && (err || !out) ? [imgId] : []);
      for (const g of gone) await client().execute({ sql: "DELETE FROM lobby_sp_img WHERE id = ?", args: [g] });
      if (!out) return res.status(404).json({ error: "Oda bulunamadı" });
      if (err) return res.status(400).json({ error: err, room: out });
      return res.status(200).json(out);
    }
    if (b.ob && typeof b.ob === "object") {
      const o = b.ob, me = OBR.cleanMe(o.me);
      if (!me) return res.status(400).json({ error: "Önce bir ad ve avatar seç (2-20 karakter)" });
      const now = Date.now();
      if (o.op === "create") {
        let rm;try { rm = OBR.create(me, o.t, o.n, o.size, now) } catch (e) { return res.status(400).json({ error: e.message }) }
        await client().execute("DELETE FROM lobby_rooms WHERE updated < " + (now - 6 * 3600e3));   // old rooms go
        for (let i = 0; i < 5; i++) {
          const x = await client().execute({ sql: "INSERT OR IGNORE INTO lobby_rooms (code, game, data, v, updated) VALUES (?, 'ob', ?, 0, ?)", args: [rm.code, JSON.stringify(rm), now] });
          if (x.rowsAffected) return res.status(200).json({ code: rm.code });
          rm.code = OBR.newCode();
        }
        return res.status(500).json({ error: "Oda kurulamadı, tekrar dene" });
      }
      let err = "";
      const out = await obChange(String(o.code || "").toUpperCase(), (rm, now) => { err = OBR.op(rm, me, o, now); OBR.tick(rm, now); return !err });
      if (!out) return res.status(404).json({ error: "Oda bulunamadı" });
      if (err) return res.status(400).json({ error: err, room: out });
      return res.status(200).json(out);
    }
    if (b.renameUser && typeof b.renameUser === "object") {
      const me = await signedIn(req), u = String(b.renameUser.u || "").trim().toLowerCase(), to = String(b.renameUser.to || "").trim(), nu = to.toLowerCase();
      if (!me || !me.admin) return res.status(403).json({ error: "Sadece admin" });
      if (!U_OK.test(to)) return res.status(400).json({ error: "Ad 3-20 karakter olmalı: harf, rakam, _ . -" });
      if (ADMINS.has(u) && nu !== u) return res.status(400).json({ error: "Admin hesabının adı sadece büyük/küçük harf olarak değişebilir" });
      if (ADMINS.has(nu) && nu !== u) return res.status(400).json({ error: "Bu ad ayrılmış" });
      if (!(await client().execute({ sql: "SELECT 1 FROM lobby_users WHERE u = ?", args: [u] })).rows.length) return res.status(404).json({ error: "Kullanıcı bulunamadı" });
      if (nu !== u && (await client().execute({ sql: "SELECT 1 FROM lobby_users WHERE u = ?", args: [nu] })).rows.length) return res.status(409).json({ error: "Bu ad başka birinde" });
      await client().batch([
        { sql: "UPDATE lobby_users SET u = ?, name = ? WHERE u = ?", args: [nu, to, u] },
        { sql: "UPDATE lobby_sessions SET u = ? WHERE u = ?", args: [nu, u] }
      ], "write");
      return res.status(200).json({ ok: true, u: nu, name: to });
    }
    if (typeof b.deleteUser === "string") {
      const me = await signedIn(req), u = b.deleteUser.trim().toLowerCase();
      if (!me || !me.admin) return res.status(403).json({ error: "Sadece admin" });
      if (ADMINS.has(u)) return res.status(400).json({ error: "Admin hesabı silinemez" });
      await client().batch([
        { sql: "DELETE FROM lobby_sessions WHERE u = ?", args: [u] },
        { sql: "DELETE FROM lobby_users WHERE u = ?", args: [u] }
      ], "write");
      return res.status(200).json({ ok: true });
    }
    if (b.logout) {
      const t = tok(req);
      if (t) await client().execute({ sql: "DELETE FROM lobby_sessions WHERE h = ?", args: [hash(t)] });
      res.setHeader("Set-Cookie", cookie("", 0));
      return res.status(200).json({ ok: true });
    }
    const ip = ipOf(req).slice(0, 64), now = Math.floor(Date.now() / 1000);
    if (b.register && typeof b.register === "object") {
      const name = String(b.register.u || "").trim(), p = String(b.register.p || ""), u = name.toLowerCase();
      if (!U_OK.test(name)) return res.status(400).json({ error: "Kullanıcı adı 3-20 karakter olmalı: harf, rakam, _ . -" });
      if (ADMINS.has(u) && !await isAdmin(req)) return res.status(403).json({ error: "Bu kullanıcı adı ayrılmış" });
      if (p.length < 6 || p.length > 100) return res.status(400).json({ error: "Şifre en az 6 karakter olmalı" });
      const n = Number((await client().execute({ sql: "SELECT COUNT(*) AS n FROM lobby_users WHERE ip = ? AND created > datetime('now', '-1 hour')", args: [ip] })).rows[0].n);
      if (n >= REGS) return res.status(429).json({ error: "Bu adresten çok fazla kayıt açıldı · biraz sonra tekrar dene" });
      if ((await client().execute({ sql: "SELECT 1 FROM lobby_users WHERE u = ?", args: [u] })).rows.length) return res.status(409).json({ error: "Bu kullanıcı adı alınmış" });
      const salt = randomBytes(16).toString("hex");
      await client().execute({ sql: "INSERT INTO lobby_users (u, name, salt, ph, ip) VALUES (?, ?, ?, ?, ?)", args: [u, name, salt, pwHash(p, salt), ip] });
      await startSession(res, u);
      return res.status(200).json({ ok: true });
    }
    if (b.login && typeof b.login === "object") {
      const u = String(b.login.u || "").trim().toLowerCase(), p = String(b.login.p || "");
      const fl = (await client().execute({ sql: "SELECT n, until FROM lobby_fails WHERE ip = ?", args: [ip] })).rows[0];
      if (fl && Number(fl.until) > now) return res.status(429).json({ error: `Çok fazla yanlış deneme · ${Math.ceil((Number(fl.until) - now) / 60)} dk sonra tekrar dene` });
      const row = U_OK.test(u) ? (await client().execute({ sql: "SELECT salt, ph FROM lobby_users WHERE u = ?", args: [u] })).rows[0] : null;
      const ok = !!row && p.length > 0 && timingSafeEqual(Buffer.from(pwHash(p, String(row.salt)), "hex"), Buffer.from(String(row.ph), "hex"));
      if (!ok) {
        const n = (fl ? Number(fl.n) : 0) + 1, lock = n >= TRIES;
        await client().execute({ sql: "INSERT INTO lobby_fails (ip, n, until) VALUES (?, ?, ?) ON CONFLICT (ip) DO UPDATE SET n = excluded.n, until = excluded.until",
          args: [ip, lock ? 0 : n, lock ? now + LOCK : 0] });
        return res.status(401).json({ error: lock ? "Kullanıcı adı veya şifre yanlış · 15 dakika kilitlendi" : "Kullanıcı adı veya şifre yanlış" });
      }
      await client().execute({ sql: "DELETE FROM lobby_fails WHERE ip = ?", args: [ip] });
      await startSession(res, u);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Nothing to do" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Database error: " + String(e?.message || e).slice(0, 200) });
  }
}
