// engine.js — authoritative Pompano Deal game engine (server-side)
// Ported from the proven client ruleset. The server owns all state.

export const SETS = {
  brown:     { label: "Brown",      size: 2, rent: [1, 2],       hex: "#b07030", cost: 1, names: ["Briny Pub", "Vega Lounge"] },
  lightblue: { label: "Light Blue", size: 3, rent: [1, 2, 3],    hex: "#4fc6f0", cost: 1, names: ["Jets Pizza", "Peter's Pizza", "Dandee Donuts"] },
  pink:      { label: "Pink",       size: 3, rent: [1, 2, 4],    hex: "#f566b4", cost: 2, names: ["Gallupis", "Cafe Max", "Flanigans"] },
  orange:    { label: "Orange",     size: 3, rent: [1, 3, 5],    hex: "#ff8c2e", cost: 2, names: ["Oceanic", "Beach House", "Lucky Fish"] },
  red:       { label: "Red",        size: 3, rent: [2, 3, 6],    hex: "#f04438", cost: 3, names: ["Bellissima", "Lone Star", "Maverick"] },
  yellow:    { label: "Yellow",     size: 3, rent: [2, 4, 6],    hex: "#ffd02e", cost: 3, names: ["Lola's", "Martoni's", "Rainbow Palace"] },
  green:     { label: "Green",      size: 3, rent: [2, 4, 7],    hex: "#3fbf5a", cost: 4, names: ["Haulover Beach", "Deerfield Beach", "Pompano Beach"] },
  darkblue:  { label: "Dark Blue",  size: 2, rent: [3, 8],       hex: "#3a63d8", cost: 4, names: ["Cheetah's", "Peppermint Hippo"] },
  transit:   { label: "Railroad",   size: 4, rent: [1, 2, 3, 4], hex: "#5d7490", cost: 2, names: ["Brightline", "Tri-Rail", "Sun Rail", "Uber Brown"] },
  utility:   { label: "Utility",    size: 2, rent: [1, 2],       hex: "#9cab3c", cost: 2, names: ["SeaTow", "TowBoatUS"] },
};
export const ORDER = ["brown", "lightblue", "pink", "orange", "red", "yellow", "green", "darkblue", "transit", "utility"];

export const ACT = {
  dealbreaker:   { name: "Deal Breaker",     desc: "Steal a complete set from any player.", v: 5 },
  justsayno:     { name: "Just Say No",      desc: "Cancel an action played against you.", v: 4 },
  slydeal:       { name: "Sly Deal",         desc: "Steal one property (not from a complete set).", v: 3 },
  forceddeal:    { name: "Forced Deal",      desc: "Swap a property with another player.", v: 3 },
  debtcollector: { name: "Debt Collector",   desc: "One player pays you $5M.", v: 3 },
  birthday:      { name: "It's My Birthday", desc: "All players pay you $2M.", v: 2 },
  passgo:        { name: "Pass Go",          desc: "Draw 2 extra cards.", v: 1 },
  house:         { name: "House",            desc: "Add to a complete set. +$3M rent.", v: 3 },
  hotel:         { name: "Hotel",            desc: "Add to a set with a house. +$4M rent.", v: 4 },
  doublerent:    { name: "Double The Rent",  desc: "Play with a Rent card to double it.", v: 1 },
};

export const BOT_NAMES = ["Bot Biggie Fudge", "Bot Cheeto", "Bot Smitty", "Bot Nips", "Bot Lil' Dawg", "Bot Hambino", "Bot Slushy", "Bot Dulce", "Bot Ramirez", "Bot Nantucky"];

// South Florida / 954 flavor quips, occasionally dropped into the log for vibe.
export const QUIPS = [
  "954 'til I die. 🌴",
  "Straight outta Pompano.",
  "Meet me at the Fisher Pier. 🎣",
  "This one's for the Quiet Waters crew.",
  "No cap, all sets.",
  "Brightline to the bag. 🚄",
  "Sea Tow can't save you now.",
  "Beach day, deal day. ☀️",
  "Cheetah's regulars know.",
  "Flanigans dollars only. 🍤",
  "I-95 traffic got nothing on this.",
  "Sawgrass-level moves.",
  "That's a Dania Beach special.",
  "Lock in like a Sawgrass Sunday.",
  "Hurricane season? More like winning season. 🌀",
];
export function maybeQuip(g, name) {
  if (Math.random() >= 0.12) return;
  const pool = g.adultMode ? QUIPS_ADULT : QUIPS;
  log(g, `💬 ${name}: ${pool[Math.floor(Math.random() * pool.length)]}`);
}

