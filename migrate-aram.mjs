/* One-off: makes the aram_* tables in the tracker's Turso DB and copies the ARAM Arena data into them.
   node --env-file=.env migrate-aram.mjs            -> only shows what it would do
   node --env-file=.env migrate-aram.mjs --go       -> does it (safe to repeat: existing rows are kept)
   Reads the old ARAM DB through ARAM_TURSO_DATABASE_URL / ARAM_TURSO_AUTH_TOKEN, writes through TURSO_DATABASE_URL / TURSO_AUTH_TOKEN. */
import { createClient } from "@libsql/client";
const go = process.argv.includes("--go");
const src = createClient({ url: process.env.ARAM_TURSO_DATABASE_URL, authToken: process.env.ARAM_TURSO_AUTH_TOKEN });
const dst = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const schema = `
CREATE TABLE IF NOT EXISTS aram_players (id INTEGER PRIMARY KEY AUTOINCREMENT, game_name TEXT NOT NULL, ingame_name TEXT, tag TEXT, avatar_url TEXT, is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)), created_by INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS aram_admins (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, player_id INTEGER REFERENCES aram_players(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS aram_matches (id INTEGER PRIMARY KEY AUTOINCREMENT, played_at TEXT NOT NULL, winning_team TEXT NOT NULL CHECK (winning_team IN ('blue', 'red')), blue_score INTEGER NOT NULL DEFAULT 0 CHECK (blue_score >= 0), red_score INTEGER NOT NULL DEFAULT 0 CHECK (red_score >= 0), mvp_player_id INTEGER REFERENCES aram_players(id) ON DELETE SET NULL, screenshot_url TEXT, created_by INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS aram_match_players (match_id INTEGER NOT NULL REFERENCES aram_matches(id) ON DELETE CASCADE, player_id INTEGER NOT NULL REFERENCES aram_players(id) ON DELETE CASCADE, team TEXT NOT NULL CHECK (team IN ('blue', 'red')), champion TEXT, kills INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0), deaths INTEGER NOT NULL DEFAULT 0 CHECK (deaths >= 0), assists INTEGER NOT NULL DEFAULT 0 CHECK (assists >= 0), PRIMARY KEY (match_id, player_id));
CREATE TABLE IF NOT EXISTS aram_pending_matches (id INTEGER PRIMARY KEY AUTOINCREMENT, played_at TEXT NOT NULL, data TEXT NOT NULL, screenshot_url TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS aram_excluded_items (item_id TEXT PRIMARY KEY, name TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS aram_rate_events (kind TEXT NOT NULL, ip TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_aram_rate_events ON aram_rate_events(kind, ip, created_at);
CREATE INDEX IF NOT EXISTS idx_aram_match_players_player ON aram_match_players(player_id);
CREATE INDEX IF NOT EXISTS idx_aram_match_players_team ON aram_match_players(match_id, team);
CREATE INDEX IF NOT EXISTS idx_aram_matches_played_at ON aram_matches(played_at);
DROP VIEW IF EXISTS aram_leaderboard;
CREATE VIEW aram_leaderboard AS
SELECT p.id, p.game_name, p.tag, p.avatar_url, COUNT(mp.match_id) AS games,
  COALESCE(SUM(mp.kills), 0) AS kills, COALESCE(SUM(mp.deaths), 0) AS deaths, COALESCE(SUM(mp.assists), 0) AS assists,
  COALESCE(SUM(mp.team = m.winning_team), 0) AS wins,
  ROUND((COALESCE(SUM(mp.kills), 0) + COALESCE(SUM(mp.assists), 0)) * 1.0 / MAX(COALESCE(SUM(mp.deaths), 0), 1), 2) AS kda,
  COALESCE(ROUND(AVG((mp.kills + mp.assists) * 1.0 / MAX(mp.deaths, 1)), 2), 0) AS avg_kda,
  COALESCE(ROUND(100.0 * SUM(mp.team = m.winning_team) / NULLIF(COUNT(mp.match_id), 0)), 0) AS win_rate,
  (SELECT COUNT(*) FROM aram_matches mv WHERE mv.mvp_player_id = p.id) AS mvp_count,
  MAX(m.played_at) AS last_played_at
FROM aram_players p LEFT JOIN aram_match_players mp ON mp.player_id = p.id LEFT JOIN aram_matches m ON m.id = mp.match_id
WHERE p.is_active = 1 GROUP BY p.id;`;
/* copy order matters (foreign keys); ids are kept so the match/player links stay right */
const tables = ["players", "admins", "matches", "match_players", "pending_matches", "excluded_items"];
const plan = {};
for (const t of tables) plan[t] = (await src.execute(`SELECT * FROM ${t}`)).rows;
console.log(Object.fromEntries(tables.map(t => [t, plan[t].length])));
if (!go) { console.log("dry run: nothing written (add --go)"); process.exit(0) }
await dst.executeMultiple(schema);
for (const t of tables) {
  for (let i = 0; i < plan[t].length; i += 50) {
    const rows = plan[t].slice(i, i + 50);
    await dst.batch(rows.map(r => { const c = Object.keys(r).filter(k => isNaN(+k)); return { sql: `INSERT OR IGNORE INTO aram_${t} (${c.join(",")}) VALUES (${c.map(() => "?").join(",")})`, args: c.map(k => r[k]) } }), "write");
  }
}
for (const t of tables) console.log(t, (await dst.execute(`SELECT COUNT(*) n FROM aram_${t}`)).rows[0].n);
