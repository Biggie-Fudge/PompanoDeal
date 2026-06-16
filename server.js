// server.js — Pompano Deal online multiplayer server
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { customAlphabet } from "nanoid";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import {
  createGame, viewFor, step, endTurn, advance, botStep, checkWin,
  removeHand, placeProp, draw, log, announce, rentFor, propsIn, isFull, fullColors,
  bldsIn, payAssets, transferAssets, bankTotal, SETS, ORDER, ACT,
} from "./engine.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: "*" } });

app.use(express.static(join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const code4 = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 4); // no confusing chars

/* rooms: code -> { code, hostSid, seats:[{name,isBot,sid,ready}], game, started } */
const rooms = new Map();

function roomPublic(room) {
  return {
    code: room.code,
    started: room.started,
    hostSid: room.hostSid,
    seats: room.seats.map((s) => ({ name: s.name, isBot: s.isBot, connected: !!s.sid || s.isBot, ready: s.ready })),
  };
}
function broadcastLobby(room) {
  io.to(room.code).emit("lobby", roomPublic(room));
}
function pushGameViews(room) {
  const g = room.game;
  room.seats.forEach((s, idx) => {
    if (s.sid && !s.isBot) io.to(s.sid).emit("state", viewFor(g, idx));
  });
}

// Drive bot turns + auto-advance through bot-only pending steps, with small delays
function pumpBots(room) {
  const g = room.game;
  if (!g || g.winner != null) return;
  // resolve any pending effect chain first (handles bot JSN / bot payments)
  if (g.pend && !g.inter) { step(g); pushGameViews(room); }
  if (g.inter || g.winner != null) { pushGameViews(room); return; }
  const cur = g.players[g.cur];
  if (cur.isBot) {
    setTimeout(() => {
      if (!rooms.has(room.code)) return;
      if (g.winner != null || g.inter) { pushGameViews(room); return; }
      botStep(g);
      pushGameViews(room);
      pumpBots(room);
    }, 900);
  }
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

  socket.on("createRoom", ({ name }, cb) => {
    let code = code4();
    while (rooms.has(code)) code = code4();
    const room = {
      code, hostSid: socket.id, started: false,
      seats: [{ name: (name || "Host").slice(0, 16), isBot: false, sid: socket.id, ready: true }],
      game: null,
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.code = code;
    cb?.({ ok: true, code });
    broadcastLobby(room);
  });

  socket.on("joinRoom", ({ code, name }, cb) => {
    code = (code || "").toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.started) return cb?.({ ok: false, error: "That game already started." });
    const humanSeats = room.seats.filter((s) => !s.isBot).length;
    if (humanSeats >= 5) return cb?.({ ok: false, error: "Room is full (5 players max)." });
    room.seats.push({ name: (name || "Player").slice(0, 16), isBot: false, sid: socket.id, ready: true });
    socket.join(code);
    socket.data.code = code;
    cb?.({ ok: true, code });
    broadcastLobby(room);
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
    room.game = createGame(room.seats.map((s) => ({ name: s.name, isBot: s.isBot, sid: s.sid })));
    // map seat sids onto player order (createGame preserves order)
    room.seats.forEach((s, i) => { room.game.players[i].sid = s.sid; });
    room.started = true;
    io.to(room.code).emit("started");
    pushGameViews(room);
    pumpBots(room);
    cb?.({ ok: true });
  });

  /* ---------------- gameplay actions (all server-validated) ---------------- */
  function withTurn(handler) {
    return (payload, cb) => {
      const room = rooms.get(socket.data.code);
      if (!room || !room.game) return;
      const g = room.game;
      if (g.winner != null) return;
      if (!isCurrentPlayer(room, socket.id)) return cb?.({ ok: false, error: "Not your turn." });
      if (g.inter) return cb?.({ ok: false, error: "Resolve the current prompt first." });
      handler(room, g, g.cur, payload || {});
      checkWin(g);
      pushGameViews(room);
      pumpBots(room);
      cb?.({ ok: true });
    };
  }

  socket.on("playCard", withTurn((room, g, me, { cardId, as }) => {
    if (g.plays <= 0) return;
    const p = g.players[me];
    const card = p.hand.find((x) => x.id === cardId);
    if (!card) return;

    if (card.kind === "money") { removeHand(p, cardId); p.bank.push(card); g.plays--; log(g, `${p.name} banks $${card.value}M.`); return; }
    if (card.kind === "prop") { removeHand(p, cardId); placeProp(p, card); g.plays--; log(g, `${p.name} plays ${card.name}.`); return; }
    if (card.kind === "wild") {
      const col = (card.colors === "all" ? ORDER : card.colors).includes(as) ? as : (card.colors === "all" ? "pink" : card.colors[0]);
      removeHand(p, cardId); card.color = col; placeProp(p, card); g.plays--; log(g, `${p.name} plays a wild as ${SETS[col].label}.`); return;
    }
    // action card banked as money
    if (as === "bank") { removeHand(p, cardId); p.bank.push(card); g.plays--; log(g, `${p.name} banks ${ACT[card.action].name} ($${card.value}M).`); return; }
  }));

  socket.on("playAction", withTurn((room, g, me, payload) => {
    if (g.plays <= 0) return;
    const p = g.players[me];
    const { cardId, action } = payload;
    const card = p.hand.find((x) => x.id === cardId && x.action === action);
    if (!card) return;
    const others = g.players.map((_, x) => x).filter((x) => x !== me);

    if (action === "passgo") { removeHand(p, cardId); g.discard.push(card); draw(g, me, 2); g.plays--; log(g, `${p.name} plays Pass Go.`); announce(g, { kind: "passgo", actor: me, impact: "Draws 2 cards" }); return; }
    if (action === "birthday") { removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `🎂 ${p.name} declares a birthday!`); announce(g, { kind: "birthday", actor: me, impact: "Everyone pays $2M!" }); g.pend = { type: "birthday", src: me, amount: 2, queue: others }; step(g); return; }
    if (action === "debtcollector") {
      const t = payload.target;
      if (!others.includes(t)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} sends a Debt Collector after ${g.players[t].name}.`); announce(g, { kind: "debtcollector", actor: me, target: t, impact: "$5M please!" }); g.pend = { type: "debt", src: me, amount: 5, queue: [t] }; step(g); return;
    }
    if (action === "dealbreaker") {
      const { target, color } = payload;
      if (!others.includes(target) || !isFull(g.players[target], color)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} plays Deal Breaker on ${g.players[target].name}!`); announce(g, { kind: "dealbreaker", actor: me, target, impact: `Steals the ${SETS[color].label} set!`, big: true }); g.pend = { type: "break", src: me, queue: [target], color }; step(g); return;
    }
    if (action === "slydeal") {
      const { target, color, targetCardId } = payload;
      const tp = g.players[target];
      if (!others.includes(target) || isFull(tp, color)) return;
      if (!propsIn(tp, color).some((c) => c.id === targetCardId)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} plays Sly Deal on ${tp.name}.`); announce(g, { kind: "slydeal", actor: me, target, impact: "Swipes a property!" }); g.pend = { type: "sly", src: me, queue: [target], fromColor: color, cardId: targetCardId }; step(g); return;
    }
    if (action === "forceddeal") {
      const { target, theirColor, theirId, myColor, myId } = payload;
      const tp = g.players[target];
      if (!others.includes(target) || isFull(tp, theirColor) || isFull(p, myColor)) return;
      if (!propsIn(tp, theirColor).some((c) => c.id === theirId)) return;
      if (!propsIn(p, myColor).some((c) => c.id === myId)) return;
      removeHand(p, cardId); g.discard.push(card); g.plays--; log(g, `${p.name} plays Forced Deal on ${tp.name}.`); announce(g, { kind: "forceddeal", actor: me, target, impact: "Forces a swap!" }); g.pend = { type: "forced", src: me, queue: [target], theirColor, theirId, myColor, myId }; step(g); return;
    }
    if (action === "house" || action === "hotel") {
      const { color } = payload;
      if (!isFull(p, color) || color === "transit" || color === "utility") return;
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
    step(g);
  }));

  socket.on("moveWild", withTurn((room, g, me, { cardId, fromColor, toColor }) => {
    const p = g.players[me];
    const arr = p.props[fromColor] || [];
    const card = arr.find((x) => x.id === cardId && x.kind === "wild");
    if (!card) return;
    const valid = card.colors === "all" ? ORDER : card.colors;
    if (!valid.includes(toColor)) return;
    p.props[fromColor] = arr.filter((x) => x.id !== cardId);
    if (!p.props[fromColor].length) delete p.props[fromColor];
    card.color = toColor; placeProp(p, card);
    log(g, `${p.name} moves a wild to ${SETS[toColor].label}.`);
  }));

  socket.on("endTurn", withTurn((room, g, me) => {
    endTurn(g);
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
      if (j) { dp.hand = dp.hand.filter((c) => c.id !== j.id); g.discard.push(j); g.pend.jsn.cancels++; log(g, `🚫 ${dp.name} plays Just Say No!`); announce(g, { kind: "justsayno", actor: g.inter.decider, impact: "Blocked!", big: true }); }
    } else {
      g.pend.jsn.done = true;
    }
    g.inter = null;
    step(g); checkWin(g);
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
    g.pend.queue.shift(); g.pend.jsn = null; g.inter = null;
    checkWin(g); step(g);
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
    if ((cardIds || []).length !== g.inter.need) return cb?.({ ok: false, error: `Discard exactly ${g.inter.need}.` });
    cardIds.forEach((id) => { const c = p.hand.find((x) => x.id === id); if (c) { p.hand = p.hand.filter((x) => x.id !== id); g.discard.push(c); } });
    log(g, `${p.name} discards down to 7.`);
    g.inter = null; advance(g);
    pushGameViews(room); pumpBots(room);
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
    // remove their seat from the lobby
    const idx = room.seats.findIndex((s) => s.sid === socket.id);
    if (idx >= 0) room.seats.splice(idx, 1);
    if (socket.id === room.hostSid) {
      // promote next human, or close room
      const nextHuman = room.seats.find((s) => !s.isBot && s.sid);
      if (nextHuman) { room.hostSid = nextHuman.sid; }
      else { rooms.delete(code); return; }
    }
    if (room.seats.filter((s) => !s.isBot).length === 0) { rooms.delete(code); return; }
    broadcastLobby(room);
  } else {
    // mid-game: mark disconnected; their turns auto-skip via a simple flag
    const seat = room.seats.find((s) => s.sid === socket.id);
    if (seat) { seat.sid = null; }
    const g = room.game;
    const pl = g.players.find((p) => p.sid === socket.id);
    if (pl) { pl.connected = false; pl.sid = null; }
    // if everyone human left, drop the room
    if (room.seats.every((s) => s.isBot || !s.sid)) { rooms.delete(code); return; }
    pushGameViews(room);
  }
}

app.get("/healthz", (_, res) => res.send("ok"));

httpServer.listen(PORT, () => {
  console.log(`Pompano Deal server running on port ${PORT}`);
});