// Cruder trash talk for adult-mode rooms (off by default).
export const QUIPS_ADULT = [
  "Get wrecked. 🖕",
  "Pay up, scrub. 💸",
  "That's gonna leave a mark.",
  "Cry about it. 😭",
  "Skill issue, honestly.",
  "Hand it over, peasant. 👑",
  "You're trash and you know it.",
  "Booyah, eat it. 🔥",
  "Bend the knee. 🫡",
  "Womp womp. 🤡",
  "Get bodied. 💀",
  "Easy money off you. 🤑",
  "Stay mad. 😈",
  "Sit down. 🪑",
  "Absolutely cooked. 🥵",
  "Nothin' personnel, kid.",
];

let UID = 1;
const nid = () => UID++;

export function shuffle(a) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function buildDeck() {
  const d = [];
  [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]].forEach(([v, n]) => {
    for (let i = 0; i < n; i++) d.push({ id: nid(), kind: "money", value: v });
  });
  ORDER.forEach((c) =>
    SETS[c].names.forEach((name) => d.push({ id: nid(), kind: "prop", color: c, name, value: SETS[c].cost }))
  );
  const wilds = [
    [["pink", "orange"], 2, 2], [["lightblue", "brown"], 1, 1], [["lightblue", "transit"], 4, 1],
    [["darkblue", "green"], 4, 1], [["green", "transit"], 4, 1], [["red", "yellow"], 3, 2], [["utility", "transit"], 2, 1],
  ];
  wilds.forEach(([cols, v, n]) => {
    for (let i = 0; i < n; i++) d.push({ id: nid(), kind: "wild", colors: cols, value: v, color: cols[0] });
  });
  for (let i = 0; i < 2; i++) d.push({ id: nid(), kind: "wild", colors: "all", value: 0, color: null });
  [["dealbreaker", 2], ["justsayno", 3], ["slydeal", 3], ["forceddeal", 4], ["debtcollector", 3],
   ["birthday", 3], ["passgo", 10], ["house", 3], ["hotel", 3], ["doublerent", 2]].forEach(([a, n]) => {
    for (let i = 0; i < n; i++) d.push({ id: nid(), kind: "action", action: a, value: ACT[a].v });
  });
  [["pink", "orange"], ["red", "yellow"], ["green", "darkblue"], ["brown", "lightblue"], ["transit", "utility"]].forEach((cols) => {
    for (let i = 0; i < 2; i++) d.push({ id: nid(), kind: "rent", colors: cols, value: 1 });
  });
  for (let i = 0; i < 3; i++) d.push({ id: nid(), kind: "rent", colors: "all", value: 3 });
  return shuffle(d);
}

export const propsIn = (p, c) => (p.props[c] || []).filter((x) => x.kind === "prop" || x.kind === "wild");
export const bldsIn = (p, c) => (p.props[c] || []).filter((x) => x.kind === "action");
export const isFull = (p, c) => propsIn(p, c).length >= SETS[c].size;
export const fullColors = (p) => ORDER.filter((c) => isFull(p, c));
export const bankTotal = (p) => p.bank.reduce((s, c) => s + c.value, 0);

export function rentFor(p, c) {
  const n = Math.min(propsIn(p, c).length, SETS[c].size);
  if (n === 0) return 0;
  let r = SETS[c].rent[n - 1];
  bldsIn(p, c).forEach((b) => (r += b.action === "house" ? 3 : 4));
  return r;
}
export function payAssets(p) {
  const a = [];
  p.bank.forEach((c) => a.push({ card: c, loc: "bank" }));
  ORDER.forEach((col) =>
    (p.props[col] || []).forEach((c) => {
      if (!(c.kind === "wild" && c.colors === "all")) a.push({ card: c, loc: col });
    })
  );
  return a;
}
export function log(g, msg) {
  g.log.unshift(msg);
  if (g.log.length > 60) g.log.pop();
  // Collect substantive action lines for the end-of-turn recap.
  if (g.turnActions && !/—.*turn —|reshuffled|discards down|^💬/.test(msg)) {
    g.turnActions.push(msg);
  }
}

