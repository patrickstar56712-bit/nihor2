/* Unit prices visitors wrote (see schema.sql: price_lists): one list per browser, its latest state. Only admins can read them.
   POST /api/prices {v: browser id, p: {item: price}} -> anyone; replaces that browser's list, an empty one removes it
   GET  /api/prices -> admin cookie: {lists: [{vid, who (name given to that visitor), updated, p}]}, newest first */
import { client, isAdmin, missing, setupNames, rateLimit, ipOf } from "./_db.js";

const BOT = /bot|crawl|spider|slurp|preview|headless|monitor|lighthouse|curl|wget|python|node-fetch/i;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* MAX lists of SIZE characters stay under what one answer may weigh (4.5 MB); HOUR: new lists in one hour, from everybody together,
   so a flood cannot push the real ones out quickly */
const MAX = 200, SIZE = 18000, HOUR = 60;

let ready;
const setup = () => ready ??= client().execute(
  `CREATE TABLE IF NOT EXISTS price_lists (vid TEXT PRIMARY KEY, created TEXT NOT NULL DEFAULT (datetime('now')),
     updated TEXT NOT NULL DEFAULT (datetime('now')), data TEXT NOT NULL)`
).catch(e => { ready = null; throw e });

/* the usable prices of a list as JSON [[item, price], ...], cut at SIZE */
export function clean(p) {
  const out = [];let len = 2;
  for (const [k, v] of Object.entries(p && typeof p === "object" && !Array.isArray(p) ? p : {})) {
    const n = k.trim().slice(0, 80), c = Math.round(+v * 100) / 100;
    if (!n || !(c > 0 && c < 1e15)) continue;
    const l = Buffer.byteLength(JSON.stringify([n, c])) + 1;
    if (len + l > SIZE) break;
    out.push([n, c]);len += l;
  }
  return out;
}

async function keep(b, res) {
  const v = String(b.v || "").toLowerCase();
  if (!ID.test(v)) return res.status(400).json({ error: "Unknown browser" });
  const p = clean(b.p);
  await client().batch(p.length ? [
    { sql: `INSERT INTO price_lists (vid, data) SELECT ?, ?
            WHERE EXISTS (SELECT 1 FROM price_lists WHERE vid = ?) OR (SELECT count(*) FROM price_lists WHERE created > datetime('now', '-1 hour')) < ${HOUR}
            ON CONFLICT (vid) DO UPDATE SET data = excluded.data, updated = datetime('now')`, args: [v, JSON.stringify(p), v] },
    `DELETE FROM price_lists WHERE vid NOT IN (SELECT vid FROM price_lists ORDER BY updated DESC LIMIT ${MAX})`
  ] : [{ sql: "DELETE FROM price_lists WHERE vid = ?", args: [v] }], "write");
  return res.status(204).end();
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const miss = missing();
  if (miss.length) return res.status(500).json({ error: "Missing in Vercel Environment Variables: " + miss.join(", ") });
  try {
    if (req.method === "POST") {
      if (BOT.test(req.headers["user-agent"] || "")) return res.status(204).end();
      if (!rateLimit(ipOf(req), "prices", 15, 60000)) return res.status(429).json({ error: "Too many · wait a minute" });
      const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      await setup();
      return await keep(b, res);
    }
    if (req.method !== "GET") return res.status(405).json({ error: "GET or POST" });
    if (!await isAdmin(req)) return res.status(401).json({ error: "Not logged in" });
    await Promise.all([setup(), setupNames()]);
    const r = await client().execute("SELECT p.vid, p.updated, p.data, n.name AS who FROM price_lists p LEFT JOIN visitor_names n ON n.id = p.vid ORDER BY p.updated DESC");
    return res.status(200).json({ lists: r.rows.map(x => ({ vid: x.vid, who: x.who || "", updated: x.updated, p: JSON.parse(x.data) })) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Database error" });
  }
}
