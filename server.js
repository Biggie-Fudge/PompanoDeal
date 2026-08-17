// server.js — Pompano Deal online multiplayer server
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { customAlphabet } from "nanoid";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import {
  createGame, viewFor, step, stepOnce, endTurn, advance, botStep, checkWin,
  removeHand, placeProp, draw, log, announce, banner, transfer, endOfTurnAlerts, rentFor, propsIn, isFull, fullColors,
  bldsIn, payAssets, transferAssets, bankTotal, cardLabel, giveDebtChipIfShort, settleOneDebtChip, resolveRepossession, resolveTaxCollector, resolveMarketCrash, SETS, ORDER, ACT,
} from "./engine.js";
import { initTelemetry, record as tRecord, buildReport, isEnabled as tEnabled } from "./telemetry.js";
import { activeTheme, activeThemeId } from "./themes.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: "*" } });

app.use(express.static(join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const code4 = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 4); // no confusing chars
const makeToken = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 20); // persistent seat identity

/* rooms: code -> { code, hostSid, seats:[{name,isBot,sid,ready}], game, started } */
const rooms = new Map();

// Mirror of the client quick-phrase buttons (PG + adult) so we can count which
// ones get used. Free-typed chat that isn't one of these is never recorded.
const KNOWN_QUICK_PHRASES = new Set([
  "😂","🔥","👑","💀","🍹","Booyah!","Nice try 😏","You're toast!","Pay up! 💸","No mercy","Snooze you lose","🤡",
  "🖕","😈","Get wrecked","Pay up, scrub 💸","Cry about it 😭","Skill issue","Stay mad","Womp womp 🤡","Get bodied 💀","Easy money 🤑","Sit down","Cooked 🥵",
]);

function roomPublic(room) {
  return {
    code: room.code,
    started: room.started,
    hostSid: room.hostSid,
    botLevel: room.botLevel || "medium",
    locked: !!room.password,
    adultMode: !!room.adultMode,
    ruleset: room.ruleset === "nomercy" ? "nomercy" : "classic",
    seats: room.seats.map((s) => ({ name: s.name, isBot: s.isBot, connected: !!s.sid || s.isBot, ready: s.ready })),
  };
}
function broadcastLobby(room) {
  room.lastActivity = Date.now();
  io.to(room.code).emit("lobby", roomPublic(room));
}
// Integrity check: the full deck is 106 cards. After any action, the sum across
// every hand, bank, table, the deck, and the discard must still equal 106. If it
// ever doesn't, something corrupted state — log it loudly with context so we can
// trace exactly which action caused it.
function verifyCardCount(room, context) {
  const g = room.game;
  if (!g) return true;
  const expected = g.totalCards || 106;
  let n = g.deck.length + g.discard.length;
  g.players.forEach((p) => {
    n += (p.hand || []).length + (p.bank || []).length;
    Object.values(p.props || {}).forEach((arr) => { n += arr.length; });
  });
  if (n !== expected) {
    console.error(`[CARD-COUNT] Room ${room.code} has ${n} cards (expected ${expected}) after: ${context}`);
    return false;
  }
  return true;
}

function pushGameViews(room) {
  room.lastActivity = Date.now();
  const g = room.game;
  if (g) {
    room.seats.forEach((s) => {
      if (s.isBot || !s.sid) return;
      // Find this seat's player by token (robust against index drift), else by position.
      let pIdx = s.token ? g.players.findIndex((p) => p.token === s.token) : -1;
      if (pIdx < 0) pIdx = room.seats.indexOf(s);
      if (pIdx < 0 || pIdx >= g.players.length) return;
      // Self-heal: a seat with a live socket is, by definition, connected.
      g.players[pIdx].connected = true;
      g.players[pIdx].sid = s.sid;
      io.to(s.sid).emit("state", viewFor(g, pIdx));
    });
  }
  // Mirror meaningful game events into the chat feed as a play-by-play.
  if (g && g.announce && g.announce.seq && g.announce.seq !== room.lastChatSeq) {
    room.lastChatSeq = g.announce.seq;
    const a = g.announce;
    let line = "";
    const tgt = a.target ? ` → ${a.target}` : "";
    if (a.kind === "dealbreaker") line = `💥 ${a.actor} DEAL BREAKERS ${a.target}! ${a.impact}`;
    else if (a.kind === "justsayno") line = `🚫 ${a.actor} plays JUST SAY NO! ${a.impact}`;
    else if (a.kind === "rent") line = `💰 ${a.actor}: ${a.impact}`;
    else if (a.kind === "slydeal") line = `🕶️ ${a.actor} Sly Deals${tgt}`;
    else if (a.kind === "forceddeal") line = `🔁 ${a.actor} Forced Deals${tgt}`;
    else if (a.kind === "debtcollector") line = `💸 ${a.actor} sics a Debt Collector${tgt}`;
    else if (a.kind === "birthday") line = `🎂 It's ${a.actor}'s birthday — everyone pays!`;
    else if (a.kind === "passgo") line = `🎲 ${a.actor} hits Pass Go`;
    else if (a.kind === "house" || a.kind === "hotel") line = `🏠 ${a.actor} ${a.impact}`;
    else if (a.kind === "wild") line = `🌈 ${a.actor} plays a wild (${a.impact})`;
    else if (a.kind === "banner") line = `${a.bannerEmoji || "📣"} ${a.bannerTitle}`;
    else if (a.kind === "result") line = a.impact;
    if (line) io.to(room.code).emit("chat", { name: "📣 PLAY-BY-PLAY", text: line, ts: Date.now(), system: true });
  }
  // Announce the winner once.
  if (g && g.winner != null && room.lastWinAnnounced !== g.winner) {
    room.lastWinAnnounced = g.winner;
    io.to(room.code).emit("chat", { name: "🏆 GAME OVER", text: `${g.players[g.winner].name} wins with 3 sets!`, ts: Date.now(), system: true });
    const durSecs = room.gameStartedAt ? Math.round((Date.now() - room.gameStartedAt) / 1000) : null;
    tRecord("game_finish", { tag: g.players[g.winner].isBot ? "bot_won" : "human_won", num: durSecs });
  }
}

// Drive bot turns + auto-advance through bot-only pending steps, with small delays
// How long to pause between individual log-worthy events so humans can follow
// bot-vs-bot action (payments, steals, JSN counters, and each bot play).
const STEP_DELAY = Number(process.env.STEP_DELAY_MS) || 2000;