// Structured announcement for the on-screen action banner.
// kind: the action key (e.g. "dealbreaker"), or "rent"/"debt"/"birthday".
export function announce(g, { kind, actor, target, impact, big }) {
  g.announceSeq = (g.announceSeq || 0) + 1;
  g.announce = {
    seq: g.announceSeq,
    kind,
    actor: actor != null ? g.players[actor]?.name : null,
    target: target != null ? g.players[target]?.name : null,
    impact: impact || "",
    big: !!big,
  };
}

// A generic on-screen banner for custom notifications (not tied to an action card).
// Renders title + subtitle + emoji. Use for milestone/flavor alerts.
export function banner(g, { title, subtitle, emoji, big }) {
  g.announceSeq = (g.announceSeq || 0) + 1;
  g.announce = {
    seq: g.announceSeq,
    kind: "banner",
    bannerTitle: title || "",
    bannerSubtitle: subtitle || "",
    bannerEmoji: emoji || "📣",
    big: !!big,
  };
}

// Marks an asset transfer for the client to animate (from one player to another).
// dir: "money" or "property". label is a short description.
export function transfer(g, { fromIdx, toIdx, dir, label }) {
  g.transferSeq = (g.transferSeq || 0) + 1;
  g.transfer = {
    seq: g.transferSeq,
    from: fromIdx, to: toIdx,
    fromName: g.players[fromIdx]?.name, toName: g.players[toIdx]?.name,
    dir, label: label || "",
  };
}
export function draw(g, idx, n) {
  const p = g.players[idx];
  for (let i = 0; i < n; i++) {
    if (g.deck.length === 0) {
      if (g.discard.length === 0) break;
      g.deck = shuffle(g.discard);
      g.discard = [];
      log(g, "Discard pile reshuffled into the deck.");
    }
    p.hand.push(g.deck.pop());
  }
}
export function removeHand(p, id) {
  const c = p.hand.find((x) => x.id === id);
  p.hand = p.hand.filter((x) => x.id !== id);
  return c;
}
export function placeProp(p, card) {
  const col = card.color;
  if (!p.props[col]) p.props[col] = [];
  p.props[col].push(card);
}
export function transferAssets(g, fromIdx, toIdx, picks) {
  const from = g.players[fromIdx], to = g.players[toIdx];
  picks.forEach(({ card, loc }) => {
    if (loc === "bank") from.bank = from.bank.filter((c) => c.id !== card.id);
    else {
      from.props[loc] = from.props[loc].filter((c) => c.id !== card.id);
      if (from.props[loc].length === 0) delete from.props[loc];
    }
    if (card.kind === "prop" || card.kind === "wild") {
      const col = card.kind === "prop" ? card.color : card.color || card.colors[0];
      if (!to.props[col]) to.props[col] = [];
      to.props[col].push(card);
    } else to.bank.push(card);
  });
}
export function cardLabel(c) {
  if (!c) return "card";
  if (c.kind === "money") return `$${c.value}M`;
  if (c.kind === "prop") return c.name;
  if (c.kind === "wild") return c.colors === "all" ? "Multi-color Wild" : "Wild Property";
  if (c.kind === "rent") return c.colors === "all" ? "Wild Rent" : "Rent";
  return ACT[c.action].name;
}
export function checkWin(g) {
  if (g.winner != null) return;
  // First complete set anywhere on the table → warn everyone Deal Breaker matters now.
  if (!g.firstSetDone) {
    for (let i = 0; i < g.players.length; i++) {
      if (fullColors(g.players[i]).length >= 1) {
        g.firstSetDone = true;
        log(g, `🚨 ${g.players[i].name} completed the first set — Deal Breaker is in play!`);
        banner(g, { title: "Deal Breaker is in Play!", subtitle: `${g.players[i].name} completed the first set`, emoji: "💥", big: true });
        break;
      }
    }
  }
  g.players.forEach((p, i) => {
    if (fullColors(p).length >= 3) {
      g.winner = i;
      g.inter = { kind: "gameover" };
      log(g, `🏆 ${p.name} wins with 3 complete sets!`);
    }
  });
}

