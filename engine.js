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
  transit:   { label: "Railroad",   size: 4, rent: [1, 2, 3, 4], hex: "#111111", cost: 2, names: ["Brightline", "Tri-Rail", "Sun Rail", "Uber Brown"] },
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

export const BOT_NAMES = ["Bot Biggie Fudge", "Bot Cheeto", "Bot Smitty", "Bot Nips", "Bot Lil' Dawg", "Bot Hambino", "Bot Slushy", "Bot Dulce", "Bot Ramirez", "Bot Nantucky", "Claire", "scale_B", "Joey", "jerbea"];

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

// ---- property piles ----
// p.props[color] is an array of piles: { cards: [...prop/wild cards], buildings: [...house/hotel cards] }.
// A pile never holds more than SETS[color].size cards; a 4th card of a color that's
// already full starts a new pile (official rule: lets a hoarded color form a 2nd set).
export const propsIn = (p, c) => (p.props[c] || []).flatMap((pl) => pl.cards);
export const bldsIn = (p, c) => (p.props[c] || []).flatMap((pl) => pl.buildings);
export const isFull = (p, c) => (p.props[c] || []).some((pl) => pl.cards.length >= SETS[c].size);
export const fullColors = (p) => ORDER.filter((c) => isFull(p, c));
export const bankTotal = (p) => p.bank.reduce((s, c) => s + c.value, 0);

// Total number of complete piles across all colors — this is what counts toward
// the 3-set win, so hoarding 2 complete sets of the same color counts as 2.
export function completePileCount(p) {
  let n = 0;
  ORDER.forEach((c) => (p.props[c] || []).forEach((pl) => { if (pl.cards.length >= SETS[c].size) n++; }));
  return n;
}
// Cards of this color that are NOT part of a complete pile — these remain valid
// Sly Deal / Forced Deal targets even while another pile of the same color is full.
export function stealableCards(p, c) {
  return (p.props[c] || []).filter((pl) => pl.cards.length < SETS[c].size).flatMap((pl) => pl.cards);
}
// The complete pile of this color to attach a house/hotel to (the one that still
// needs it), or null if none qualifies.
export function eligiblePileForBuilding(p, c, kind) {
  const piles = (p.props[c] || []).filter((pl) => pl.cards.length >= SETS[c].size);
  return piles.find((pl) => {
    const hasHouse = pl.buildings.some((b) => b.action === "house");
    const hasHotel = pl.buildings.some((b) => b.action === "hotel");
    return kind === "house" ? !hasHouse : hasHouse && !hasHotel;
  }) || null;
}
// When a color has more than one complete pile (rare — needs 2x the color's
// properties), Deal Breaker takes the most valuable one; the rest stay put.
function bestCompletePile(p, c) {
  const piles = (p.props[c] || []).filter((pl) => pl.cards.length >= SETS[c].size);
  return piles.sort((a, b) => pileValue(b) - pileValue(a))[0] || null;
}
function pileValue(pl) {
  return pl.cards.reduce((s, x) => s + (x.value || 0), 0) + pl.buildings.reduce((s, x) => s + (x.value || 0), 0);
}
// Call after removing a card from a pile that had buildings on it. If the pile
// is still complete nothing happens; otherwise its houses/hotels are discarded
// (a broken set can't hold buildings).
export function detachBuildingsIfBroken(g, pile, size) {
  if (!pile.buildings.length || pile.cards.length >= size) return;
  const detached = pile.buildings.splice(0, pile.buildings.length);
  detached.forEach((b) => g.discard.push(b));
  return detached;
}