// Watchdog: an action chain (g.pend) should always be draining, waiting on a
// human prompt (g.inter), or gone. If one sits still with no prompt for several
// seconds, something wedged. Log it loudly for the Render logs, clear empty
// husks, and kick the pump to self-heal instead of freezing the table.
setInterval(() => {
  rooms.forEach((room) => {
    const g = room.game;
    if (!g || g.winner != null || !g.pend || g.inter) { if (g) g._pendWatch = null; return; }
    const sig = `${g.pend.type}:${(g.pend.queue || []).length}`;
    if (!g._pendWatch || g._pendWatch.sig !== sig) { g._pendWatch = { sig, since: Date.now() }; return; }
    const stalledMs = Date.now() - g._pendWatch.since;
    if (stalledMs < 8000) return;
    if (!(g.pend.queue || []).length) {
      console.warn(`[PEND-WATCHDOG] Room ${room.code}: clearing drained pend husk (${sig}) stalled ${stalledMs}ms`);
      g.pend = null;
    } else {
      console.warn(`[PEND-WATCHDOG] Room ${room.code}: pend ${sig} stalled ${stalledMs}ms with no prompt, kicking pump`);
    }
    g._pendWatch = null;
    pushGameViews(room);
    pumpBots(room);
  });
}, 4000);

function pumpBots(room) {
  const g = room.game;
  if (!g || g.winner != null) return;
  // Only one paced pump should be in flight at a time; clear any pending one so
  // a human action mid-bot-turn doesn't stack parallel timers.
  if (room.pumpTimer) { clearTimeout(room.pumpTimer); room.pumpTimer = null; }
  // Resolve a pending effect chain ONE event at a time, pausing between each so
  // the log doesn't flood. If a human decision is needed, stop and wait for it.
  if (g.pend && !g.inter) {
    const status = stepOnce(g);
    pushGameViews(room);
    if (g.winner != null) return;
    if (status === "more") {
      // more of the chain remains — schedule the next event after a visible pause
      room.pumpTimer = setTimeout(() => { if (rooms.has(room.code)) pumpBots(room); }, STEP_DELAY);
      return;
    }
    // status "wait" (human decision) or "done" — fall through
    if (g.inter) return;
  }
  if (g.inter || g.winner != null) { pushGameViews(room); return; }
  // skip any genuinely-away human whose turn it now is
  const curPlayer = g.players[g.cur];
  if (curPlayer && !curPlayer.isBot && isPlayerAway(room, g.cur) && !g.inter && !g.pend) {
    log(g, `⏭️ ${curPlayer.name} is away — turn skipped.`);
    advance(g);
    pushGameViews(room);
    room.pumpTimer = setTimeout(() => { if (rooms.has(room.code)) pumpBots(room); }, STEP_DELAY);
    return;
  }
  const cur = g.players[g.cur];
  if (cur.isBot) {
    room.pumpTimer = setTimeout(() => {
      if (!rooms.has(room.code)) return;
      if (g.winner != null || g.inter) { pushGameViews(room); return; }
      botStep(g);
      pushGameViews(room);
      pumpBots(room);
    }, STEP_DELAY);
  }
}

// A human player is "away" only if we can positively confirm they're disconnected:
// the matching seat (by token) has no live socket AND the game player is flagged
// disconnected. If anything is ambiguous, treat them as PRESENT (never skip).
function isPlayerAway(room, playerIdx) {
  const pl = room.game.players[playerIdx];
  if (!pl || pl.isBot) return false;
  // Find the seat that owns this player, preferring a token match.
  let seat = null;
  if (pl.token) seat = room.seats.find((s) => s.token === pl.token);
  if (!seat) seat = room.seats[playerIdx]; // fallback to positional
  // Present if EITHER the seat has a live socket OR the player isn't flagged disconnected.
  const seatLive = !!(seat && seat.sid);
  const flaggedConnected = pl.connected !== false;
  if (seatLive || flaggedConnected) return false;
  return true;
}

function seatIndexBySid(room, sid) {
  return room.seats.findIndex((s) => s.sid === sid && !s.isBot);
}
function isCurrentPlayer(room, sid) {
  const g = room.game;
  return g && g.players[g.cur] && room.seats[g.cur]?.sid === sid && !g.players[g.cur].isBot;
}