// Describe what a pending attack threatens, for the dramatic "react" beat shown
// to the human who can Just Say No. Returns { attacker, verb, what, emoji, kind }.
export function describeThreat(g, ef) {
  const attacker = g.players[ef.src]?.name || "Someone";
  const targetIdx = ef.queue && ef.queue.length ? ef.queue[0] : null;
  if (ef.type === "sly") {
    const tp = targetIdx != null ? g.players[targetIdx] : null;
    const card = tp ? (tp.props[ef.fromColor] || []).find((c) => c.id === ef.cardId) : null;
    const label = card ? cardLabel(card) : (SETS[ef.fromColor]?.label || "a property");
    return { attacker, verb: "is eyeing", what: `your ${label}`, emoji: "🕶️", kind: "Sly Deal" };
  }
  if (ef.type === "forced") {
    return { attacker, verb: "wants to swap for", what: `your ${SETS[ef.theirColor]?.label || "property"}`, emoji: "🔁", kind: "Forced Deal" };
  }
  if (ef.type === "break") {
    return { attacker, verb: "is about to steal", what: `your whole ${SETS[ef.color]?.label || ""} set!`, emoji: "💥", kind: "Deal Breaker" };
  }
  const amt = ef.amount != null ? `$${ef.amount}M` : "money";
  return { attacker, verb: "is charging you", what: amt, emoji: "💸", kind: "Payment" };
}

