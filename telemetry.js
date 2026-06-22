// Telemetry for Pompano Deal — aggregate counts only, no names, no chat content.
//
// Storage: a single Postgres table of timestamped events. If DATABASE_URL is not
// set, every function here is a safe no-op so the game runs unchanged. Once the
// env var points at a Render Postgres instance, telemetry turns on automatically.
//
// Privacy: we record event TYPES and small numeric/string tags (e.g. bot level,
// which emoji). We never store player names, chat text, IPs, or room passwords.

import pg from "pg";

const { Pool } = pg;

let pool = null;
let ready = false;

export async function initTelemetry() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("[telemetry] DATABASE_URL not set — telemetry disabled (game runs normally).");
    return;
  }
  try {
    // Render's managed Postgres requires SSL; local/dev Postgres usually doesn't.
    // Enable SSL unless explicitly disabled or pointing at localhost.
    const isLocal = /localhost|127\.0\.0\.1|@\/|host=\/|\/tmp/.test(url);
    const useSSL = process.env.PGSSL === "disable" ? false : !isLocal;
    pool = new Pool({
      connectionString: url,
      ssl: useSSL ? { rejectUnauthorized: false } : false,
      max: 4,
      idleTimeoutMillis: 30000,
    });
    await pool.query(`
      CREATE TABLE IF NOT EXISTS events (
        id     BIGSERIAL PRIMARY KEY,
        ts     TIMESTAMPTZ NOT NULL DEFAULT now(),
        type   TEXT NOT NULL,
        tag    TEXT,
        num    INTEGER
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS events_ts_idx ON events (ts);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS events_type_idx ON events (type);`);
    ready = true;
    console.log("[telemetry] connected and ready.");
  } catch (e) {
    console.error("[telemetry] init failed (continuing without telemetry):", e.message);
    pool = null;
    ready = false;
  }
}

// Fire-and-forget event recorder. Never throws, never blocks gameplay.
export function record(type, { tag = null, num = null } = {}) {
  if (!ready || !pool) return;
  pool.query("INSERT INTO events (type, tag, num) VALUES ($1, $2, $3)", [type, tag, num])
    .catch((e) => { /* swallow — telemetry must never break the game */ });
}

export function isEnabled() { return ready; }

// ---- Report queries -------------------------------------------------------

// Returns an object summarizing activity over the last `days` days plus lifetime.
export async function buildReport() {
  if (!ready || !pool) return null;
  const q = (sql, params) => pool.query(sql, params).then((r) => r.rows);

  // helper to count a given event type within a window
  const countSince = async (type, interval) => {
    const rows = await q(
      `SELECT COUNT(*)::int AS c FROM events WHERE type = $1 AND ts >= now() - $2::interval`,
      [type, interval]
    );
    return rows[0]?.c || 0;
  };
  const countAll = async (type) => {
    const rows = await q(`SELECT COUNT(*)::int AS c FROM events WHERE type = $1`, [type]);
    return rows[0]?.c || 0;
  };

  const [
    gamesStartedToday, gamesStarted7d, gamesStartedAll,
    gamesFinishedToday, gamesFinished7d, gamesFinishedAll,
    roomsToday, roomsAll,
  ] = await Promise.all([
    countSince("game_start", "1 day"), countSince("game_start", "7 days"), countAll("game_start"),
    countSince("game_finish", "1 day"), countSince("game_finish", "7 days"), countAll("game_finish"),
    countSince("room_create", "1 day"), countAll("room_create"),
  ]);

  // humans vs bots: summed from per-game tags stored as num on game_start
  const playerSums = await q(`
    SELECT
      COALESCE(SUM(CASE WHEN tag = 'humans' THEN num END), 0)::int AS humans,
      COALESCE(SUM(CASE WHEN tag = 'bots'   THEN num END), 0)::int AS bots
    FROM events WHERE type = 'game_players'
  `);
  const humans = playerSums[0]?.humans || 0;
  const bots = playerSums[0]?.bots || 0;

  // average game length (seconds) from game_finish num field
  const avgLen = await q(`
    SELECT
      ROUND(AVG(num))::int AS avg_all,
      ROUND(AVG(num) FILTER (WHERE ts >= now() - interval '7 days'))::int AS avg_7d
    FROM events WHERE type = 'game_finish' AND num IS NOT NULL
  `);

  // bot difficulty mix
  const botMix = await q(`
    SELECT tag AS level, COUNT(*)::int AS c
    FROM events WHERE type = 'game_start' AND tag IN ('easy','medium','hard')
    GROUP BY tag ORDER BY c DESC
  `);

  // adult mode usage
  const adultGames = await countAll("adult_on");

  // rematches
  const rematches = await countAll("rematch");

  // peak concurrent (max value ever reported)
  const peak = await q(`SELECT COALESCE(MAX(num),0)::int AS peak FROM events WHERE type = 'concurrent'`);
  const peakToday = await q(`SELECT COALESCE(MAX(num),0)::int AS peak FROM events WHERE type = 'concurrent' AND ts >= now() - interval '1 day'`);

  // top emotes and quick-phrases
  const topEmotes = await q(`
    SELECT tag AS item, COUNT(*)::int AS c
    FROM events WHERE type = 'emote' AND tag IS NOT NULL
    GROUP BY tag ORDER BY c DESC LIMIT 10
  `);
  const topPhrases = await q(`
    SELECT tag AS item, COUNT(*)::int AS c
    FROM events WHERE type = 'phrase' AND tag IS NOT NULL
    GROUP BY tag ORDER BY c DESC LIMIT 10
  `);

  return {
    generatedAt: new Date().toISOString(),
    games: {
      startedToday: gamesStartedToday, started7d: gamesStarted7d, startedAll: gamesStartedAll,
      finishedToday: gamesFinishedToday, finished7d: gamesFinished7d, finishedAll: gamesFinishedAll,
    },
    rooms: { createdToday: roomsToday, createdAll: roomsAll },
    players: { humansAll: humans, botsAll: bots },
    avgGameSeconds: { all: avgLen[0]?.avg_all || 0, last7d: avgLen[0]?.avg_7d || 0 },
    botDifficultyMix: botMix,
    adultModeGames: adultGames,
    rematches,
    peakConcurrent: { allTime: peak[0]?.peak || 0, today: peakToday[0]?.peak || 0 },
    topEmotes,
    topPhrases,
  };
}