io.on("connection", (socket) => {
  socket.data.code = null;

  socket.on("createRoom", ({ name, password }, cb) => {
    let code = code4();
    while (rooms.has(code)) code = code4();
    const token = makeToken();
    const pw = (password || "").toString().slice(0, 24).trim();
    const room = {
      code, hostSid: socket.id, started: false,
      password: pw || null,
      seats: [{ name: (name || "Host").slice(0, 16), isBot: false, sid: socket.id, ready: true, token }],
      game: null,
      lastActivity: Date.now(),
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.code = code;
    socket.data.token = token;
    tRecord("room_create", { tag: pw ? "private" : "open" });
    cb?.({ ok: true, code, token });
    broadcastLobby(room);
  });

  socket.on("joinRoom", ({ code, name, password }, cb) => {
    code = (code || "").toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.started) return cb?.({ ok: false, error: "That game already started." });
    if (room.password) {
      const given = (password || "").toString().trim();
      if (given !== room.password) return cb?.({ ok: false, error: "Wrong password.", needPassword: true });
    }
    const humanSeats = room.seats.filter((s) => !s.isBot).length;
    if (humanSeats >= 5) return cb?.({ ok: false, error: "Room is full (5 players max)." });
    const token = makeToken();
    room.seats.push({ name: (name || "Player").slice(0, 16), isBot: false, sid: socket.id, ready: true, token });
    socket.join(code);
    socket.data.code = code;
    socket.data.token = token;
    cb?.({ ok: true, code, token });
    broadcastLobby(room);
  });

  // Lightweight check so the client knows whether to prompt for a password.
  socket.on("roomNeedsPassword", ({ code }, cb) => {
    code = (code || "").toUpperCase().trim();
    const room = rooms.get(code);
    cb?.({ exists: !!room, needPassword: !!(room && room.password), started: !!(room && room.started) });
  });

  // Rejoin an in-progress (or lobby) room after a disconnect/reload using a saved token.
  socket.on("rejoin", ({ code, token }, cb) => {
    code = (code || "").toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb?.({ ok: false, error: "Room no longer exists." });
    const seat = room.seats.find((s) => s.token === token && !s.isBot);
    if (!seat) return cb?.({ ok: false, error: "Seat not found — it may have expired." });
    // re-bind this socket to the existing seat
    if (seat.disconnectTimer) { clearTimeout(seat.disconnectTimer); seat.disconnectTimer = null; }
    seat.disconnectedAt = null;
    seat.sid = socket.id;
    socket.join(code);
    socket.data.code = code;
    socket.data.token = token;
    // if this player was the host, restore host pointer
    if (seat.wasHost) { room.hostSid = socket.id; seat.wasHost = false; }
    if (room.hostSid == null) room.hostSid = socket.id;
    if (room.game) {
      const pl = room.game.players.find((p) => p.token === token);
      if (pl) { pl.connected = true; pl.sid = socket.id; }
    }
    cb?.({ ok: true, code, started: room.started });
    if (room.started && room.game) {
      const idx = room.seats.indexOf(seat);
      io.to(socket.id).emit("state", viewFor(room.game, idx));
      io.to(room.code).emit("chat", { name: "📣 PLAY-BY-PLAY", text: `🔌 ${seat.name} reconnected`, ts: Date.now(), system: true });
      pushGameViews(room); // refresh everyone so they see the seat is back
    } else {
      broadcastLobby(room);
    }
  });

  socket.on("addBot", (_, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || room.started) return;
    if (socket.id !== room.hostSid) return cb?.({ ok: false, error: "Only the host can add bots." });
    if (room.seats.length >= 5) return cb?.({ ok: false, error: "5 seats max." });
    room.seats.push({ name: "Bot", isBot: true, sid: null, ready: true });
    broadcastLobby(room);
    cb?.({ ok: true });
  });

  // (Bot difficulty removed — all bots play at Genius level.)

  socket.on("setAdultMode", ({ on }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || room.started) return cb?.({ ok: false });
    if (socket.id !== room.hostSid) return cb?.({ ok: false, error: "Only the host can change this." });
    room.adultMode = !!on;
    broadcastLobby(room);
    cb?.({ ok: true });
  });

  socket.on("setRuleset", ({ ruleset }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || room.started) return cb?.({ ok: false });
    if (socket.id !== room.hostSid) return cb?.({ ok: false, error: "Only the host can change this." });
    room.ruleset = ruleset === "nomercy" ? "nomercy" : "classic";
    broadcastLobby(room);
    cb?.({ ok: true });
  });

  socket.on("removeSeat", ({ index }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || room.started) return;
    if (socket.id !== room.hostSid) return cb?.({ ok: false, error: "Only the host can remove seats." });
    const seat = room.seats[index];
    if (!seat) return;
    if (seat.sid === room.hostSid) return cb?.({ ok: false, error: "Host can't remove themselves." });
    if (seat.sid) io.to(seat.sid).emit("kicked");
    room.seats.splice(index, 1);
    broadcastLobby(room);
    cb?.({ ok: true });
  });

  socket.on("startGame", (_, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room) return;
    if (socket.id !== room.hostSid) return cb?.({ ok: false, error: "Only the host can start." });
    if (room.seats.length < 2) return cb?.({ ok: false, error: "Need at least 2 players." });
    room.game = createGame(room.seats.map((s) => ({ name: s.name, isBot: s.isBot, sid: s.sid })), { botLevel: room.botLevel || "medium", adultMode: !!room.adultMode, ruleset: room.ruleset || "classic" });
    // map seat sids + tokens onto player order (createGame preserves order)
    room.seats.forEach((s, i) => { room.game.players[i].sid = s.sid; room.game.players[i].token = s.token || null; });
    room.started = true;
    room.gameStartedAt = Date.now();
    const humans = room.seats.filter((s) => !s.isBot).length;
    const bots = room.seats.filter((s) => s.isBot).length;
    tRecord("game_start", { tag: "genius", num: room.seats.length });
    tRecord("game_players", { tag: "humans", num: humans });
    tRecord("game_players", { tag: "bots", num: bots });
    if (room.adultMode) tRecord("adult_on", {});
    io.to(room.code).emit("started");
    pushGameViews(room);
    pumpBots(room);
    cb?.({ ok: true });
  });

  // Rematch: host restarts the same room (same seats) with a fresh deck after a game.
  socket.on("rematch", (_, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    if (socket.id !== room.hostSid) return cb?.({ ok: false, error: "Only the host can start a rematch." });
    if (room.game.winner == null) return cb?.({ ok: false, error: "Finish this game first." });
    if (room.seats.length < 2) return cb?.({ ok: false, error: "Need at least 2 players." });
    room.game = createGame(room.seats.map((s) => ({ name: s.name, isBot: s.isBot, sid: s.sid })), { botLevel: room.botLevel || "medium", adultMode: !!room.adultMode, ruleset: room.ruleset || "classic" });
    room.seats.forEach((s, i) => { room.game.players[i].sid = s.sid; room.game.players[i].token = s.token || null; });
    room.lastWinAnnounced = undefined;
    room.gameStartedAt = Date.now();
    tRecord("rematch", { tag: "genius" });
    tRecord("game_start", { tag: "genius", num: room.seats.length });
    const rh = room.seats.filter((s) => !s.isBot).length, rb = room.seats.filter((s) => s.isBot).length;
    tRecord("game_players", { tag: "humans", num: rh });
    tRecord("game_players", { tag: "bots", num: rb });
    if (room.adultMode) tRecord("adult_on", {});
    io.to(room.code).emit("started");
    io.to(room.code).emit("chat", { name: "📣 PLAY-BY-PLAY", text: "🔄 New game — good luck!", ts: Date.now(), system: true });
    pushGameViews(room);
    pumpBots(room);
    cb?.({ ok: true });
  });
  function withTurn(handler) {
    return (payload, cb) => {
      const room = rooms.get(socket.data.code);
      if (!room || !room.game) return;
      const g = room.game;
      if (g.winner != null) return;
      if (!isCurrentPlayer(room, socket.id)) return cb?.({ ok: false, error: "Not your turn." });
      if (g.inter) return cb?.({ ok: false, error: "Resolve the current prompt first." });
      const ret = handler(room, g, g.cur, payload || {});
      if (ret && ret.softError) return cb?.({ ok: false, error: ret.softError });
      checkWin(g);
      verifyCardCount(room, `action by player ${g.cur}`);
      pushGameViews(room);
      pumpBots(room);
      cb?.({ ok: true });
    };
  }

  // Validation helpers: reject malformed payloads rather than letting them index
  // into undefined and corrupt state.
  const validIdx = (g, i) => Number.isInteger(i) && i >= 0 && i < g.players.length;
  const validColor = (c) => typeof c === "string" && ORDER.includes(c);
  const validCardId = (id) => Number.isInteger(id) && id > 0;

  socket.on("playCard", withTurn((room, g, me, { cardId, as }) => {
    if (g.plays <= 0) return;
    const p = g.players[me];
    const card = p.hand.find((x) => x.id === cardId);
    if (!card) return;

    if (card.kind === "money") { removeHand(p, cardId); p.bank.push(card); g.plays--; g.lastBank = { seat: me, cardId, plays: g.plays }; log(g, `${p.name} banks $${card.value}M.`); return; }
    if (card.kind === "prop") { removeHand(p, cardId); placeProp(p, card, g, me); g.plays--; g.lastBank = null; log(g, `${p.name} plays ${cardLabel(card)}.`); return; }
    if (card.kind === "wild") {
      const col = (card.colors === "all" ? ORDER : card.colors).includes(as) ? as : (card.colors === "all" ? "pink" : card.colors[0]);
      removeHand(p, cardId); card.color = col; placeProp(p, card, g, me); g.plays--; g.lastBank = null;
      if (card.colors === "all") {
        // Rainbow wild transparency: the whole table gets told, loudly. It can be
        // targeted by Sly Deal, Forced Deal, Super Sly, or a Deal Breaker on that set.
        log(g, `🌈 ${p.name} plays a RAINBOW WILD as ${SETS[col].label}!`);
        announce(g, { kind: "rainbowwild", actor: me, impact: `🌈 Rainbow Wild → ${SETS[col].label}!`, big: true });
      } else {
        log(g, `${p.name} plays a wild as ${SETS[col].label}.`);
        announce(g, { kind: "wild", actor: me, impact: `Wild → ${SETS[col].label}` });
      }
      return;
    }
    // Rent or action card banked as money (any non-property card with a value).
    if (as === "bank") {
      const label = card.kind === "action" ? ACT[card.action].name : (card.kind === "rent" ? "Rent" : "card");
      removeHand(p, cardId); p.bank.push(card); g.plays--; g.lastBank = { seat: me, cardId, plays: g.plays }; log(g, `${p.name} banks ${label} ($${card.value}M).`); return;
    }
  }));

  socket.on("playAction", withTurn((room, g, me, payload) => {
    if (g.plays <= 0) return;
    const p = g.players[me];
    const { cardId, action } = payload;
    const card = p.hand.find((x) => x.id === cardId && x.action === action);
    if (!card) return;
    g.lastBank = null;
    const others = g.players.map((_, x) => x).filter((x) => x !== me);

    if (action === "passgo") { removeHand(p, cardId); g.discard.push(card); draw(g, me, 2); g.plays--; log(g, `${p.name} plays Pass Go.`); announce(g, { kind: "passgo", actor: me, impact: "Draws 2 cards" }); return; }
    if (action === "passgogogo") {
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      const before = p.hand.length; const need = Math.max(0, 7 - before);
      if (need > 0) draw(g, me, need);
      log(g, `${p.name} plays Pass Go, Go, Go! — draws up to 7.`);
      announce(g, { kind: "passgogogo", actor: me, impact: `Draws to 7 cards` });
      return;
    }
    if (action === "yoink") {
      const t = payload.target;
      if (!validIdx(g, t) || !others.includes(t)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `${p.name} plays Yoink! on ${g.players[t].name} — $10M owed.`);
      announce(g, { kind: "yoink", actor: me, target: t, impact: "$10M please!" });
      g.pend = { type: "debt", src: me, amount: 10, queue: [t] }; stepOnce(g); return;
    }
    if (action === "birthday") { removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `🎂 ${p.name} declares a birthday!`); announce(g, { kind: "birthday", actor: me, impact: "Everyone pays $2M!" }); g.pend = { type: "birthday", src: me, amount: 2, queue: others }; stepOnce(g); return; }
    if (action === "debtcollector") {
      const t = payload.target;
      if (!validIdx(g, t) || !others.includes(t)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} sends a Debt Collector after ${g.players[t].name}.`); announce(g, { kind: "debtcollector", actor: me, target: t, impact: "$5M please!" }); g.pend = { type: "debt", src: me, amount: 5, queue: [t] }; stepOnce(g); return;
    }
    if (action === "dealbreaker") {
      const { target, color } = payload;
      if (!validIdx(g, target) || !validColor(color) || !others.includes(target) || !isFull(g.players[target], color)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} plays Deal Breaker on ${g.players[target].name}!`); announce(g, { kind: "dealbreaker", actor: me, target, impact: `Steals the ${SETS[color].label} set!`, big: true }); g.pend = { type: "break", src: me, queue: [target], color }; stepOnce(g); return;
    }
    if (action === "slydeal") {
      const { target, color, targetCardId } = payload;
      if (!validIdx(g, target) || !validColor(color) || !validCardId(targetCardId)) return;
      const tp = g.players[target];
      if (!others.includes(target) || isFull(tp, color)) return;
      if (!propsIn(tp, color).some((c) => c.id === targetCardId)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} plays Sly Deal on ${tp.name}.`); announce(g, { kind: "slydeal", actor: me, target, impact: "Swipes a property!" }); g.pend = { type: "sly", src: me, queue: [target], fromColor: color, cardId: targetCardId }; stepOnce(g); return;
    }
    if (action === "forceddeal") {
      const { target, theirColor, theirId, myColor, myId } = payload;
      if (!validIdx(g, target) || !validColor(theirColor) || !validColor(myColor) || !validCardId(theirId) || !validCardId(myId)) return;
      const tp = g.players[target];
      if (!others.includes(target) || isFull(tp, theirColor) || isFull(p, myColor)) return;
      if (!propsIn(tp, theirColor).some((c) => c.id === theirId)) return;
      if (!propsIn(p, myColor).some((c) => c.id === myId)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} plays Forced Deal on ${tp.name}.`); announce(g, { kind: "forceddeal", actor: me, target, impact: "Forces a swap!" }); g.pend = { type: "forced", src: me, queue: [target], theirColor, theirId, myColor, myId }; stepOnce(g); return;
    }
    if (action === "heist") {
      // Take one Bank card (highest value) from every other player. JSN-able per target.
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `${p.name} pulls a Heist on the whole table!`);
      announce(g, { kind: "heist", actor: me, impact: "Robbing every bank!", big: true });
      g.pend = { type: "heist", src: me, queue: others.filter((o) => (g.players[o].bank || []).length > 0) };
      stepOnce(g); return;
    }
    if (action === "supersly") {
      const { color } = payload;
      if (!validColor(color)) return;
      // Only valid if at least one opponent has a matching property (incl. wilds).
      const anyone = others.some((o) => (g.players[o].props[color] || []).length > 0 ||
        ORDER.some((cc) => (g.players[o].props[cc] || []).some((x) => x.kind === "wild" && (x.colors === "all" || (Array.isArray(x.colors) && x.colors.includes(color))))));
      if (!anyone) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `${p.name} plays Super Sly Deal on ${SETS[color].label}!`);
      announce(g, { kind: "supersly", actor: me, impact: `Sweeps all ${SETS[color].label}!`, big: true });
      g.pend = { type: "supersly", src: me, color, queue: others.slice() };
      stepOnce(g); return;
    }
    if (action === "unfairtrade") {
      const t = payload.target;
      if (!validIdx(g, t) || !others.includes(t)) return;
      if ((p.bank || []).length === 0) return; // need at least one bank card to play it
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `${p.name} forces an Unfair Trade with ${g.players[t].name}.`);
      announce(g, { kind: "unfairtrade", actor: me, target: t, impact: "Swapping banks!" });
      g.pend = { type: "unfairtrade", src: me, queue: [t] };
      stepOnce(g); return;
    }
    if (action === "goagain") {
      removeHand(p, cardId); g.discard.push(card);
      g.plays = 3; draw(g, me, 2);
      log(g, `🔄 ${p.name} plays Go Again — takes another turn!`);
      announce(g, { kind: "goagain", actor: me, impact: "Takes another turn!", big: true });
      return;
    }
    if (action === "marketcrash") {
      const targets = others.filter((o) => ORDER.some((col) => (g.players[o].props[col] || []).some((x) => x.kind === "prop" || x.kind === "wild")));
      if (!targets.length) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `📉 ${p.name} plays Market Crash on the whole table!`);
      announce(g, { kind: "marketcrash", actor: me, impact: "Takes a property from everyone!", big: true });
      g.pend = { type: "marketcrash", src: me, queue: targets };
      stepOnce(g); return;
    }
    if (action === "toughluck") {
      const t = payload.target;
      const cardType = ["property", "money", "action"].includes(payload.cardType) ? payload.cardType : null;
      if (!validIdx(g, t) || !others.includes(t) || !cardType) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `😤 ${p.name} calls Tough Luck on ${g.players[t].name} — naming ${cardType}.`);
      announce(g, { kind: "toughluck", actor: me, target: t, impact: `Grabbing all ${cardType} cards!` });
      g.pend = { type: "toughluck", src: me, cardType, queue: [t] };
      stepOnce(g); return;
    }
    if (action === "repossession") {
      const t = payload.target;
      if (!validIdx(g, t) || !others.includes(t)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `🚚 ${p.name} plays Repossession on ${g.players[t].name}!`);
      announce(g, { kind: "repossession", actor: me, target: t, impact: "Keep one property — lose the rest!", big: true });
      g.pend = { type: "repossession", src: me, queue: [t] };
      stepOnce(g); return;
    }
    if (action === "taxcollector") {
      const t = payload.target;
      if (!validIdx(g, t) || !others.includes(t)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `🧾 ${p.name} sends the Tax Collector after ${g.players[t].name}!`);
      announce(g, { kind: "taxcollector", actor: me, target: t, impact: "Keep one bank card — lose the rest!", big: true });
      g.pend = { type: "taxcollector", src: me, queue: [t] };
      stepOnce(g); return;
    }
    if (action === "forceddebt") {
      const t = payload.target;
      if (!validIdx(g, t) || !others.includes(t)) return;
      if ((g.players[t].debtChips || 0) <= 0) return; // no chips to take
      removeHand(p, cardId); g.discard.push(card); g.plays--;
      log(g, `${p.name} plays Forced Debt on ${g.players[t].name}.`);
      announce(g, { kind: "forceddebt", actor: me, target: t, impact: "Chained into debt!" });
      g.pend = { type: "forceddebt", src: me, queue: [t] };
      stepOnce(g); return;
    }
    if (action === "shack") {
      const { color } = payload;
      if (!validColor(color)) return;
      if (propsIn(p, color).length === 0) return;                       // must have a property there
      if (bldsIn(p, color).some((b) => b.action === "shack")) return;   // one shack per pile
      removeHand(p, cardId); p.props[color].push(card); g.plays--;
      log(g, `${p.name} adds a Shack to ${SETS[color].label} (+$5M rent).`);
      announce(g, { kind: "shack", actor: me, impact: `Shack on ${SETS[color].label} — +$5M rent` });
      return;
    }
    if (action === "house" || action === "hotel") {
      const { color } = payload;
      if (!validColor(color) || !isFull(p, color) || color === "transit" || color === "utility") return;
      const hasHouse = bldsIn(p, color).some((b) => b.action === "house");
      const hasHotel = bldsIn(p, color).some((b) => b.action === "hotel");
      if (action === "house" && hasHouse) return;
      if (action === "hotel" && (!hasHouse || hasHotel)) return;
      removeHand(p, cardId); p.props[color].push(card); g.plays--; log(g, `${p.name} adds a ${ACT[action].name} to ${SETS[color].label}.`); announce(g, { kind: action, actor: me, impact: `Boosts ${SETS[color].label} rent` }); return;
    }
  }));

  socket.on("playRent", withTurn((room, g, me, { cardId, color, target, doubles }) => {
    if (g.plays <= 0) return;
    const p = g.players[me];
    const card = p.hand.find((x) => x.id === cardId && x.kind === "rent");
    if (!card) return;
    const valid = card.colors === "all" ? ORDER : card.colors;
    if (!valid.includes(color) || propsIn(p, color).length === 0) return;
    const others = g.players.map((_, x) => x).filter((x) => x !== me);
    let dtrUsed = 0;
    const want = Math.max(0, Math.min(doubles | 0, p.hand.filter((x) => x.action === "doublerent").length, g.plays - 1));
    for (let k = 0; k < want; k++) { const d = p.hand.find((x) => x.action === "doublerent"); if (d) { removeHand(p, d.id); g.discard.push(d); dtrUsed++; } }
    const amt = rentFor(p, color) * Math.pow(2, dtrUsed);
    removeHand(p, cardId); g.discard.push(card); g.plays -= 1 + dtrUsed;
    let queue;
    if (card.colors === "all") { if (!others.includes(target)) { queue = [others[0]]; } else queue = [target]; }
    else queue = others;
    log(g, `${p.name} charges $${amt}M rent on ${SETS[color].label}${dtrUsed ? ` (×${Math.pow(2, dtrUsed)})` : ""}.`);
    announce(g, { kind: "rent", actor: me, impact: `$${amt}M rent on ${SETS[color].label}${dtrUsed ? " (DOUBLED!)" : ""}` });
    g.pend = { type: "rent", src: me, amount: amt, queue };
    stepOnce(g);
  }));

  socket.on("moveWild", withTurn((room, g, me, { cardId, fromColor, toColor }) => {
    const p = g.players[me];
    const arr = p.props[fromColor] || [];
    const card = arr.find((x) => x.id === cardId && x.kind === "wild");
    if (!card) return;
    const valid = card.colors === "all" ? ORDER : card.colors;
    if (!valid.includes(toColor)) return;
    // Guard: if the source set has buildings and moving this wild would drop it below
    // a complete set, block the move — houses/hotels can't sit on an incomplete set.
    const hasBuildings = bldsIn(p, fromColor).length > 0;
    const propsAfter = propsIn(p, fromColor).length - 1;
    if (hasBuildings && propsAfter < SETS[fromColor].size) {
      return; // silently refuse; keeps the built set intact
    }
    p.props[fromColor] = arr.filter((x) => x.id !== cardId);
    if (!p.props[fromColor].length) delete p.props[fromColor];
    card.color = toColor; placeProp(p, card, g, me);
    if (card.colors === "all") {
      log(g, `🌈 ${p.name} moves their RAINBOW WILD to ${SETS[toColor].label}!`);
      announce(g, { kind: "rainbowwild", actor: me, impact: `🌈 Rainbow Wild → ${SETS[toColor].label}!` });
    } else {
      log(g, `${p.name} moves a wild to ${SETS[toColor].label}.`);
    }
  }));

  socket.on("endTurn", withTurn((room, g, me) => {
    // Don't let a turn end while an action chain (rent queue, steal, etc.) is
    // still resolving — advancing mid-chain corrupts whose turn the effects
    // land on. The chain auto-drains in a moment; the toast explains the wait.
    if (g.pend && g.pend.queue && g.pend.queue.length) { return { softError: "One sec, the current action is still resolving." }; }
    g.pend = null; // clear any drained husk defensively
    g.lastBank = null;
    endTurn(g);
  }));

  // Undo the most recent bank — only valid while it's still your turn, nothing
  // else has happened since, and the card is still sitting in your bank.
  socket.on("undoBank", withTurn((room, g, me) => {
    const lb = g.lastBank;
    if (!lb || lb.seat !== me) return;
    const p = g.players[me];
    const idx = p.bank.findIndex((c) => c.id === lb.cardId);
    if (idx === -1) { g.lastBank = null; return; } // already gone/spent — nothing to undo
    const [card] = p.bank.splice(idx, 1);
    p.hand.push(card);
    g.plays++; // restore the play that banking consumed
    g.lastBank = null;
    const label = card.kind === "money" ? `$${card.value}M`
      : (card.kind === "action" ? ACT[card.action].name : (card.kind === "rent" ? "Rent" : "card"));
    log(g, `↩️ ${p.name} took back ${label} from the bank.`);
  }));

  /* ---- interaction responses (these can come from the non-current player) ---- */
  socket.on("respondJSN", ({ play }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "jsn") return;
    const deciderSeat = room.seats[g.inter.decider];
    if (deciderSeat?.sid !== socket.id) return cb?.({ ok: false, error: "Not your decision." });
    const dp = g.players[g.inter.decider];
    if (play) {
      const j = dp.hand.find((c) => c.action === "justsayno");
      if (j) { dp.hand = dp.hand.filter((c) => c.id !== j.id); g.discard.push(j); g.pend.jsn.cancels++; log(g, `🚫 ${dp.name} plays Just Say No!`); announce(g, { kind: "justsayno", actor: g.inter.decider, impact: g.pend.jsn.cancels >= 2 ? "COUNTERED!" : "Blocked!", big: true, chain: g.pend.jsn.cancels }); }
    } else {
      g.pend.jsn.done = true;
    }
    g.inter = null;
    stepOnce(g); checkWin(g);
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  socket.on("payDebt", ({ cardIds }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "pay") return;
    const payerSeat = room.seats[g.inter.payerIdx];
    if (payerSeat?.sid !== socket.id) return cb?.({ ok: false, error: "Not your payment." });
    const payer = g.players[g.inter.payerIdx];
    const assets = payAssets(payer);
    let picks = assets.filter((a) => (cardIds || []).includes(a.card.id));
    const total = picks.reduce((s, a) => s + a.card.value, 0);
    // must cover amount unless paying everything available
    if (total < g.inter.amount && picks.length < assets.length) return cb?.({ ok: false, error: "Select enough to cover, or everything you have." });
    const paid = picks.reduce((s, a) => s + a.card.value, 0);
    transferAssets(g, g.inter.payerIdx, g.pend.src, picks);
    log(g, `💸 ${payer.name} pays ${g.players[g.pend.src].name} $${paid}M.`);
    transfer(g, { fromIdx: g.inter.payerIdx, toIdx: g.pend.src, dir: "money", label: `$${paid}M` });
    giveDebtChipIfShort(g, g.inter.payerIdx, g.pend.src, (g.inter.amount || 0) - paid);
    g.pend.queue.shift(); g.pend.jsn = null; g.inter = null;
    checkWin(g); stepOnce(g);
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  // No Mercy: the Repossession target picks the ONE property they keep.
  // No Mercy: the Market Crash ATTACKER picks which property to take from each opponent.
  socket.on("crashPick", ({ cardId }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "crashpick") return;
    const seat = room.seats[g.inter.pickerIdx];
    if (seat?.sid !== socket.id) return cb?.({ ok: false, error: "Not your pick." });
    const ok = resolveMarketCrash(g, g.inter.targetIdx, g.inter.pickerIdx, cardId);
    if (!ok) return cb?.({ ok: false, error: "Pick one of their properties." });
    g.pend.queue.shift(); g.pend.jsn = null; g.inter = null;
    checkWin(g); stepOnce(g);
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  socket.on("repoKeep", ({ cardId }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "repokeep") return;
    const seat = room.seats[g.inter.payerIdx];
    if (seat?.sid !== socket.id) return cb?.({ ok: false, error: "Not your choice." });
    const tp = g.players[g.inter.payerIdx];
    const owns = ORDER.some((col) => (tp.props[col] || []).some((c) => c.id === cardId && (c.kind === "prop" || c.kind === "wild")));
    if (!owns) return cb?.({ ok: false, error: "Pick one of your properties." });
    resolveRepossession(g, g.inter.payerIdx, g.pend.src, cardId);
    g.pend.queue.shift(); g.pend.jsn = null; g.inter = null;
    checkWin(g); stepOnce(g);
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  // No Mercy: the Tax Collector target picks the ONE bank card they keep.
  socket.on("taxKeep", ({ cardId }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "taxkeep") return;
    const seat = room.seats[g.inter.payerIdx];
    if (seat?.sid !== socket.id) return cb?.({ ok: false, error: "Not your choice." });
    const tp = g.players[g.inter.payerIdx];
    if (!(tp.bank || []).some((c) => c.id === cardId)) return cb?.({ ok: false, error: "Pick one of your bank cards." });
    resolveTaxCollector(g, g.inter.payerIdx, g.pend.src, cardId);
    g.pend.queue.shift(); g.pend.jsn = null; g.inter = null;
    checkWin(g); stepOnce(g);
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  // No Mercy: the debtor picks one hand card to pay off a debt chip at turn start.
  socket.on("settleDebtChip", ({ cardId }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "debtchip") return;
    const seat = room.seats[g.inter.payerIdx];
    if (seat?.sid !== socket.id) return cb?.({ ok: false, error: "Not your debt." });
    const debtor = g.players[g.inter.payerIdx];
    const card = debtor.hand.find((x) => x.id === cardId);
    if (!card) return cb?.({ ok: false, error: "Card not in hand." });
    settleOneDebtChip(g, g.inter.payerIdx, card);
    // More chips owed (and cards to pay with)? Re-prompt; otherwise release the turn.
    if ((debtor.owedChips || []).length > 0 && debtor.hand.length > 0 && g.plays > 0) {
      g.inter = { kind: "debtchip", payerIdx: g.inter.payerIdx, to: debtor.owedChips[0].to, remaining: debtor.owedChips.length };
    } else {
      g.inter = null;
    }
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  socket.on("discardDown", ({ cardIds }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.game) return;
    const g = room.game;
    if (g.inter?.kind !== "discard") return;
    if (!isCurrentPlayer(room, socket.id)) return cb?.({ ok: false, error: "Not your turn." });
    const p = g.players[g.cur];
    // Only accept IDs that are genuinely in this player's hand, de-duplicated.
    const ids = [...new Set((cardIds || []).filter((id) => Number.isInteger(id)))];
    const valid = ids.filter((id) => p.hand.some((x) => x.id === id));
    if (valid.length !== g.inter.need) return cb?.({ ok: false, error: `Discard exactly ${g.inter.need} card(s) from your hand.` });
    valid.forEach((id) => { const c = p.hand.find((x) => x.id === id); if (c) { p.hand = p.hand.filter((x) => x.id !== id); g.discard.push(c); } });
    log(g, `${p.name} discards down to 7.`);
    g.inter = null; endOfTurnAlerts(g, p); advance(g);
    pushGameViews(room); pumpBots(room);
    cb?.({ ok: true });
  });

  socket.on("chat", ({ text }) => {
    const room = rooms.get(socket.data.code);
    if (!room) return;
    let msg = (text || "").toString().slice(0, 140).trim();
    if (!msg) return;
    // light anti-spam: max ~5 messages per 4 seconds per socket
    const now = Date.now();
    socket.data.chatTimes = (socket.data.chatTimes || []).filter((t) => now - t < 4000);
    if (socket.data.chatTimes.length >= 5) return;
    socket.data.chatTimes.push(now);
    // resolve sender name from their seat (falls back gracefully)
    let name = "Player";
    const seat = room.seats.find((s) => s.sid === socket.id);
    if (seat) name = seat.name;
    io.to(room.code).emit("chat", { name, text: msg, ts: now });
    if (KNOWN_QUICK_PHRASES.has(msg)) tRecord("phrase", { tag: msg.slice(0, 40) });
  });

  // Emote: a quick reaction that pops above the sender's seat for everyone.
  const EMOTES_PG = ["😂","🔥","👑","💀","🍹","🤡","😎","😱","🎉","🫡"];
  const EMOTES_ADULT = ["🖕","🍑","🍆","💦","🥵","😈","🤬","🍌","👅","🥴"];
  socket.on("emote", ({ emote }, cb) => {
    const room = rooms.get(socket.data.code);
    if (!room || !room.started) return;
    const e = (emote || "").toString().slice(0, 8);
    const allowed = room.adultMode ? EMOTES_ADULT : EMOTES_PG;
    if (!allowed.includes(e)) return;
    const now = Date.now();
    socket.data.emoteTimes = (socket.data.emoteTimes || []).filter((t) => now - t < 3000);
    if (socket.data.emoteTimes.length >= 4) return; // anti-spam
    socket.data.emoteTimes.push(now);
    const seatIdx = room.seats.findIndex((s) => s.sid === socket.id && !s.isBot);
    if (seatIdx < 0) return;
    io.to(room.code).emit("emote", { seat: seatIdx, emote: e, ts: now });
    tRecord("emote", { tag: e });
    cb?.({ ok: true });
  });

  socket.on("leaveRoom", () => handleLeave(socket));
  socket.on("disconnect", () => handleLeave(socket));
});

function handleLeave(socket) {
  const code = socket.data.code;
  if (!code) return;
  const room = rooms.get(code);
  if (!room) return;

  if (!room.started) {
    // Lobby: remove their seat entirely (no game in progress to preserve).
    const idx = room.seats.findIndex((s) => s.sid === socket.id);
    if (idx >= 0) room.seats.splice(idx, 1);
    if (socket.id === room.hostSid) {
      const nextHuman = room.seats.find((s) => !s.isBot && s.sid);
      if (nextHuman) { room.hostSid = nextHuman.sid; }
      else { rooms.delete(code); return; }
    }
    if (room.seats.filter((s) => !s.isBot).length === 0) { rooms.delete(code); return; }
    broadcastLobby(room);
  } else {
    // Mid-game: keep the seat alive for a grace period so they can rejoin.
    const seat = room.seats.find((s) => s.sid === socket.id);
    if (!seat) return;
    const wasHost = socket.id === room.hostSid;
    seat.sid = null;
    seat.disconnectedAt = Date.now();
    if (wasHost) seat.wasHost = true;
    const g = room.game;
    const pl = g.players.find((p) => p.token === seat.token);
    if (pl) { pl.connected = false; pl.sid = null; }

    // hand off host pointer to any still-connected human, temporarily
    if (wasHost) {
      const alt = room.seats.find((s) => !s.isBot && s.sid);
      room.hostSid = alt ? alt.sid : null;
    }

    io.to(room.code).emit("chat", { name: "📣 PLAY-BY-PLAY", text: `🔌 ${seat.name} lost connection…`, ts: Date.now(), system: true });
    pushGameViews(room);
    maybeAutoSkip(room);

    // Grace period: only start a timer if one isn't already running (guards against
    // rapid disconnect/reconnect churn restarting the clock or stacking timers).
    if (!seat.disconnectTimer) {
      seat.disconnectTimer = setTimeout(() => {
        seat.disconnectTimer = null;
        if (seat.sid) return; // they came back
        io.to(room.code).emit("chat", { name: "📣 PLAY-BY-PLAY", text: `👋 ${seat.name} left the game`, ts: Date.now(), system: true });
        if (room.seats.every((s) => s.isBot || !s.sid)) { rooms.delete(room.code); return; }
        maybeAutoSkip(room);
        pushGameViews(room);
      }, 150000); // 2.5 minutes
    }
  }
}

// If it's a disconnected player's turn, skip it so the game keeps moving.
function maybeAutoSkip(room) {
  const g = room.game;
  if (!g || g.winner != null) return;
  let guard = 0;
  // skip while the current player is genuinely disconnected and no prompt is pending
  while (guard++ < (g.players.length + 1)) {
    const cur = g.players[g.cur];
    if (!cur || cur.isBot) break;
    if (!isPlayerAway(room, g.cur)) break;
    if (g.inter || g.pend) break; // don't bulldoze an active interaction
    log(g, `⏭️ ${cur.name} is away — turn skipped.`);
    advance(g);
    pushGameViews(room);
    pumpBots(room);
    if (g.inter) break;
  }
}

app.get("/healthz", (_, res) => res.send("ok"));

// Active theme for the client (chosen by env var THEME, optional date schedule,
// else "default"). The client fetches this on load and applies it globally, so
// everyone in every game sees the same look. Cache-bust so theme changes land fast.
app.get("/theme.json", (_, res) => {
  res.set("Cache-Control", "no-store");
  res.json(activeTheme());
});

// Telemetry report — protected by a secret key in the query string.
// Open https://your-url/report?key=YOURKEY to view aggregate stats.
// Set REPORT_KEY in the environment; if unset, the page is disabled.
app.get("/report", async (req, res) => {
  const key = process.env.REPORT_KEY;
  if (!key) return res.status(404).send("Report not configured.");
  if (req.query.key !== key) return res.status(403).send("Forbidden.");
  if (!tEnabled()) return res.send("<h2>Telemetry is off</h2><p>DATABASE_URL is not set, so no stats are being collected yet.</p>");
  try {
    const r = await buildReport();
    res.set("Content-Type", "text/html").send(renderReportHTML(r));
  } catch (e) {
    res.status(500).send("Error building report: " + e.message);
  }
});
// JSON variant for programmatic access.
app.get("/report.json", async (req, res) => {
  const key = process.env.REPORT_KEY;
  if (!key || req.query.key !== key) return res.status(403).json({ error: "forbidden" });
  if (!tEnabled()) return res.json({ enabled: false });
  try { res.json(await buildReport()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

function renderReportHTML(r) {
  const fmtSecs = (s) => s ? `${Math.floor(s / 60)}m ${s % 60}s` : "—";
  const rows = (arr, label) => arr && arr.length
    ? arr.map((x) => `<tr><td>${esc(x.item || x.level)}</td><td style="text-align:right">${x.c}</td></tr>`).join("")
    : `<tr><td colspan="2" style="color:#888">No ${label} yet</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Pompano Deal — Stats</title><style>
    body{font-family:system-ui,sans-serif;background:#0c2b2f;color:#e8f0ef;margin:0;padding:24px;max-width:760px;margin:0 auto}
    h1{color:#00d8c8;font-size:24px} h2{color:#ffd84d;font-size:16px;margin-top:26px;border-bottom:1px solid #1f5a60;padding-bottom:4px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:10px}
    .card{background:#0f3339;border:1px solid #1f5a60;border-radius:12px;padding:14px}
    .big{font-size:28px;font-weight:700;color:#fff} .lbl{font-size:12px;color:#9fc2bd;text-transform:uppercase;letter-spacing:1px}
    table{width:100%;border-collapse:collapse;margin-top:8px} td{padding:5px 8px;border-bottom:1px solid #143337}
    .muted{color:#7fa8a2;font-size:12px}
  </style></head><body>
    <h1>🏖️ Pompano Deal — Stats</h1>
    <p class="muted">Generated ${esc(r.generatedAt)} · lifetime totals persist across restarts</p>

    <h2>Games</h2>
    <div class="grid">
      <div class="card"><div class="lbl">Started today</div><div class="big">${r.games.startedToday}</div></div>
      <div class="card"><div class="lbl">Started (7d)</div><div class="big">${r.games.started7d}</div></div>
      <div class="card"><div class="lbl">Started all-time</div><div class="big">${r.games.startedAll}</div></div>
      <div class="card"><div class="lbl">Finished all-time</div><div class="big">${r.games.finishedAll}</div></div>
    </div>

    <h2>Players (all-time)</h2>
    <div class="grid">
      <div class="card"><div class="lbl">Human seats</div><div class="big">${r.players.humansAll}</div></div>
      <div class="card"><div class="lbl">Bot seats</div><div class="big">${r.players.botsAll}</div></div>
      <div class="card"><div class="lbl">Peak concurrent (today)</div><div class="big">${r.peakConcurrent.today}</div></div>
      <div class="card"><div class="lbl">Peak concurrent (all)</div><div class="big">${r.peakConcurrent.allTime}</div></div>
    </div>

    <h2>Game feel</h2>
    <div class="grid">
      <div class="card"><div class="lbl">Avg length (7d)</div><div class="big">${fmtSecs(r.avgGameSeconds.last7d)}</div></div>
      <div class="card"><div class="lbl">Avg length (all)</div><div class="big">${fmtSecs(r.avgGameSeconds.all)}</div></div>
      <div class="card"><div class="lbl">Rematches</div><div class="big">${r.rematches}</div></div>
      <div class="card"><div class="lbl">Adult-mode games</div><div class="big">${r.adultModeGames}</div></div>
    </div>

    <h2>Bot difficulty mix</h2>
    <table>${rows(r.botDifficultyMix, "games")}</table>

    <h2>Top emotes</h2>
    <table>${rows(r.topEmotes, "emotes")}</table>

    <h2>Top quick-phrases</h2>
    <table>${rows(r.topPhrases, "phrases")}</table>
  </body></html>`;
}
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

// Periodic sweep: reap stale rooms so the in-memory Map doesn't grow unbounded.
// - Lobbies idle > 30 min, or finished games idle > 15 min, or rooms with no
//   connected humans idle > 5 min, get deleted (and their timers cleared).
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const idle = now - (room.lastActivity || 0);
    const noHumans = room.seats.every((s) => s.isBot || !s.sid);
    const finished = room.game && room.game.winner != null;
    let drop = false;
    if (noHumans && idle > 5 * 60 * 1000) drop = true;
    else if (!room.started && idle > 30 * 60 * 1000) drop = true;
    else if (finished && idle > 15 * 60 * 1000) drop = true;
    else if (idle > 60 * 60 * 1000) drop = true; // hard cap: 1h idle
    if (drop) {
      room.seats.forEach((s) => { if (s.disconnectTimer) clearTimeout(s.disconnectTimer); });
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000); // every 5 minutes

// Sample concurrent connected humans every 2 minutes for the peak metric.
setInterval(() => {
  let humans = 0;
  for (const [, room] of rooms) humans += room.seats.filter((s) => !s.isBot && s.sid).length;
  if (humans > 0) tRecord("concurrent", { num: humans });
}, 2 * 60 * 1000);

httpServer.listen(PORT, () => {
  console.log(`Pompano Deal server running on port ${PORT}`);
  console.log(`[themes] active theme: ${activeThemeId()}`);
  initTelemetry();
});