/* ---------------- pending-effect engine (Just Say No chains) ---------------- */
export function step(g) {
  let guard = 0;
  while (g.pend && !g.inter && g.winner == null && guard++ < 200) {
    const ef = g.pend;
    if (!ef.queue.length) { g.pend = null; break; }
    const t = ef.queue[0];
    if (!ef.jsn) ef.jsn = { cancels: 0, done: false };

    if (!ef.jsn.done) {
      const dIdx = ef.jsn.cancels % 2 === 0 ? t : ef.src;
      const dp = g.players[dIdx];
      const j = dp.hand.find((c) => c.kind === "action" && c.action === "justsayno");
      if (!j) { ef.jsn.done = true; continue; }
      if (dp.isBot) {
        if (botWantsJSN(ef)) {
          dp.hand = dp.hand.filter((c) => c.id !== j.id);
          g.discard.push(j);
          ef.jsn.cancels++;
          log(g, `🚫 ${dp.name} plays Just Say No!`);
          announce(g, { kind: "justsayno", actor: dIdx, impact: "Blocked!", big: true });
        } else ef.jsn.done = true;
        continue;
      }
      g.inter = { kind: "jsn", decider: dIdx, targetIdx: t, threat: describeThreat(g, ef), hasJSN: true };
      break;
    }

    const canceled = ef.jsn.cancels % 2 === 1;
    if (canceled) {
      log(g, `Action against ${g.players[t].name} was cancelled.`);
    } else if (ef.type === "sly") {
      const tp = g.players[t], sp = g.players[ef.src];
      const arr = tp.props[ef.fromColor] || [];
      const card = arr.find((c) => c.id === ef.cardId);
      if (card) {
        tp.props[ef.fromColor] = arr.filter((c) => c.id !== card.id);
        if (!tp.props[ef.fromColor].length) delete tp.props[ef.fromColor];
        const col = card.kind === "prop" ? card.color : card.color || ef.fromColor;
        if (!sp.props[col]) sp.props[col] = [];
        sp.props[col].push(card);
        log(g, `🕶️ ${sp.name} steals ${cardLabel(card)} from ${tp.name}.`);
        announce(g, { kind: "result", actor: ef.src, target: t, impact: `🕶️ ${sp.name} stole ${cardLabel(card)} from ${tp.name}` });
        transfer(g, { fromIdx: t, toIdx: ef.src, dir: "property", label: cardLabel(card) });
      }
    } else if (ef.type === "forced") {
      const tp = g.players[t], sp = g.players[ef.src];
      const theirArr = tp.props[ef.theirColor] || [];
      const myArr = sp.props[ef.myColor] || [];
      const theirCard = theirArr.find((c) => c.id === ef.theirId);
      const myCard = myArr.find((c) => c.id === ef.myId);
      if (theirCard && myCard) {
        tp.props[ef.theirColor] = theirArr.filter((c) => c.id !== theirCard.id);
        if (!tp.props[ef.theirColor].length) delete tp.props[ef.theirColor];
        sp.props[ef.myColor] = myArr.filter((c) => c.id !== myCard.id);
        if (!sp.props[ef.myColor].length) delete sp.props[ef.myColor];
        const tc = theirCard.kind === "prop" ? theirCard.color : theirCard.color || ef.theirColor;
        const mc = myCard.kind === "prop" ? myCard.color : myCard.color || ef.myColor;
        if (!sp.props[tc]) sp.props[tc] = [];
        sp.props[tc].push(theirCard);
        if (!tp.props[mc]) tp.props[mc] = [];
        tp.props[mc].push(myCard);
        log(g, `🔁 ${sp.name} forces a trade with ${tp.name}.`);
        announce(g, { kind: "result", actor: ef.src, target: t, impact: `🔁 ${sp.name} swapped their ${cardLabel(myCard)} for ${tp.name}'s ${cardLabel(theirCard)}` });
        transfer(g, { fromIdx: t, toIdx: ef.src, dir: "property", label: cardLabel(theirCard) });
      }
    } else if (ef.type === "break") {
      const tp = g.players[t], sp = g.players[ef.src];
      const setCards = tp.props[ef.color] || [];
      if (setCards.length) {
        delete tp.props[ef.color];
        if (!sp.props[ef.color]) sp.props[ef.color] = [];
        sp.props[ef.color] = sp.props[ef.color].concat(setCards);
        log(g, `💥 ${sp.name} breaks ${tp.name}'s ${SETS[ef.color].label} set!`);
        announce(g, { kind: "result", actor: ef.src, target: t, impact: `💥 ${sp.name} stole ${tp.name}'s whole ${SETS[ef.color].label} set!`, big: true });
        transfer(g, { fromIdx: t, toIdx: ef.src, dir: "property", label: `${SETS[ef.color].label} set` });
      }
    } else {
      const payer = g.players[t];
      const assets = payAssets(payer);
      const tot = assets.reduce((s, a) => s + a.card.value, 0);
      if (tot === 0) { log(g, `${payer.name} has nothing to pay.`); }
      else if (payer.isBot) {
        const picks = botPay(payer, ef.amount);
        const paid = picks.reduce((s, a) => s + a.card.value, 0);
        transferAssets(g, t, ef.src, picks);
        log(g, `💸 ${payer.name} pays ${g.players[ef.src].name} $${paid}M.`);
        announce(g, { kind: "result", actor: ef.src, target: t, impact: `💸 ${payer.name} paid ${g.players[ef.src].name} $${paid}M` });
        transfer(g, { fromIdx: t, toIdx: ef.src, dir: "money", label: `$${paid}M` });
      } else {
        g.inter = { kind: "pay", payerIdx: t, amount: ef.amount };
        break;
      }
    }
    ef.queue.shift();
    ef.jsn = null;
    checkWin(g);
  }
}

/* ---------------- turn flow ---------------- */
export function advance(g) {
  // Build a recap of the turn that just ended (the lines logged since it began).
  if (g.turnActorName != null) {
    const actions = (g.turnActions || []).filter(Boolean);
    if (actions.length) {
      g.recapSeq = (g.recapSeq || 0) + 1;
      g.recap = { seq: g.recapSeq, actor: g.turnActorName, lines: actions.slice(0, 6) };
    }
  }
  g.cur = (g.cur + 1) % g.players.length;
  g.plays = 3;
  const p = g.players[g.cur];
  draw(g, g.cur, p.hand.length === 0 ? 5 : 2);
  g.turnActorName = p.name;
  g.turnActions = [];
  log(g, `— ${p.name}'s turn —`);
}
export function endTurn(g) {
  const p = g.players[g.cur];
  if (p.hand.length > 7) {
    if (p.isBot) {
      while (p.hand.length > 7) {
        const sorted = [...p.hand].sort(
          (a, b) => (a.action === "justsayno" ? 99 : a.value) - (b.action === "justsayno" ? 99 : b.value)
        );
        const c = sorted[0];
        p.hand = p.hand.filter((x) => x.id !== c.id);
        g.discard.push(c);
      }
      log(g, `${p.name} discards down to 7.`);
    } else {
      g.inter = { kind: "discard", need: p.hand.length - 7 };
      return;
    }
  }
  // End-of-turn flavor alerts for the player whose turn just ended.
  endOfTurnAlerts(g, p);
  advance(g);
}