export function rentFor(p, c) {
  const size = SETS[c].size;
  let total = 0;
  (p.props[c] || []).forEach((pl) => {
    const n = Math.min(pl.cards.length, size);
    if (n === 0) return;
    let r = SETS[c].rent[n - 1];
    pl.buildings.forEach((b) => (r += b.action === "house" ? 3 : 4));
    total += r;
  });
  return total;
}
export function payAssets(p) {
  const a = [];
  p.bank.forEach((c) => a.push({ card: c, loc: "bank" }));
  ORDER.forEach((col) =>
    (p.props[col] || []).forEach((pl) => {
      pl.cards.forEach((c) => {
        if (!(c.kind === "wild" && c.colors === "all")) a.push({ card: c, loc: col });
      });
      // Houses and hotels are payable assets ($3M / $4M). They leave the
      // pile and land in the creditor's bank as cash, per official rules.
      pl.buildings.forEach((b) => a.push({ card: b, loc: col, bldg: true }));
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
  // Keep the last few announces so nothing is lost when several fire
  // within one step() pass (e.g. a counter-JSN immediately followed by
  // the resolved action). The client replays any it hasn't shown yet.
  g.announceQueue = (g.announceQueue || []).concat(g.announce).slice(-4);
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
// Merges fragmented incomplete piles of one color into as few piles as
// possible (largest pile first), then prunes empties. A removal can leave a
// color split across two incomplete piles that together would form a
// complete set (e.g. paying away a card from a complete pile while an
// overflow pile of the same color already exists) — this repairs that so
// the game can never get permanently stuck with an uncompletable fragment.
// Idempotent and cheap; safe to call after every placement and removal.
function consolidateColor(p, color) {
  const piles = p.props[color];
  if (!piles || piles.length < 2) return;
  const size = SETS[color].size;
  const incomplete = piles.filter((pl) => pl.cards.length < size).sort((a, b) => b.cards.length - a.cards.length);
  let i = 0, j = incomplete.length - 1;
  while (i < j) {
    const target = incomplete[i], donor = incomplete[j];
    const room = size - target.cards.length;
    if (room === 0) { i++; continue; }
    target.cards.push(...donor.cards.splice(0, Math.min(room, donor.cards.length)));
    if (donor.cards.length === 0) j--;
  }
  p.props[color] = piles.filter((pl) => pl.cards.length > 0 || pl.buildings.length > 0);
  if (!p.props[color].length) delete p.props[color];
}
// Places a card into the most-progressed pile of its color that still has room;
// starts a fresh pile if every existing pile of that color is already full.
// This is the ONLY path that should ever add a card to p.props — every
// placement, steal, trade, and payment routes through it.
export function placeProp(p, card) {
  const col = card.color;
  if (!p.props[col]) p.props[col] = [];
  const piles = p.props[col];
  const size = SETS[col].size;
  let pile = piles.filter((pl) => pl.cards.length < size).sort((a, b) => b.cards.length - a.cards.length)[0];
  if (!pile) { pile = { cards: [], buildings: [] }; piles.push(pile); }
  pile.cards.push(card);
  consolidateColor(p, col);
}
// Removes a specific card (by id) from wherever it lives in a color's piles.
// Detaches buildings if that pile drops below complete, prunes empty piles,
// and re-merges any remaining fragments. This is the ONLY path that should
// ever remove a card from p.props — used by payments, Sly/Forced Deal, and
// wild re-assignment (server.js's moveWild) alike.
export function removeFromPiles(g, p, col, cardId) {
  const piles = p.props[col] || [];
  const size = SETS[col].size;
  for (const pl of piles) {
    const idx = pl.cards.findIndex((c) => c.id === cardId);
    if (idx === -1) continue;
    const [card] = pl.cards.splice(idx, 1);
    detachBuildingsIfBroken(g, pl, size);
    p.props[col] = piles.filter((x) => x.cards.length > 0 || x.buildings.length > 0);
    if (!p.props[col].length) delete p.props[col];
    consolidateColor(p, col);
    return card;
  }
  return null;
}
export function transferAssets(g, fromIdx, toIdx, picks) {
  const from = g.players[fromIdx], to = g.players[toIdx];
  picks.forEach(({ card, loc, bldg }) => {
    if (loc === "bank") from.bank = from.bank.filter((c) => c.id !== card.id);
    else if (bldg) {
      // Detach the paid house/hotel from whichever pile holds it.
      for (const pl of (from.props[loc] || [])) {
        const i = pl.buildings.findIndex((b) => b.id === card.id);
        if (i !== -1) { pl.buildings.splice(i, 1); break; }
      }
    }
    else removeFromPiles(g, from, loc, card.id);
    if (card.kind === "prop" || card.kind === "wild") {
      if (card.kind === "wild" && !card.color) card.color = card.colors[0];
      placeProp(to, card);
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
    if (completePileCount(p) >= 3) {
      g.winner = i;
      g.inter = { kind: "gameover" };
      // Capture the winning sequence for the client's slow-motion
      // instant replay: the plays of the winning turn plus the three
      // completed sets (colors + card names).
      g.finaleSeq = (g.finaleSeq || 0) + 1;
      g.finale = {
        seq: g.finaleSeq,
        winner: p.name,
        lines: (g.turnActions || []).filter((l) => l && !/^🚨|^🏆/.test(l)).slice(-4),
        sets: fullColors(p).slice(0, 3).map((c) => {
          const pile = (p.props[c] || []).find((pl) => pl.cards.length >= SETS[c].size);
          return {
            label: SETS[c].label,
            hex: SETS[c].hex,
            cards: pile ? pile.cards.map((cd) => cd.kind === "wild" ? (cd.colors === "all" ? "🌈 Rainbow Wild" : "Wild") : cd.name) : [],
          };
        }),
      };
      log(g, `🏆 ${p.name} wins with 3 complete sets!`);
    }
  });
}

// Would giving this color to `thief` complete (or win) a set for them? Used to
// warn the Just Say No decider that blocking a steal matters.
function completionRisk(thief, color) {
  const size = SETS[color].size;
  const openPiles = (thief.props[color] || []).filter((pl) => pl.cards.length < size);
  const best = openPiles.reduce((m, pl) => Math.max(m, pl.cards.length), 0);
  if (best !== size - 1) return null;
  if (completePileCount(thief) >= 2) {
    return { level: "danger", message: `Blocking this stops them from completing ${SETS[color].label} and WINNING THE GAME.` };
  }
  return { level: "caution", message: `Blocking this stops them from completing their ${SETS[color].label} set.` };
}

// Describe what a pending attack threatens, for the dramatic "react" beat shown
// to the human who can Just Say No. Returns { attacker, verb, what, emoji, kind, risk }.
export function describeThreat(g, ef) {
  const attacker = g.players[ef.src]?.name || "Someone";
  const targetIdx = ef.queue && ef.queue.length ? ef.queue[0] : null;
  if (ef.type === "sly") {
    const tp = targetIdx != null ? g.players[targetIdx] : null;
    const card = tp ? propsIn(tp, ef.fromColor).find((c) => c.id === ef.cardId) : null;
    const label = card ? cardLabel(card) : (SETS[ef.fromColor]?.label || "a property");
    return { attacker, verb: "is eyeing", what: `your ${label}`, emoji: "🕶️", kind: "Sly Deal", risk: completionRisk(g.players[ef.src], ef.fromColor) };
  }
  if (ef.type === "forced") {
    return { attacker, verb: "wants to swap for", what: `your ${SETS[ef.theirColor]?.label || "property"}`, emoji: "🔁", kind: "Forced Deal", risk: completionRisk(g.players[ef.src], ef.theirColor) };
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
        if (botWantsJSN(ef, g, dIdx)) {
          dp.hand = dp.hand.filter((c) => c.id !== j.id);
          g.discard.push(j);
          ef.jsn.cancels++;
          log(g, `🚫 ${dp.name} plays Just Say No!`);
          // A JSN countering a JSN (cancels >= 2) gets its own louder
          // full-screen moment, like Deal Breaker but cheekier.
          if (ef.jsn.cancels >= 2) {
            const phrase = Math.random() < 0.5 ? "NOT TODAY" : "BOOM SHAKALAKA";
            announce(g, { kind: "jsncounter", actor: dIdx, impact: phrase, big: true });
          } else {
            announce(g, { kind: "justsayno", actor: dIdx, impact: "Blocked!", big: true });
          }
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
      const card = propsIn(tp, ef.fromColor).find((c) => c.id === ef.cardId);
      if (card) {
        removeFromPiles(g, tp, ef.fromColor, card.id);
        if (!card.color) card.color = ef.fromColor;
        placeProp(sp, card);
        log(g, `🕶️ ${sp.name} steals ${cardLabel(card)} from ${tp.name}.`);
        announce(g, { kind: "result", actor: ef.src, target: t, impact: `🕶️ ${sp.name} stole ${cardLabel(card)} from ${tp.name}` });
        transfer(g, { fromIdx: t, toIdx: ef.src, dir: "property", label: cardLabel(card) });
      }
    } else if (ef.type === "forced") {
      const tp = g.players[t], sp = g.players[ef.src];
      const theirCard = propsIn(tp, ef.theirColor).find((c) => c.id === ef.theirId);
      const myCard = propsIn(sp, ef.myColor).find((c) => c.id === ef.myId);
      if (theirCard && myCard) {
        removeFromPiles(g, tp, ef.theirColor, theirCard.id);
        removeFromPiles(g, sp, ef.myColor, myCard.id);
        if (!theirCard.color) theirCard.color = ef.theirColor;
        if (!myCard.color) myCard.color = ef.myColor;
        placeProp(sp, theirCard);
        placeProp(tp, myCard);
        log(g, `🔁 ${sp.name} forces a trade with ${tp.name}.`);
        announce(g, { kind: "result", actor: ef.src, target: t, impact: `🔁 ${sp.name} swapped their ${cardLabel(myCard)} for ${tp.name}'s ${cardLabel(theirCard)}` });
        transfer(g, { fromIdx: t, toIdx: ef.src, dir: "property", label: cardLabel(theirCard) });
      }
    } else if (ef.type === "break") {
      const tp = g.players[t], sp = g.players[ef.src];
      const pile = bestCompletePile(tp, ef.color);
      if (pile) {
        // Deal Breaker moves the whole complete pile intact (cards + any
        // buildings) rather than routing card-by-card through placeProp —
        // splitting it up would risk losing which cards a house/hotel was
        // attached to. It never creates a fragment: the pile stays complete,
        // and consolidateColor only ever merges INCOMPLETE piles, so any
        // pre-existing incomplete pile of the same color is left untouched.
        tp.props[ef.color] = (tp.props[ef.color] || []).filter((pl) => pl !== pile);
        if (!tp.props[ef.color].length) delete tp.props[ef.color];
        if (!sp.props[ef.color]) sp.props[ef.color] = [];
        sp.props[ef.color].push(pile);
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
  if (g.cur === 0) g.roundNumber = (g.roundNumber || 1) + 1;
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
// Bank-floor economics: the biggest common early-game cash hit is Debt Collector
// ($5M); Birthday is $2M per opponent. $5M covers the worst single hit.
const SAFE_BANK_FLOOR = 5;
const EARLY_GAME_ROUNDS = 2;
// Actions worth more as leverage than as cash, even early — never auto-bank these.
const HOLD_ACTIONS = new Set(["dealbreaker", "justsayno", "slydeal", "forceddeal"]);
function isCheapInsurance(card) {
  if (card.kind === "money") return true;
  if (card.kind === "action" && HOLD_ACTIONS.has(card.action)) return false;
  if (card.kind === "action" || card.kind === "rent") return (card.value || 0) <= 3;
  return false;
}

// Genius defense: block any steal of a property, any deal breaker, and big money
// demands — but only when blocking is worth the JSN (always worth it vs set/prop theft).
function botWantsJSN(ef, g, meIdx) {
  if (ef.type === "break") return true;          // never let a full set be stolen
  if (ef.type === "sly" || ef.type === "forced") return true; // protect properties
  if ((ef.amount || 0) >= 7) return true;        // block painful money demands
  // Block moderate demands only if paying would break one of our sets.
  if ((ef.amount || 0) >= 4 && meIdx != null) {
    const me = g.players[meIdx];
    if (bankTotal(me) < (ef.amount || 0)) return true; // would have to give up property
  }
  return false;
}
function botPay(p, amt) {
  const assets = payAssets(p);
  const bank = assets.filter((a) => a.loc === "bank").sort((a, b) => a.card.value - b.card.value);
  const props = assets.filter((a) => a.loc !== "bank").sort((a, b) => {
    // Prefer surrendering: buildings and overflow cards (0) before cards
    // that are part of a complete pile (1). A paid house keeps the set intact.
    const af = a.bldg || stealableCards(p, a.loc).some((c) => c.id === a.card.id) ? 0 : 1;
    const bf = b.bldg || stealableCards(p, b.loc).some((c) => c.id === b.card.id) ? 0 : 1;
    return af - bf || a.card.value - b.card.value;
  });
  const picks = [];
  let t = 0;
  for (const a of bank) { if (t >= amt) break; picks.push(a); t += a.card.value; }
  if (t < amt) for (const a of props) { if (t >= amt) break; picks.push(a); t += a.card.value; }
  return picks;
}

// --- Genius strategic helpers ---
// How close a player is to winning: completed piles (each one counts, even
// stacked same-color sets), plus fractional progress on open piles.
function threatScore(pl) {
  let score = completePileCount(pl) * 100;
  ORDER.forEach((col) => {
    if (!isFull(pl, col)) {
      const have = propsIn(pl, col).length, need = SETS[col].size;
      if (need > 0) score += (have / need) * 20;
    }
  });
  return score;
}
// The most dangerous opponent (closest to winning). Ties broken by bank wealth.
function topThreat(g, meIdx, others) {
  return [...others].sort((a, b) => {
    const ta = threatScore(g.players[a]), tb = threatScore(g.players[b]);
    return tb - ta || bankTotal(g.players[b]) - bankTotal(g.players[a]);
  })[0];
}
// Value of a color set on the board (sum of property values, all piles).
function setValue(pl, col) {
  return propsIn(pl, col).reduce((s, x) => s + (x.value || 0), 0);
}

// One bot move per call. Returns true if it did something (caller loops with delay).
// This is the "Genius" bot: ruthless, optimal-ish play. No difficulty levels — every
// bot plays to win, targets the leader, saves attacks for maximum value, defends hard.
export function botStep(g) {
  const i = g.cur, p = g.players[i];
  if (g.winner != null || g.inter) return false;
  if (g.plays <= 0) { endTurn(g); return true; }
  const others = g.players.map((_, x) => x).filter((x) => x !== i);
  const leader = topThreat(g, i, others);
  const leaderClose = leader != null && completePileCount(g.players[leader]) >= 2; // one set from winning

  // ---- 1. Pass Go is almost free value: more cards = more options. Always play it. ----
  let c = p.hand.find((x) => x.action === "passgo");
  if (c) { removeHand(p, c.id); g.discard.push(c); draw(g, i, 2); g.plays--; log(g, `${p.name} plays Pass Go.`); announce(g, { kind: "passgo", actor: i, impact: "Draws 2 cards" }); return true; }

  // ---- 1.5 Bank-floor safety: rounds 1-2, bank to a 5M floor before laying any
  //          property — fixes the early Debt Collector wipeout exploit (a bot with
  //          naked property on the table and no cash gets wiped by the first big
  //          demand). All bots are Genius tier, so the floor is held all game, not
  //          just early on; late-game a bare $0 bank just recovers one card at a
  //          time rather than forcing a full pass. ----
  const bank0 = bankTotal(p);
  const earlyPhase = (g.roundNumber || 1) <= EARLY_GAME_ROUNDS;
  if (bank0 < SAFE_BANK_FLOOR) {
    const candidates = p.hand.filter(isCheapInsurance).sort((a, b) => {
      const aMoney = a.kind === "money" ? 1 : 0, bMoney = b.kind === "money" ? 1 : 0;
      return bMoney - aMoney || (b.value || 0) - (a.value || 0);
    });
    if (candidates[0]) {
      c = candidates[0]; removeHand(p, c.id); p.bank.push(c); g.plays--;
      log(g, `${p.name} banks $${c.value}M.`);
      return true;
    }
    if (earlyPhase) { log(g, `${p.name} holds back — no cash to bank yet.`); endTurn(g); return true; }
  }

  // ---- 2. Complete/advance our own sets: play the property that helps most. ----
  // Priority: a property that COMPLETES a set > one that gets closest > highest value.
  const propsHand = p.hand.filter((x) => x.kind === "prop").sort((a, b) => {
    const needA = SETS[a.color].size - propsIn(p, a.color).length;
    const needB = SETS[b.color].size - propsIn(p, b.color).length;
    const completesA = needA === 1 ? 1 : 0, completesB = needB === 1 ? 1 : 0;
    return completesB - completesA || needA - needB || b.value - a.value;
  });
  if (propsHand[0]) { c = propsHand[0]; removeHand(p, c.id); placeProp(p, c); g.plays--; log(g, `${p.name} plays ${c.name}.`); checkWin(g); return true; }

  // ---- 3. Wilds: place to complete or best-advance a set. ----
  c = p.hand.find((x) => x.kind === "wild");
  if (c) {
    const cand = (c.colors === "all" ? ORDER : c.colors).filter((cc) => !isFull(p, cc));
    // prefer the color where this wild completes a set, else where we're closest with props already down
    let col = cand.sort((a, b) => {
      const needA = SETS[a].size - propsIn(p, a).length, needB = SETS[b].size - propsIn(p, b).length;
      const compA = needA === 1 ? 1 : 0, compB = needB === 1 ? 1 : 0;
      const haveA = propsIn(p, a).length, haveB = propsIn(p, b).length;
      return compB - compA || needA - needB || haveB - haveA;
    })[0] || (c.colors === "all" ? "pink" : c.colors[0]);
    c.color = col;
    removeHand(p, c.id); placeProp(p, c); g.plays--;
    log(g, `${p.name} plays a wild as ${SETS[col].label}.`);
    announce(g, { kind: "wild", actor: i, impact: `Wild → ${SETS[col].label}` });
    checkWin(g); return true;
  }

  // ---- 4. Deal Breaker: the nuke. Only fire on a genuinely valuable complete set,
  //         preferring the leader's. Otherwise HOLD it (discipline > greed) unless a
  //         rival is one set from winning — then take their best set no matter what. ----
  c = p.hand.find((x) => x.action === "dealbreaker");
  if (c) {
    let best = null;
    others.forEach((o) => fullColors(g.players[o]).forEach((col) => {
      const v = setValue(g.players[o], col);
      const isLeader = o === leader ? 1 : 0;
      const score = v + isLeader * 8 + (completePileCount(g.players[o]) >= 2 ? 15 : 0);
      if (!best || score > best.score) best = { o, col, v, score };
    }));
    // Fire if: rival close to winning, OR the target set is worth grabbing (value >= 6).
    if (best && (leaderClose || best.v >= 6)) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} plays Deal Breaker on ${g.players[best.o].name}!`);
      announce(g, { kind: "dealbreaker", actor: i, target: best.o, impact: `Steals the ${SETS[best.col].label} set!`, big: true });
      g.pend = { type: "break", src: i, queue: [best.o], color: best.col };
      step(g); return true;
    }
  }

  // ---- 5. Sly Deal / Forced Deal: steal the piece that completes OUR set first,
  //         else strip the leader's most valuable non-full property. ----
  const stealCard = p.hand.find((x) => x.action === "slydeal");
  const forceCard = p.hand.find((x) => x.action === "forceddeal");
  if (stealCard || forceCard) {
    let best = null;
    others.forEach((o) => {
      const op = g.players[o];
      ORDER.forEach((col) => {
        // Only cards outside a complete pile are stealable (a complete pile needs
        // Deal Breaker) — an overflow pile of the same color stays fair game.
        stealableCards(op, col).forEach((card) => {
          if (card.kind !== "prop" && card.kind !== "wild") return;
          const targetCol = card.color || col;
          const completesMine = propsIn(p, targetCol).length + 1 >= SETS[targetCol].size && !isFull(p, targetCol);
          const advancesMine = propsIn(p, targetCol).length > 0;
          const leaderBonus = o === leader ? 3 : 0;
          const score = (completesMine ? 100 : 0) + (advancesMine ? 20 : 0) + card.value + leaderBonus;
          if (!best || score > best.score) best = { o, col, card, score, targetCol };
        });
      });
    });
    // Sly Deal is free (just take it). Forced Deal costs us a property, so only use it
    // when it completes our set or nets clear value, and give away our least useful prop.
    if (best && stealCard && best.score >= 3) {
      removeHand(p, stealCard.id); g.discard.push(stealCard); g.plays--;
      log(g, `${p.name} plays Sly Deal on ${g.players[best.o].name}.`);
      announce(g, { kind: "slydeal", actor: i, target: best.o, impact: "Swipes a property!" });
      g.pend = { type: "sly", src: i, queue: [best.o], fromColor: best.col, cardId: best.card.id };
      step(g); return true;
    }
    if (best && forceCard && best.score >= 100) { // only force-deal to COMPLETE a set
      // Pick our least useful property as payment. Rules:
      //  - NEVER a card of the color we're collecting (paying with the same
      //    color nullifies the whole trade — take a brown, give a brown)
      //  - NEVER a card that completes a set for the victim
      //  - prefer orphan colors we've invested least in, then lowest value
      const victim = g.players[best.o];
      let give = null;
      ORDER.forEach((col) => {
        stealableCards(p, col).forEach((card) => {
          if (card.kind !== "prop") return;
          const giveCol = card.color || col;
          if (giveCol === best.targetCol) return;
          if (completionRisk(victim, giveCol)) return;
          const giveScore = propsIn(p, giveCol).length * 10 + card.value;
          if (!give || giveScore < give.giveScore) give = { col, card, giveScore };
        });
      });
      if (give) {
        removeHand(p, forceCard.id); g.discard.push(forceCard); g.plays--;
        log(g, `${p.name} plays Forced Deal on ${g.players[best.o].name}.`);
        announce(g, { kind: "slydeal", actor: i, target: best.o, impact: "Forces a swap!" });
        g.pend = { type: "forced", src: i, queue: [best.o], theirColor: best.col, theirId: best.card.id, myColor: give.col, myId: give.card.id };
        step(g); return true;
      }
    }
  }

  // ---- 6. Rent: maximize. Use Double The Rent when it meaningfully pays. Target the
  //         player who can pay the most (all-color) — with a lean toward the leader. ----
  const rents = p.hand.filter((x) => x.kind === "rent").sort((a, b) => b.value - a.value);
  for (const rc of rents) {
    const opts = (rc.colors === "all" ? ORDER : rc.colors).filter((col) => propsIn(p, col).length > 0);
    if (!opts.length) continue;
    const col = opts.sort((a, b) => rentFor(p, b) - rentFor(p, a))[0];
    let amt = rentFor(p, col);
    if (amt <= 0) continue;
    const dtr = p.hand.find((x) => x.action === "doublerent");
    let plays = 1;
    if (dtr && g.plays >= 2 && amt >= 2) { amt *= 2; plays = 2; removeHand(p, dtr.id); g.discard.push(dtr); }
    removeHand(p, rc.id); g.discard.push(rc); g.plays -= plays;
    let queue;
    if (rc.colors === "all") {
      // hit the richest payer, but prefer the leader when they can pay a comparable amount
      const richest = [...others].sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0];
      const leaderPay = leader != null ? bankTotal(g.players[leader]) : -1;
      queue = [(leaderPay >= amt || leaderPay >= bankTotal(g.players[richest]) * 0.7) ? leader : richest];
    } else queue = [...others];
    log(g, `${p.name} charges $${amt}M rent on ${SETS[col].label}${plays === 2 ? " (doubled!)" : ""}.`);
    announce(g, { kind: "rent", actor: i, impact: `$${amt}M rent on ${SETS[col].label}${plays === 2 ? " (DOUBLED!)" : ""}` });
    g.pend = { type: "rent", src: i, amount: amt, queue };
    step(g); return true;
  }

  // ---- 7. Debt Collector: hit the leader if they can pay, else the richest. ----
  c = p.hand.find((x) => x.action === "debtcollector");
  if (c) {
    const target = (leader != null && bankTotal(g.players[leader]) >= 3)
      ? leader
      : [...others].sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0];
    if (target != null && bankTotal(g.players[target]) >= 2) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} sends Debt Collector after ${g.players[target].name}.`);
      announce(g, { kind: "debtcollector", actor: i, target, impact: "$5M please!" });
      g.pend = { type: "debt", src: i, amount: 5, queue: [target] };
      step(g); return true;
    }
  }

  // ---- 8. It's My Birthday: only if at least two opponents can actually pay. ----
  c = p.hand.find((x) => x.action === "birthday");
  if (c && others.filter((o) => bankTotal(g.players[o]) > 0).length >= 2) {
    removeHand(p, c.id); g.discard.push(c); g.plays--;
    log(g, `🎂 ${p.name} declares it's their birthday!`);
    announce(g, { kind: "birthday", actor: i, impact: "Everyone pays $2M!" });
    g.pend = { type: "birthday", src: i, amount: 2, queue: [...others] };
    step(g); return true;
  }

  // ---- 9. House/Hotel: boost rent on our biggest complete set. ----
  c = p.hand.find((x) => x.action === "house" || x.action === "hotel");
  if (c) {
    const eligible = fullColors(p)
      .filter((col) => col !== "transit" && col !== "utility" && eligiblePileForBuilding(p, col, c.action))
      .sort((a, b) => setValue(p, b) - setValue(p, a));
    if (eligible[0]) {
      const pile = eligiblePileForBuilding(p, eligible[0], c.action);
      removeHand(p, c.id); pile.buildings.push(c); g.plays--;
      log(g, `${p.name} adds a ${ACT[c.action].name} to ${SETS[eligible[0]].label}.`); return true;
    }
  }

  // ---- 10. Bank surplus money — but keep a buffer to survive rent/debt. Bank the
  //          smallest bills first so big bills stay flexible for exact payments. ----
  const moneys = p.hand.filter((x) => x.kind === "money").sort((a, b) => a.value - b.value);
  if (moneys[0]) { c = moneys[0]; removeHand(p, c.id); p.bank.push(c); g.plays--; log(g, `${p.name} banks $${c.value}M.`); return true; }

  // ---- 11. Bank spare action cards we can't use, but NEVER bank Just Say No (defense)
  //          or Deal Breaker (hold for a kill). Keep hand from overflowing. ----
  const spareActs = p.hand.filter((x) => x.kind === "action" && x.action !== "justsayno" && x.action !== "dealbreaker");
  if (spareActs[0] && (p.hand.length > 6 || g.plays === 3)) {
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
    roundNumber: 1,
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
    announceQueue: g.announceQueue || null,
    finale: g.finale || null,
    recap: g.recap || null,
    transfer: g.transfer || null,
    adultMode: !!g.adultMode,
    winner: g.winner,
    inter: g.inter,
    pend: g.pend ? { type: g.pend.type, src: g.pend.src, amount: g.pend.amount || 0, target: g.pend.queue?.[0] } : null,
    canUndoBank: !!(g.lastBank && g.lastBank.seat === playerIdx && g.cur === playerIdx && g.winner == null && !g.inter),
    players: g.players.map((p, i) => ({
      name: p.name, isBot: p.isBot, connected: p.connected,
      handCount: p.hand.length,
      bank: p.bank, props: p.props,
      hand: i === playerIdx ? p.hand : undefined,
    })),
  };
}
