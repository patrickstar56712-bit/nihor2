/* The Discord bot: answers with Gemini when someone tags it.
   Runs on its own computer (npm start). Settings come from preju.vercel.app/discord every 30 s. */
import { Client, GatewayIntentBits, Partials } from "discord.js";
import https from "node:https";

/* Some networks/antivirus break reused TLS connections (ERR_SSL_INVALID_SESSION_ID, ECONNRESET):
   every request below opens a fresh connection without TLS session reuse, and network failures are tried 3 times */
/* TLS 1.2: the middlebox on this network breaks the TLS 1.3 handshake ("invalid session id" in server_hello) */
const agent = new https.Agent({ keepAlive: false, maxCachedSessions: 0, maxVersion: "TLSv1.2" });
function request(url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((ok, fail) => {
    const req = https.request(url, { method, headers, agent, timeout: 60_000 }, res => {
      const bufs = [];
      res.on("data", d => bufs.push(d));
      res.on("end", () => ok({ status: res.statusCode, buf: Buffer.concat(bufs) }));
      res.on("error", fail);
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", fail);
    if (body) req.write(body);
    req.end();
  });
}
const netErr = e => /ECONNRESET|ETIMEDOUT|ERR_SSL|EPROTO|EPIPE|ECONNREFUSED|EAI_AGAIN|socket hang up/.test(String(e?.code || "") + " " + String(e?.message || ""));
async function retry(fn, n = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= n || !netErr(e)) throw e; await new Promise(r => setTimeout(r, 700 * i)); }
  }
}
async function gemini(model, body) {
  const r = await retry(() => request(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY }, body: JSON.stringify(body) }));
  const d = JSON.parse(r.buf.toString("utf8") || "{}");
  if (r.status !== 200) throw new Error("Gemini " + r.status + ": " + (d.error?.message || "error"));
  return (d.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
}

const { DISCORD_TOKEN, GEMINI_API_KEY, BOT_KEY, SITE = "https://preju.vercel.app" } = process.env;
for (const [k, v] of Object.entries({ DISCORD_TOKEN, GEMINI_API_KEY, BOT_KEY })) if (!v) { console.error(`Missing in .env: ${k}`); process.exit(1); }

const DEFAULT_PROMPT = `You are a witty, helpful AI living in a Discord server of friends, similar to Grok on X.
Answer in the language the user writes in. Be short and casual unless asked for detail. Use Discord markdown.
You see the recent chat and, if the user replied to a message, that message too: use them to understand what they mean.
Never ping @everyone or @here.`;

const bot = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel]
});
let cfg = { enabled: true, model: "gemini-2.5-flash", prompt: "", history: 15, search: true, channels: "", cooldown: 5 };

const api = async (path, init = {}) => {
  const r = await retry(() => request(SITE + "/api/discord?bot=1" + path, { ...init, headers: { "x-bot-key": BOT_KEY, "Content-Type": "application/json" } }));
  const d = JSON.parse(r.buf.toString("utf8") || "{}");
  if (r.status !== 200) throw new Error(d.error || "Site " + r.status);
  return d;
};

async function sync() {
  try {
    const guilds = bot.guilds.cache.map(g => ({ id: g.id, name: g.name, members: g.memberCount }));
    const r = await api("", { method: "POST", body: JSON.stringify({ beat: { tag: bot.user?.tag || "", guilds } }) });
    cfg = { ...cfg, ...r.config };
  } catch (e) { console.error("Site sync:", e.message); }
}

/* errors also go to the panel's Errors list */
function report(where, e) {
  console.error(where, e);
  api("", { method: "POST", body: JSON.stringify({ error: { where, msg: String(e?.stack || e?.message || e) + (e?.cause ? "\nCause: " + (e.cause.stack || e.cause) : "") } }) }).catch(() => {});
}
process.on("unhandledRejection", e => report("unhandledRejection", e));
process.on("uncaughtException", e => report("uncaughtException", e));
bot.on("error", e => report("discord", e));
bot.on("shardDisconnect", (ev, id) => report("discord", "Disconnected (code " + ev.code + "), reconnecting…"));
bot.on("guildCreate", () => sync());
bot.on("guildDelete", () => sync());

const nameOf = m => m.member?.displayName || m.author.globalName || m.author.username;
const lastUse = new Map();

async function images(m) {
  const out = [];
  for (const a of m.attachments.values()) {
    if (!a.contentType?.startsWith("image/") || a.size > 8e6 || out.length >= 4) continue;
    const { buf } = await retry(() => request(a.url));
    out.push({ inlineData: { mimeType: a.contentType.split(";")[0], data: buf.toString("base64") } });
  }
  return out;
}

bot.on("messageCreate", async m => {
  if (m.author.bot || !cfg.enabled || !m.guild) return;
  if (!m.mentions.users.has(bot.user.id)) return;
  const only = cfg.channels.split(/[,\s]+/).filter(Boolean);
  if (only.length && !only.includes(m.channel.id) && !only.includes(m.channel.parentId)) return;
  const now = Date.now(), last = lastUse.get(m.author.id) || 0;
  if (now - last < cfg.cooldown * 1000) return m.react("⏳").catch(() => {});
  lastUse.set(m.author.id, now);

  try {
    await m.channel.sendTyping();
    const question = m.content.replace(new RegExp(`<@!?${bot.user.id}>`, "g"), "").trim();
    const prev = cfg.history ? await m.channel.messages.fetch({ limit: cfg.history, before: m.id }).catch(() => null) : null;
    const chat = prev ? [...prev.values()].reverse().map(x => `${nameOf(x)}: ${x.cleanContent}`).join("\n") : "";
    const ref = m.reference?.messageId ? await m.fetchReference().catch(() => null) : null;

    const text = [
      chat && `Recent chat in #${m.channel.name}:\n${chat}`,
      ref && `${nameOf(m)} is replying to this message from ${nameOf(ref)}:\n"${ref.cleanContent}"`,
      `${nameOf(m)} tagged you and says: ${question || "(nothing, just the tag: react to the replied message or the chat)"}`
    ].filter(Boolean).join("\n\n");
    const parts = [{ text }, ...(ref ? await images(ref) : []), ...await images(m)];

    const answer = (await gemini(cfg.model, {
      contents: [{ role: "user", parts }],
      systemInstruction: { parts: [{ text: cfg.prompt || DEFAULT_PROMPT }] },
      ...(cfg.search ? { tools: [{ google_search: {} }] } : {})
    })).trim() || "🤔";

    const chunks = answer.match(/[\s\S]{1,1990}/g);
    await m.reply({ content: chunks[0], allowedMentions: { parse: [], repliedUser: true } });
    for (const c of chunks.slice(1)) await m.channel.send({ content: c, allowedMentions: { parse: [] } });

    api("", { method: "POST", body: JSON.stringify({ log: { user: m.author.username, channel: m.channel.name, q: question, a: answer } }) }).catch(() => {});
  } catch (e) {
    report(`answer in #${m.channel.name} (${m.guild.name})`, e);
    m.reply({ content: "Something went wrong: " + (String(e.message) + (e.code ? " (" + e.code + ")" : e.cause ? " (" + (e.cause.code || e.cause.message) + ")" : "")).slice(0, 300), allowedMentions: { parse: [] } }).catch(() => {});
  }
});

bot.once("clientReady", () => {
  console.log(`Online as ${bot.user.tag}`);
  sync();
  setInterval(sync, 30_000);
});
bot.login(DISCORD_TOKEN);