// FRESHIES (emptied hand) / NO MONIES (empty bank) alerts. Safe to call once per
// turn-end. Only one banner fires (empty hand takes priority since it's rarer).
export function endOfTurnAlerts(g, p) {
  if (p.hand.length === 0) {
    log(g, `🎉 ${p.name} emptied their hand — FRESHIES next deal!`);
    banner(g, { title: `${p.name} gets FRESHIES!`, subtitle: "Emptied their hand — full 5-card redraw next turn", emoji: "🃏" });
  } else if (bankTotal(p) === 0) {
    log(g, `😬 ${p.name} ended with no money — NO MONIES!`);
    banner(g, { title: `${p.name}: NO MONIES`, subtitle: "Ended the turn with an empty bank", emoji: "💸" });
  }
}

/* ---------------- bots ---------------- */
function botWantsJSN(ef) {
  return ["break", "sly", "forced"].includes(ef.type) || (ef.amount || 0) >= 5;
}
function botPay(p, amt) {
  const assets = payAssets(p);
  const bank = assets.filter((a) => a.loc === "bank").sort((a, b) => a.card.value - b.card.value);
  const props = assets.filter((a) => a.loc !== "bank").sort((a, b) => {
    const af = isFull(p, a.loc) ? 1 : 0, bf = isFull(p, b.loc) ? 1 : 0;
    return af - bf || a.card.value - b.card.value;
  });
  const picks = [];
  let t = 0;
  for (const a of bank) { if (t >= amt) break; picks.push(a); t += a.card.value; }
  if (t < amt) for (const a of props) { if (t >= amt) break; picks.push(a); t += a.card.value; }
  return picks;
}

// One bot move per call. Returns true if it did something (caller loops with delay).
// Difficulty tuning. fumbleChance = how often the bot makes a deliberately weak
// play; aggression = how willing it is to use attack cards (deal breaker, sly, etc).
function botParams(g) {
  switch (g.botLevel) {
    case "easy":   return { fumble: 0.45, aggression: 0.3 };
    case "hard":   return { fumble: 0.0,  aggression: 1.0 };
    default:       return { fumble: 0.18, aggression: 0.75 }; // medium
  }
}

export function botStep(g) {
  const i = g.cur, p = g.players[i];
  if (g.winner != null || g.inter) return false;
  if (g.plays <= 0) { endTurn(g); return true; }
  const others = g.players.map((_, x) => x).filter((x) => x !== i);
  const { fumble, aggression } = botParams(g);

  // Fumble: occasionally an easy/medium bot just banks a card instead of playing
  // optimally, making it beatable and less robotic.
  if (Math.random() < fumble) {
    const bankable = p.hand.filter((x) => x.kind === "money" || (x.kind === "action" && x.action !== "justsayno"));
    if (bankable.length) {
      const c = bankable[Math.floor(Math.random() * bankable.length)];
      removeHand(p, c.id); p.bank.push(c); g.plays--;
      log(g, `${p.name} banks ${c.kind === "money" ? "$" + c.value + "M" : ACT[c.action].name}.`);
      return true;
    }
  }

  let c = p.hand.find((x) => x.action === "passgo");
  if (c) { removeHand(p, c.id); g.discard.push(c); draw(g, i, 2); g.plays--; log(g, `${p.name} plays Pass Go.`); announce(g, { kind: "passgo", actor: i, impact: "Draws 2 cards" }); return true; }

  const propsHand = p.hand.filter((x) => x.kind === "prop").sort((a, b) => {
    const need = (col) => SETS[col].size - propsIn(p, col).length;
    return need(a.color) - need(b.color) || b.value - a.value;
  });
  if (propsHand[0]) { c = propsHand[0]; removeHand(p, c.id); placeProp(p, c); g.plays--; log(g, `${p.name} plays ${c.name}.`); checkWin(g); return true; }

  c = p.hand.find((x) => x.kind === "wild");
  if (c) {
    let col;
    const open = (cc) => propsIn(p, cc).length > 0 && !isFull(p, cc);
    if (c.colors === "all") col = ORDER.filter(open).sort((a, b) => (SETS[a].size - propsIn(p, a).length) - (SETS[b].size - propsIn(p, b).length))[0] || "pink";
    else col = c.colors.filter((cc) => !isFull(p, cc)).sort((a, b) => (SETS[a].size - propsIn(p, a).length) - (SETS[b].size - propsIn(p, b).length))[0] || c.colors[0];
    c.color = col;
    removeHand(p, c.id); placeProp(p, c); g.plays--;
    log(g, `${p.name} plays a wild as ${SETS[col].label}.`);
    announce(g, { kind: "wild", actor: i, impact: `Wild → ${SETS[col].label}` });
    checkWin(g); return true;
  }

  c = (Math.random() < aggression) ? p.hand.find((x) => x.action === "dealbreaker") : null;
  if (c) {
    let best = null;
    others.forEach((o) => fullColors(g.players[o]).forEach((col) => {
      const v = (g.players[o].props[col] || []).reduce((s, x) => s + x.value, 0);
      if (!best || v > best.v) best = { o, col, v };
    }));
    if (best) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} plays Deal Breaker on ${g.players[best.o].name}!`);
      announce(g, { kind: "dealbreaker", actor: i, target: best.o, impact: `Steals the ${SETS[best.col].label} set!`, big: true });
      g.pend = { type: "break", src: i, queue: [best.o], color: best.col };
      step(g); return true;
    }
  }

  const rents = p.hand.filter((x) => x.kind === "rent").sort((a, b) => b.value - a.value);
  for (const rc of rents) {
    const opts = (rc.colors === "all" ? ORDER : rc.colors).filter((col) => propsIn(p, col).length > 0);
    if (!opts.length) continue;
    const col = opts.sort((a, b) => rentFor(p, b) - rentFor(p, a))[0];
    let amt = rentFor(p, col);
    if (amt <= 0) continue;
    const dtr = p.hand.find((x) => x.action === "doublerent");
    let plays = 1;
    if (dtr && g.plays >= 2 && amt >= 3) { amt *= 2; plays = 2; removeHand(p, dtr.id); g.discard.push(dtr); }
    removeHand(p, rc.id); g.discard.push(rc); g.plays -= plays;
    let queue;
    if (rc.colors === "all") queue = [others.sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0]];
    else queue = [...others];
    log(g, `${p.name} charges $${amt}M rent on ${SETS[col].label}${plays === 2 ? " (doubled!)" : ""}.`);
    announce(g, { kind: "rent", actor: i, impact: `$${amt}M rent on ${SETS[col].label}${plays === 2 ? " (DOUBLED!)" : ""}` });
    g.pend = { type: "rent", src: i, amount: amt, queue };
    step(g); return true;
  }

  c = (Math.random() < aggression) ? p.hand.find((x) => x.action === "slydeal") : null;
  if (c) {
    let best = null;
    others.forEach((o) => {
      const op = g.players[o];
      ORDER.forEach((col) => {
        if (isFull(op, col)) return;
        propsIn(op, col).forEach((card) => {
          const completesMine = card.kind === "prop" && propsIn(p, card.color).length + 1 >= SETS[card.color].size;
          const score = (completesMine ? 100 : 0) + card.value;
          if (!best || score > best.score) best = { o, col, card, score };
        });
      });
    });
    if (best && best.score >= 2) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} plays Sly Deal on ${g.players[best.o].name}.`);
      announce(g, { kind: "slydeal", actor: i, target: best.o, impact: "Swipes a property!" });
      g.pend = { type: "sly", src: i, queue: [best.o], fromColor: best.col, cardId: best.card.id };
      step(g); return true;
    }
  }

  c = (Math.random() < aggression) ? p.hand.find((x) => x.action === "debtcollector") : null;
  if (c) {
    const richest = others.sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0];
    if (bankTotal(g.players[richest]) >= 3) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} sends Debt Collector after ${g.players[richest].name}.`);
      announce(g, { kind: "debtcollector", actor: i, target: richest, impact: "$5M please!" });
      g.pend = { type: "debt", src: i, amount: 5, queue: [richest] };
      step(g); return true;
    }
  }

  c = (Math.random() < aggression) ? p.hand.find((x) => x.action === "birthday") : null;
  if (c && others.filter((o) => bankTotal(g.players[o]) > 0).length >= 2) {
    removeHand(p, c.id); g.discard.push(c); g.plays--;
    log(g, `🎂 ${p.name} declares it's their birthday!`);
    announce(g, { kind: "birthday", actor: i, impact: "Everyone pays $2M!" });
    g.pend = { type: "birthday", src: i, amount: 2, queue: [...others] };
    step(g); return true;
  }

  c = p.hand.find((x) => x.action === "house" || x.action === "hotel");
  if (c) {
    const eligible = fullColors(p).filter((col) => {
      if (col === "transit" || col === "utility") return false;
      const hasHouse = bldsIn(p, col).some((b) => b.action === "house");
      const hasHotel = bldsIn(p, col).some((b) => b.action === "hotel");
      return c.action === "house" ? !hasHouse : hasHouse && !hasHotel;
    });
    if (eligible[0]) {
      removeHand(p, c.id); p.props[eligible[0]].push(c); g.plays--;
      log(g, `${p.name} adds a ${ACT[c.action].name} to ${SETS[eligible[0]].label}.`); return true;
    }
  }

  const moneys = p.hand.filter((x) => x.kind === "money").sort((a, b) => b.value - a.value);
  if (moneys[0]) { c = moneys[0]; removeHand(p, c.id); p.bank.push(c); g.plays--; log(g, `${p.name} banks $${c.value}M.`); return true; }

  const spareActs = p.hand.filter((x) => x.kind === "action" && x.action !== "justsayno");
  if (spareActs[0] && p.hand.length > 6) {
    c = spareActs.sort((a, b) => a.value - b.value)[0];
    removeHand(p, c.id); p.bank.push(c); g.plays--;
    log(g, `${p.name} banks ${ACT[c.action].name}.`); return true;
  }
  maybeQuip(g, p.name);
  endTurn(g); return true;
}

/* ---------------- game creation ---------------- */
export function createGame(seats, opts = {}) {
  // seats: [{ name, isBot, sid }]; opts: { botLevel }
  UID = 1;
  const botPool = shuffle(BOT_NAMES);
  let bc = 0;
  const players = seats.map((s, i) => ({
    name: s.isBot ? botPool[bc++ % botPool.length] : (s.name || `Player ${i + 1}`),
    isBot: !!s.isBot,
    sid: s.sid || null,
    connected: !s.isBot,
    hand: [], bank: [], props: {},
  }));
  const g = { players, deck: buildDeck(), discard: [], cur: 0, plays: 3, log: [], pend: null, inter: null, winner: null,
    botLevel: ["easy", "medium", "hard"].includes(opts.botLevel) ? opts.botLevel : "medium",
    adultMode: !!opts.adultMode };
  g.totalCards = g.deck.length;
  players.forEach((_, i) => draw(g, i, 5));
  draw(g, 0, 2);
  g.turnActorName = players[0].name;
  g.turnActions = [];
  log(g, `— ${players[0].name}'s turn —`);
  return g;
}

/* ---------------- per-player redacted view ----------------
   Each client only sees their own hand; opponents' hands become counts. */
export function viewFor(g, playerIdx) {
  return {
    you: playerIdx,
    cur: g.cur,
    plays: g.plays,
    deckCount: g.deck.length,
    discardCount: g.discard.length,
    log: g.log.slice(0, 14),
    announce: g.announce || null,
    recap: g.recap || null,
    transfer: g.transfer || null,
    adultMode: !!g.adultMode,
    winner: g.winner,
    inter: g.inter,
    pend: g.pend ? { type: g.pend.type, src: g.pend.src, amount: g.pend.amount || 0, target: g.pend.queue?.[0] } : null,
    players: g.players.map((p, i) => ({
      name: p.name, isBot: p.isBot, connected: p.connected,
      handCount: p.hand.length,
      bank: p.bank, props: p.props,
      hand: i === playerIdx ? p.hand : undefined,
    })),
  };
}
