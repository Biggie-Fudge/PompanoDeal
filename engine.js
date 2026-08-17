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
  transit:   { label: "Railroad",   size: 4, rent: [1, 2, 3, 4], hex: "#1b1d21", cost: 2, names: ["Brightline", "Tri-Rail", "Sun Rail", "Uber Brown"] },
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
  // ----- No Mercy action cards (ruleset: "nomercy") -----
  supersly:      { name: "Super Sly Deal",   desc: "Steal every property of one color from all players.", v: 3, nm: true },
  forceddebt:    { name: "Forced Debt",      desc: "Take a player's debt chip; they owe you a card next turn.", v: 3, nm: true },
  goagain:       { name: "Go Again",         desc: "Play last; immediately take another turn.", v: 1, nm: true },
  heist:         { name: "Heist",            desc: "Take one Bank card of your choice from every player.", v: 3, nm: true },
  marketcrash:   { name: "Market Crash",     desc: "Take one property of your choice from every player.", v: 3, nm: true },
  passgogogo:    { name: "Pass Go, Go, Go!", desc: "Draw until you have 7 cards in hand.", v: 1, nm: true },
  repossession:  { name: "Repossession",     desc: "Target keeps 1 property, gives the rest away.", v: 3, nm: true },
  shack:         { name: "Shack",            desc: "Add to any property. +$5M rent. One per set.", v: 2, nm: true },
  taxcollector:  { name: "Tax Collector",    desc: "Target keeps 1 Bank card, gives the rest away.", v: 3, nm: true },
  toughluck:     { name: "Tough Luck",       desc: "Take all cards of one type from a player's hand.", v: 3, nm: true },
  unfairtrade:   { name: "Unfair Trade",     desc: "Swap your entire Bank with a player's Bank.", v: 2, nm: true },
  yoink:         { name: "Yoink!",           desc: "One player owes you $10M.", v: 3, nm: true },
};


export const BOT_NAMES = ["Bot Biggie Fudge", "Bot Cheeto", "Bot Smitty", "Bot Nips", "Bot Lil' Dawg", "Bot Hambino", "Bot Slushy", "Bot Dulce", "Bot Ramirez", "Bot Nantucky", "Bot Makawish", "Bot Travis", "Bot Alissa"];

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

export function buildDeck(ruleset = "classic") {
  const nm = ruleset === "nomercy";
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

  // Action-card multiset differs by ruleset.
  const actions = nm
    ? [ // No Mercy: nastier cards, Shack instead of house/hotel, no birthday/passgo/plain-slydeal
        ["dealbreaker", 3], ["justsayno", 5], ["supersly", 3], ["forceddebt", 3], ["goagain", 3],
        ["heist", 3], ["marketcrash", 3], ["passgogogo", 4], ["repossession", 2], ["shack", 3],
        ["taxcollector", 2], ["toughluck", 3], ["unfairtrade", 2], ["yoink", 3], ["doublerent", 3],
      ]
    : [ // Classic
        ["dealbreaker", 2], ["justsayno", 3], ["slydeal", 3], ["forceddeal", 4], ["debtcollector", 3],
        ["birthday", 3], ["passgo", 10], ["house", 3], ["hotel", 3], ["doublerent", 2],
      ];
  actions.forEach(([a, n]) => {
    for (let i = 0; i < n; i++) d.push({ id: nid(), kind: "action", action: a, value: ACT[a].v });
  });

  // Rent cards: same color-pair rents both rulesets; No Mercy adds extra any-color rents.
  [["pink", "orange"], ["red", "yellow"], ["green", "darkblue"], ["brown", "lightblue"], ["transit", "utility"]].forEach((cols) => {
    for (let i = 0; i < 2; i++) d.push({ id: nid(), kind: "rent", colors: cols, value: 1 });
  });
  for (let i = 0; i < (nm ? 3 : 3); i++) d.push({ id: nid(), kind: "rent", colors: "all", value: 3 });
  return shuffle(d);
}

export const propsIn = (p, c) => (p.props[c] || []).filter((x) => x.kind === "prop" || x.kind === "wild");
export const bldsIn = (p, c) => (p.props[c] || []).filter((x) => x.kind === "action");
export const isFull = (p, c) => propsIn(p, c).length >= SETS[c].size;
export const fullColors = (p) => ORDER.filter((c) => isFull(p, c));
// Official rules: overflow properties can form a SECOND complete set of the same
// color (e.g. 8 railroads = 2 sets). Rent stays capped per pile (see rentFor),
// but set counting toward the 3-set win uses floor(count / size) per color.
export const setCount = (p) => ORDER.reduce((s, c) => s + Math.floor(propsIn(p, c).length / SETS[c].size), 0);
export const bankTotal = (p) => p.bank.reduce((s, c) => s + c.value, 0);

export function rentFor(p, c) {
  const n = Math.min(propsIn(p, c).length, SETS[c].size);
  if (n === 0) return 0;
  let r = SETS[c].rent[n - 1];
  bldsIn(p, c).forEach((b) => (r += b.action === "house" ? 3 : b.action === "hotel" ? 4 : b.action === "shack" ? 5 : 0));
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
  // Full game history is kept for the in-game log and the copy-out bug report.
  g.log.unshift(msg);
  // Collect substantive action lines for the end-of-turn recap.
  if (g.turnActions && !/—.*turn —|reshuffled|discards down|^💬/.test(msg)) {
    g.turnActions.push(msg);
  }
}

// Structured announcement for the on-screen action banner.
// kind: the action key (e.g. "dealbreaker"), or "rent"/"debt"/"birthday".
export function announce(g, { kind, actor, target, impact, big, chain }) {
  g.announceSeq = (g.announceSeq || 0) + 1;
  g.announce = {
    seq: g.announceSeq,
    kind,
    actor: actor != null ? g.players[actor]?.name : null,
    target: target != null ? g.players[target]?.name : null,
    impact: impact || "",
    big: !!big,
    chain: chain || 0,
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
export function placeProp(p, card, g, playerIdx) {
  const col = card.color;
  if (!p.props[col]) p.props[col] = [];
  p.props[col].push(card);
  // Record the most recent property landing so the winning-move replay can
  // re-enact the exact card that slammed onto the table.
  if (g) g.lastPlacement = { card: cloneCardForReplay(card), col, playerIdx: (playerIdx != null ? playerIdx : null) };
}
function cloneCardForReplay(card) {
  // shallow copy so later mutations (e.g. wild color changes) don't rewrite history
  return { id: card.id, kind: card.kind, name: card.name, color: card.color, colors: card.colors, value: card.value, action: card.action };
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
  // Include the color so new players (who don't know the localized property names)
  // can tell which set a card belongs to. e.g. "Cafe Max (Pink)".
  if (c.kind === "prop") {
    const col = c.color && SETS[c.color] ? SETS[c.color].label : null;
    return col ? `${c.name} (${col})` : c.name;
  }
  if (c.kind === "wild") {
    if (c.colors === "all") return "Multi-color Wild";
    const col = c.color && SETS[c.color] ? SETS[c.color].label : null;
    return col ? `Wild Property (${col})` : "Wild Property";
  }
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
    if (setCount(p) >= 3) {
      g.winner = i;
      g.inter = { kind: "gameover" };
      log(g, `🏆 ${p.name} wins with 3 complete sets!`);
      // Capture the "winning move" for the ESPN-style instant replay: the exact
      // card that just landed (so the client can re-enact the slam), the set it
      // completed, and the winner's three completed sets for the trophy shot.
      const acts = (g.turnActions || []).filter(Boolean).filter((l) => !/wins with|🏆/.test(l));
      const finalPlay = acts.length ? acts[acts.length - 1] : `${p.name} completes the third set!`;
      const lp = (g.lastPlacement && g.lastPlacement.playerIdx === i) ? g.lastPlacement : null;
      // The featured "winning set" must be a set that is ACTUALLY complete.
      // The last placement is only used when that color is full; otherwise the
      // win came from elsewhere (a payment, steal, or wild move completing a
      // different color), so feature the set that most recently became full.
      const fulls = fullColors(p);
      let winCol = (lp && fulls.includes(lp.col)) ? lp.col : null;
      if (!winCol) {
        const prev = (g._fullSnap && g._fullSnap[i]) || [];
        const newly = fulls.filter((c) => !prev.includes(c));
        winCol = newly[newly.length - 1] || fulls[fulls.length - 1];
      }
      // The full set the winning card completed, as displayable cards for the slam.
      const winningSetCards = (p.props[winCol] || [])
        .filter((x) => x.kind === "prop" || x.kind === "wild" || x.kind === "action")
        .map((x) => cloneCardForReplay(x));
      g.winReplay = {
        seq: (g.winReplaySeq = (g.winReplaySeq || 0) + 1),
        winner: p.name,
        winnerIdx: i,
        finalPlay,
        winCard: (lp && lp.col === winCol) ? lp.card : null, // the card that slammed down (null if win came from elsewhere)
        winColor: winCol,                       // color/label of the completing set
        winColorLabel: SETS[winCol] ? SETS[winCol].label : "",
        winColorHex: SETS[winCol] ? SETS[winCol].hex : "#888",
        winningSetCards,                        // full completing set, for the re-enactment
        sets: fullColors(p).map((col) => ({ label: SETS[col].label, hex: SETS[col].hex })),
        setCount: setCount(p),
      };
    }
  });
  // Snapshot each player's full colors AFTER this check, so the next win can
  // tell which set NEWLY completed (used to feature the right set in the replay).
  if (g.winner == null) g._fullSnap = g.players.map((p) => fullColors(p));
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
  if (ef.type === "heist") {
    return { attacker, verb: "is heisting", what: "a card from your bank!", emoji: "🧨", kind: "Heist" };
  }
  if (ef.type === "supersly") {
    return { attacker, verb: "is sweeping all your", what: `${SETS[ef.color]?.label || ""} cards!`, emoji: "🕶️", kind: "Super Sly Deal" };
  }
  if (ef.type === "unfairtrade") {
    return { attacker, verb: "wants to swap", what: "entire banks with you!", emoji: "🔀", kind: "Unfair Trade" };
  }
  if (ef.type === "forceddebt") {
    return { attacker, verb: "is forcing", what: "a debt chip on you — you'll owe a hand card!", emoji: "⛓️", kind: "Forced Debt" };
  }
  if (ef.type === "marketcrash") {
    return { attacker, verb: "is about to take", what: "a property of their choice from you!", emoji: "📉", kind: "Market Crash" };
  }
  if (ef.type === "toughluck") {
    return { attacker, verb: "is grabbing all", what: `${ef.cardType || ""} cards from your hand!`, emoji: "😤", kind: "Tough Luck" };
  }
  if (ef.type === "repossession") {
    return { attacker, verb: "is repossessing", what: "everything but ONE of your properties!", emoji: "🚚", kind: "Repossession" };
  }
  if (ef.type === "taxcollector") {
    return { attacker, verb: "is taxing away", what: "everything but ONE of your bank cards!", emoji: "🧾", kind: "Tax Collector" };
  }
  const amt = ef.amount != null ? `$${ef.amount}M` : "money";
  return { attacker, verb: "is charging you", what: amt, emoji: "💸", kind: "Payment" };
}

/* ---------------- pending-effect engine (Just Say No chains) ---------------- */
// No Mercy: when a payer can't fully cover a debt, they hand the creditor one of
// their 3 debt chips. Next turn they must pay it off with a card from their hand.
// If they're out of chips, the shortfall is simply forgiven (creditor keeps chips).
export function giveDebtChipIfShort(g, debtorIdx, creditorIdx, shortfall) {
  if (g.ruleset !== "nomercy" || !(shortfall > 0)) return;
  const debtor = g.players[debtorIdx], creditor = g.players[creditorIdx];
  if (debtor.debtChips == null) return;
  if (debtor.debtChips <= 0) {
    log(g, `⛓️ ${debtor.name} is out of debt chips — the rest is forgiven.`);
    return;
  }
  debtor.debtChips--;
  debtor.owedChips = debtor.owedChips || [];
  debtor.owedChips.push({ to: creditorIdx });
  log(g, `⛓️ ${debtor.name} hands ${creditor.name} a DEBT CHIP — a hand card is owed next turn.`);
  announce(g, { kind: "result", actor: creditorIdx, target: debtorIdx, impact: `⛓️ ${debtor.name} went into debt to ${creditor.name}!`, big: true });
}

// Resolve the ENTIRE pending chain at once (used by single-player and any caller
// that doesn't need pacing). Multiplayer uses stepOnce on a timer instead.
export function step(g) {
  let guard = 0;
  while (stepOnce(g) === "more" && guard++ < 200) { /* keep going */ }
}

// Process exactly ONE event of the pending chain (one JSN, one steal, one payment).
// Returns:
//   "more"  – did work, more of the chain remains (caller may pace the next call)
//   "wait"  – blocked on a human decision (g.inter set) — do not loop
//   "done"  – chain fully resolved / nothing to do
// This lets the multiplayer server insert a visible pause between messages.
export function stepOnce(g) {
  if (!g.pend || g.inter || g.winner != null) return "done";
  const ef = g.pend;
  if (!ef.queue.length) { g.pend = null; return "done"; }
  const t = ef.queue[0];
  if (!ef.jsn) ef.jsn = { cancels: 0, done: false };

  if (!ef.jsn.done) {
    const dIdx = ef.jsn.cancels % 2 === 0 ? t : ef.src;
    const dp = g.players[dIdx];
    const j = dp.hand.find((c) => c.kind === "action" && c.action === "justsayno");
    if (!j) {
      ef.jsn.done = true; // no JSN available — fall through to resolve the action this same tick
    } else if (dp.isBot) {
      if (botWantsJSN(ef, g, dIdx)) {
        dp.hand = dp.hand.filter((c) => c.id !== j.id);
        g.discard.push(j);
        ef.jsn.cancels++;
        log(g, `🚫 ${dp.name} plays Just Say No!`);
        announce(g, { kind: "justsayno", actor: dIdx, impact: ef.jsn.cancels >= 2 ? "COUNTERED!" : "Blocked!", big: true, chain: ef.jsn.cancels });
        return "more"; // a JSN was played — that's a visible event, pace before the next
      } else {
        ef.jsn.done = true; // bot declined silently — fall through to resolve the action
      }
    } else {
      // human decision needed — stop and wait
      g.inter = { kind: "jsn", decider: dIdx, targetIdx: t, threat: describeThreat(g, ef), hasJSN: true };
      return "wait";
    }
  }
  // guard: the fall-through above could leave us with a resolved/blocked state
  if (g.inter || g.winner != null) return g.inter ? "wait" : "done";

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
  } else if (ef.type === "heist") {
    // Take one Bank card (highest value) from the current target.
    const tp = g.players[t], sp = g.players[ef.src];
    const bank = tp.bank || [];
    if (bank.length) {
      const pick = bank.slice().sort((a, b) => b.value - a.value)[0];
      tp.bank = bank.filter((c) => c.id !== pick.id);
      sp.bank.push(pick);
      log(g, `🧨 ${sp.name} heists $${pick.value}M from ${tp.name}'s bank.`);
      announce(g, { kind: "result", actor: ef.src, target: t, impact: `🧨 ${sp.name} heisted $${pick.value}M from ${tp.name}` });
      transfer(g, { fromIdx: t, toIdx: ef.src, dir: "money", label: `$${pick.value}M` });
    }
  } else if (ef.type === "supersly") {
    // Take ALL properties matching ef.color from this target (incl. wilds that can be that color).
    const tp = g.players[t], sp = g.players[ef.src];
    const taken = [];
    ORDER.forEach((col) => {
      const arr = tp.props[col] || [];
      const keep = [];
      arr.forEach((c) => {
        const matches = (c.kind === "prop" && c.color === ef.color) ||
          (c.kind === "wild" && (c.colors === "all" || (Array.isArray(c.colors) && c.colors.includes(ef.color)))) ||
          (c.kind === "action" && col === ef.color); // buildings on that color travel too
        if (matches) taken.push(c); else keep.push(c);
      });
      if (keep.length) tp.props[col] = keep; else delete tp.props[col];
    });
    if (taken.length) {
      if (!sp.props[ef.color]) sp.props[ef.color] = [];
      taken.forEach((c) => {
        // place stolen card under the chosen color (wilds adopt it; props keep their own color pile)
        const dest = c.kind === "prop" ? c.color : ef.color;
        if (!sp.props[dest]) sp.props[dest] = [];
        if (c.kind === "wild") c.color = ef.color;
        sp.props[dest].push(c);
      });
      log(g, `🕶️ ${sp.name} Super Sly Deals ${taken.length} ${SETS[ef.color].label} card${taken.length > 1 ? "s" : ""} from ${tp.name}.`);
      announce(g, { kind: "result", actor: ef.src, target: t, impact: `🕶️ ${sp.name} swept ${taken.length} ${SETS[ef.color].label} from ${tp.name}` });
      transfer(g, { fromIdx: t, toIdx: ef.src, dir: "property", label: `${SETS[ef.color].label} ×${taken.length}` });
    }
  } else if (ef.type === "marketcrash") {
    const tp = g.players[t], sp = g.players[ef.src];
    const stealable = [];
    ORDER.forEach((col) => (tp.props[col] || []).forEach((c) => { if (c.kind === "prop" || c.kind === "wild") stealable.push({ card: c, col }); }));
    if (!stealable.length) {
      log(g, `📉 ${tp.name} has no properties for the crash to take. Whiff!`);
    } else if (!sp.isBot) {
      // Human attackers CHOOSE which property to take from each opponent.
      g.inter = { kind: "crashpick", pickerIdx: ef.src, targetIdx: t };
      return "wait";
    } else {
      // Bot attacker: prefer a card that completes its set, else highest value.
      let best = null, bestScore = -1;
      stealable.forEach(({ card: c, col }) => {
        const effCol = c.kind === "prop" ? c.color : col;
        const completes = SETS[effCol] && (SETS[effCol].size - propsIn(sp, effCol).length === 1) ? 100 : 0;
        const score = completes + (c.value || 0);
        if (score > bestScore) { bestScore = score; best = { card: c, col }; }
      });
      resolveMarketCrash(g, t, ef.src, best.card.id);
    }
  } else if (ef.type === "toughluck") {
    // Take ALL cards of the named type from the target's hand into the attacker's hand.
    const tp = g.players[t], sp = g.players[ef.src];
    const match = (c) => ef.cardType === "property" ? (c.kind === "prop" || c.kind === "wild")
      : ef.cardType === "money" ? c.kind === "money"
      : (c.kind === "action" || c.kind === "rent");
    const taken = tp.hand.filter(match);
    tp.hand = tp.hand.filter((c) => !match(c));
    taken.forEach((c) => sp.hand.push(c));
    if (taken.length) {
      log(g, `😤 ${sp.name} calls Tough Luck — takes ${taken.length} ${ef.cardType} card${taken.length > 1 ? "s" : ""} from ${tp.name}'s hand.`);
      announce(g, { kind: "result", actor: ef.src, target: t, impact: `😤 ${sp.name} grabbed ${taken.length} ${ef.cardType} card${taken.length > 1 ? "s" : ""} from ${tp.name}'s hand!` });
    } else {
      log(g, `😤 ${sp.name} calls Tough Luck on ${ef.cardType} — but ${tp.name}'s hand had none. Whiff!`);
      announce(g, { kind: "result", actor: ef.src, target: t, impact: `😤 Tough Luck whiffed — no ${ef.cardType} cards in ${tp.name}'s hand` });
    }
  } else if (ef.type === "repossession") {
    // Target keeps ONE property; the rest are given away. Bot targets decide inline;
    // human targets get a "pick what to keep" prompt.
    const tp = g.players[t];
    const allProps = [];
    ORDER.forEach((col) => (tp.props[col] || []).forEach((c) => { if (c.kind === "prop" || c.kind === "wild") allProps.push({ card: c, col }); }));
    if (allProps.length <= 1) {
      log(g, `${tp.name} has nothing extra to repossess.`);
    } else if (!tp.isBot) {
      g.inter = { kind: "repokeep", payerIdx: t };
      return "wait";
    } else {
      // Bot keeps the property in its most-developed color.
      const keep = allProps.sort((a, b) => propsIn(tp, b.col).length - propsIn(tp, a.col).length)[0];
      resolveRepossession(g, t, ef.src, keep.card.id);
    }
  } else if (ef.type === "taxcollector") {
    // Target keeps ONE bank card; the rest are given away.
    const tp = g.players[t];
    if ((tp.bank || []).length <= 1) {
      log(g, `${tp.name}'s bank is too small to tax.`);
    } else if (!tp.isBot) {
      g.inter = { kind: "taxkeep", payerIdx: t };
      return "wait";
    } else {
      const keep = [...tp.bank].sort((a, b) => b.value - a.value)[0]; // bot keeps its biggest bill
      resolveTaxCollector(g, t, ef.src, keep.id);
    }
  } else if (ef.type === "forceddebt") {
    // Take one of the target's debt chips directly — they owe the attacker a hand card next turn.
    const tp = g.players[t], sp = g.players[ef.src];
    if ((tp.debtChips || 0) > 0) {
      tp.debtChips--;
      tp.owedChips = tp.owedChips || [];
      tp.owedChips.push({ to: ef.src });
      log(g, `⛓️ ${sp.name} forces ${tp.name} into debt — a hand card is owed next turn.`);
      announce(g, { kind: "result", actor: ef.src, target: t, impact: `⛓️ ${sp.name} took a debt chip from ${tp.name}!` });
    } else {
      log(g, `${tp.name} has no debt chips left to take.`);
    }
  } else if (ef.type === "unfairtrade") {
    // Swap the two players' entire Banks.
    const tp = g.players[t], sp = g.players[ef.src];
    const mine = sp.bank || [], theirs = tp.bank || [];
    sp.bank = theirs; tp.bank = mine;
    const myTot = mine.reduce((s, c) => s + c.value, 0), thTot = theirs.reduce((s, c) => s + c.value, 0);
    log(g, `🔀 ${sp.name} swaps banks with ${tp.name} ($${myTot}M ↔ $${thTot}M).`);
    announce(g, { kind: "result", actor: ef.src, target: t, impact: `🔀 ${sp.name} swapped banks with ${tp.name}` });
  } else {
    const payer = g.players[t];
    const assets = payAssets(payer);
    const tot = assets.reduce((s, a) => s + a.card.value, 0);
    if (tot === 0) {
      const hasRainbow = ORDER.some((col) => (payer.props[col] || []).some((c) => c.kind === "wild" && c.colors === "all"));
      log(g, `${payer.name} has nothing of value to pay${ef.amount != null ? ` (owed $${ef.amount}M)` : ""}.${hasRainbow ? " Their Rainbow Wild is worth $0 and can't be used as payment." : ""}`);
      giveDebtChipIfShort(g, t, ef.src, ef.amount || 0);
    }
    else if (payer.isBot) {
      const picks = botPay(payer, ef.amount);
      const paid = picks.reduce((s, a) => s + a.card.value, 0);
      // Break the payment down so it's clear what actually landed in the bank
      // versus what came across as property (which goes to your table, not bank).
      const cashPaid = picks.filter((a) => a.card.kind === "money" || a.card.kind === "action").reduce((s, a) => s + a.card.value, 0);
      const propPicks = picks.filter((a) => a.card.kind === "prop" || a.card.kind === "wild");
      transferAssets(g, t, ef.src, picks);
      let detail = "";
      if (cashPaid > 0 && propPicks.length) detail = ` ($${cashPaid}M cash + ${propPicks.length} propert${propPicks.length === 1 ? "y" : "ies"})`;
      else if (propPicks.length && !cashPaid) detail = ` (in property, not cash)`;
      // If they couldn't cover the full debt, say so — otherwise a short payment
      // looks like money went missing when really they had nothing left to give.
      const shortfall = ef.amount != null ? ef.amount - paid : 0;
      const shortNote = shortfall > 0 ? ` — that's all they had (owed $${ef.amount}M, short $${shortfall}M)` : "";
      log(g, `💸 ${payer.name} pays ${g.players[ef.src].name} $${paid}M${detail}${shortNote}.`);
      announce(g, { kind: "result", actor: ef.src, target: t, impact: `💸 ${payer.name} paid ${g.players[ef.src].name} $${paid}M${detail}${shortNote}` });
      transfer(g, { fromIdx: t, toIdx: ef.src, dir: "money", label: `$${paid}M` });
      giveDebtChipIfShort(g, t, ef.src, shortfall);
    } else {
      g.inter = { kind: "pay", payerIdx: t, amount: ef.amount, src: ef.src };
      return "wait";
    }
  }
  ef.queue.shift();
  ef.jsn = null;
  checkWin(g);
  // Chain fully drained: clear pend NOW. Leaving an empty-queue husk behind
  // wedges anything that treats "pend exists" as "action still resolving"
  // (the endTurn guard), because nothing re-calls stepOnce on a human's turn.
  if (g.pend && !g.pend.queue.length) { g.pend = null; return "done"; }
  return (g.pend && g.pend.queue.length && !g.inter && g.winner == null) ? "more" : "done";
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
  // No Mercy: settle debt chips before playing. Humans get a prompt; bots settle in botStep.
  if (g.ruleset === "nomercy" && (p.owedChips || []).length > 0 && p.hand.length > 0 && !p.isBot) {
    g.inter = { kind: "debtchip", payerIdx: g.cur, to: p.owedChips[0].to, remaining: p.owedChips.length };
  }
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
// Genius defense: block any steal of a property, any deal breaker, and big money
// demands — but only when blocking is worth the JSN (always worth it vs set/prop theft).
function botWantsJSN(ef, g, meIdx) {
  if (ef.type === "break") return true;          // never let a full set be stolen
  if (ef.type === "sly" || ef.type === "forced") return true; // protect properties
  if (ef.type === "supersly") return true;       // sweeping a whole color hurts — block it
  if (ef.type === "heist") {                      // block if our bank has something worth protecting
    const me = meIdx != null ? g.players[meIdx] : null;
    return !!(me && bankTotal(me) >= 4);
  }
  if (ef.type === "unfairtrade") {                // block if our bank is richer than theirs
    const me = meIdx != null ? g.players[meIdx] : null;
    const them = g.players[ef.src];
    return !!(me && them && bankTotal(me) > bankTotal(them));
  }
  if (ef.type === "forceddebt") {                 // giving up a hand card hurts most when the hand is thin
    const me = meIdx != null ? g.players[meIdx] : null;
    return !!(me && me.hand.length <= 3);
  }
  if (ef.type === "repossession") return true;    // losing all-but-one property is catastrophic
  if (ef.type === "marketcrash") return true;     // they pick our best property — block it
  if (ef.type === "taxcollector") {               // block when the bank is worth protecting
    const me = meIdx != null ? g.players[meIdx] : null;
    return !!(me && bankTotal(me) >= 5);
  }
  if (ef.type === "toughluck") {                  // block when our hand is loaded
    const me = meIdx != null ? g.players[meIdx] : null;
    return !!(me && me.hand.length >= 4);
  }
  if ((ef.amount || 0) >= 7) return true;        // block painful money demands (incl. Yoink $10M)
  // Block moderate demands only if paying would break one of our sets.
  if ((ef.amount || 0) >= 4 && meIdx != null) {
    const me = g.players[meIdx];
    if (bankTotal(me) < (ef.amount || 0)) return true; // would have to give up property
  }
  return false;
}
function botPay(p, amt) {
  const assets = payAssets(p);
  const total = assets.reduce((s, a) => s + a.card.value, 0);
  // If we can't cover it, hand over everything (nothing to optimize).
  if (total <= amt) return assets;

  // Value-losing preference: spend banked money before properties, and among
  // properties give up singles from incomplete sets before breaking a full set.
  const rank = (a) => {
    if (a.loc === "bank") return 0;                 // cash first
    if (!isFull(p, a.loc)) return 1;                // loose/incomplete props next
    return 2;                                       // full-set props last (worst to lose)
  };

  // Greedy that MINIMIZES overpayment: repeatedly add the asset that gets us
  // closest to (but ideally over) the target with the least waste, honoring rank.
  // First try: is there a single asset that covers it with minimal overshoot?
  const sorted = [...assets].sort((a, b) => rank(a) - rank(b) || a.card.value - b.card.value);

  // Build up from cheapest within each rank tier, but stop as soon as covered.
  // To reduce overshoot, before finalizing, drop any earlier pick that's now
  // redundant (i.e., removing it still leaves us >= amt).
  const picks = [];
  let t = 0;
  for (const a of sorted) {
    if (t >= amt) break;
    picks.push(a); t += a.card.value;
  }
  // Trim redundant picks (largest-overshoot first) while staying >= amt,
  // preferring to keep lower-rank (cash) and remove higher-rank props if possible.
  let trimmed = true;
  while (trimmed) {
    trimmed = false;
    // consider removing the pick whose removal keeps us covered and frees the most value,
    // preferring to KEEP cash and shed properties (remove highest rank first)
    let bestRemove = -1, bestScore = -Infinity;
    for (let k = 0; k < picks.length; k++) {
      if (t - picks[k].card.value >= amt) {
        // score: prefer removing higher-rank (props) and higher value
        const score = rank(picks[k]) * 1000 + picks[k].card.value;
        if (score > bestScore) { bestScore = score; bestRemove = k; }
      }
    }
    if (bestRemove >= 0) { t -= picks[bestRemove].card.value; picks.splice(bestRemove, 1); trimmed = true; }
  }
  return picks;
}

// --- Genius strategic helpers ---
// How close a player is to winning: completed sets, plus fractional progress.
function threatScore(pl) {
  let score = fullColors(pl).length * 100;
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
// Value of a color set on the board (sum of property values).
function setValue(pl, col) {
  return (pl.props[col] || []).reduce((s, x) => s + (x.value || 0), 0);
}

// Repossession: the target keeps the property with keepId; everything else on their
// table (props + wilds) is given away round-robin. Orphaned buildings are discarded.
// Market Crash: move ONE chosen property (by id) from target's table to the attacker's.
// Used by bot auto-pick and by the human crashpick prompt. Returns false if invalid.
export function resolveMarketCrash(g, tIdx, srcIdx, cardId) {
  const tp = g.players[tIdx], sp = g.players[srcIdx];
  let found = null;
  ORDER.forEach((col) => (tp.props[col] || []).forEach((c) => { if (c.id === cardId && (c.kind === "prop" || c.kind === "wild")) found = { card: c, col }; }));
  if (!found) return false;
  tp.props[found.col] = (tp.props[found.col] || []).filter((c) => c.id !== found.card.id);
  if (!tp.props[found.col].length) delete tp.props[found.col];
  const dest = found.card.kind === "prop" ? found.card.color : found.col;
  if (found.card.kind === "wild") found.card.color = dest;
  if (!sp.props[dest]) sp.props[dest] = [];
  sp.props[dest].push(found.card);
  log(g, `📉 ${sp.name} crashes the market — takes ${cardLabel(found.card)} from ${tp.name}.`);
  announce(g, { kind: "result", actor: srcIdx, target: tIdx, impact: `📉 ${sp.name} took ${cardLabel(found.card)} from ${tp.name}` });
  transfer(g, { fromIdx: tIdx, toIdx: srcIdx, dir: "property", label: cardLabel(found.card) });
  return true;
}

export function resolveRepossession(g, tIdx, srcIdx, keepId) {
  const tp = g.players[tIdx];
  const surrendered = [];
  ORDER.forEach((col) => {
    const arr = tp.props[col] || [];
    const keep = [];
    arr.forEach((c) => {
      if (c.id === keepId) { keep.push(c); return; }
      if (c.kind === "prop" || c.kind === "wild") surrendered.push({ card: c, col });
      else keep.push(c); // buildings stay for now; orphan check below
    });
    if (keep.length) tp.props[col] = keep; else delete tp.props[col];
  });
  // Orphaned buildings (piles with no props left) go to the discard.
  ORDER.forEach((col) => {
    const arr = tp.props[col] || [];
    if (arr.length && !arr.some((c) => c.kind === "prop" || c.kind === "wild")) {
      arr.forEach((c) => g.discard.push(c));
      delete tp.props[col];
    }
  });
  const gets = distributeAway(g, tIdx, surrendered);
  const detail = Object.entries(gets).map(([n, k]) => `${n} +${k}`).join(", ");
  log(g, `🚚 Repossession! ${tp.name} keeps one property — ${surrendered.length} given away${detail ? ` (${detail})` : ""}.`);
  announce(g, { kind: "result", actor: srcIdx, target: tIdx, impact: `🚚 ${tp.name} was repossessed — kept 1 property, lost ${surrendered.length}!`, big: true });
  checkWin(g);
}

// Tax Collector: the target keeps the bank card with keepId; the rest of the bank is given away.
export function resolveTaxCollector(g, tIdx, srcIdx, keepId) {
  const tp = g.players[tIdx];
  const keepCard = (tp.bank || []).find((c) => c.id === keepId);
  const surrendered = (tp.bank || []).filter((c) => c.id !== keepId).map((c) => ({ card: c, kind: "bank" }));
  tp.bank = keepCard ? [keepCard] : [];
  const gets = distributeAway(g, tIdx, surrendered);
  const detail = Object.entries(gets).map(([n, k]) => `${n} +${k}`).join(", ");
  log(g, `🧾 Tax Collector! ${tp.name} keeps one bank card — ${surrendered.length} given away${detail ? ` (${detail})` : ""}.`);
  announce(g, { kind: "result", actor: srcIdx, target: tIdx, impact: `🧾 ${tp.name} was taxed — kept 1 bank card, lost ${surrendered.length}!`, big: true });
  checkWin(g);
}

// No Mercy: distribute a target's surrendered cards among the OTHER players
// (round-robin, poorest-position first). Buildings whose pile emptied go to discard.
export function distributeAway(g, tIdx, items) {
  const recipients = g.players.map((_, x) => x).filter((x) => x !== tIdx)
    .sort((a, b) => (fullColors(g.players[a]).length - fullColors(g.players[b]).length) || (bankTotal(g.players[a]) - bankTotal(g.players[b])));
  let r = 0;
  const gets = {};
  items.forEach((it) => {
    const card = it.card;
    if (card.kind === "action") { g.discard.push(card); return; } // orphaned buildings are discarded
    const to = recipients[r % recipients.length]; r++;
    const rp = g.players[to];
    if (it.kind === "bank") rp.bank.push(card);
    else {
      const col = card.kind === "prop" ? card.color : (card.color || (Array.isArray(card.colors) ? card.colors[0] : ORDER[0]));
      if (card.kind === "wild") card.color = col;
      if (!rp.props[col]) rp.props[col] = [];
      rp.props[col].push(card);
    }
    gets[rp.name] = (gets[rp.name] || 0) + 1;
  });
  return gets;
}

// Deliver a debt-chip payoff card to the creditor: money/actions go to their bank,
// properties join their collection. The debtor takes their chip back.
export function settleOneDebtChip(g, debtorIdx, card) {
  const debtor = g.players[debtorIdx];
  const chip = (debtor.owedChips || []).shift();
  if (!chip) return;
  const creditor = g.players[chip.to];
  debtor.hand = debtor.hand.filter((x) => x.id !== card.id);
  if (card.kind === "prop") {
    if (!creditor.props[card.color]) creditor.props[card.color] = [];
    creditor.props[card.color].push(card);
  } else if (card.kind === "wild") {
    const col = card.color || (Array.isArray(card.colors) ? card.colors[0] : ORDER[0]);
    card.color = col;
    if (!creditor.props[col]) creditor.props[col] = [];
    creditor.props[col].push(card);
  } else {
    creditor.bank.push(card);
  }
  debtor.debtChips = (debtor.debtChips || 0) + 1; // chip returns to the debtor
  g.plays--; // each payoff card counts as one of the turn's 3 plays
  log(g, `⛓️ ${debtor.name} pays off a debt chip — gives ${creditor.name} ${cardLabel(card)}.`);
  announce(g, { kind: "result", actor: debtorIdx, target: chip.to, impact: `⛓️ ${debtor.name} paid off a debt chip with ${cardLabel(card)}` });
  transfer(g, { fromIdx: debtorIdx, toIdx: chip.to, dir: card.kind === "prop" || card.kind === "wild" ? "property" : "money", label: cardLabel(card) });
  checkWin(g);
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
  const leaderClose = leader != null && fullColors(g.players[leader]).length >= 2; // one set from winning

  // ---- 0. No Mercy: settle debt chips first, before any plays for ourselves. ----
  // Give the LEAST valuable hand card: never Just Say No, never a set-completing property.
  if (g.ruleset === "nomercy" && (p.owedChips || []).length > 0 && p.hand.length > 0) {
    const rank = (x) => {
      if (x.action === "justsayno") return 99;                       // never give away defense
      if (x.kind === "prop" && SETS[x.color].size - propsIn(g.players[p.owedChips[0].to], x.color).length === 1) return 90; // would complete THEIR set
      if (x.kind === "prop" || x.kind === "wild") return 50 + x.value; // keep properties if possible
      return x.value;                                                 // cheapest money/action first
    };
    const card = [...p.hand].sort((a, b) => rank(a) - rank(b))[0];
    settleOneDebtChip(g, i, card);
    return true;
  }

  // ---- 1. Pass Go is almost free value: more cards = more options. Always play it. ----
  let c = p.hand.find((x) => x.action === "passgo");
  if (c) { removeHand(p, c.id); g.discard.push(c); draw(g, i, 2); g.plays--; log(g, `${p.name} plays Pass Go.`); announce(g, { kind: "passgo", actor: i, impact: "Draws 2 cards" }); return true; }

  // ---- 2. Complete/advance our own sets: play the property that helps most. ----
  // Priority: a property that COMPLETES a set > one that gets closest > highest value.
  const propsHand = p.hand.filter((x) => x.kind === "prop").sort((a, b) => {
    const needA = SETS[a.color].size - propsIn(p, a.color).length;
    const needB = SETS[b.color].size - propsIn(p, b.color).length;
    const completesA = needA === 1 ? 1 : 0, completesB = needB === 1 ? 1 : 0;
    return completesB - completesA || needA - needB || b.value - a.value;
  });
  if (propsHand[0]) { c = propsHand[0]; removeHand(p, c.id); placeProp(p, c, g, i); g.plays--; log(g, `${p.name} plays ${cardLabel(c)}.`); checkWin(g); return true; }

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
    removeHand(p, c.id); placeProp(p, c, g, i); g.plays--;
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
      const score = v + isLeader * 8 + (fullColors(g.players[o]).length >= 2 ? 15 : 0);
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
        if (isFull(op, col)) return; // can't steal from a complete set (needs deal breaker)
        propsIn(op, col).forEach((card) => {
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
      // give away our lowest-value property from an incomplete, non-started-elsewhere set
      let give = null;
      ORDER.forEach((col) => {
        if (isFull(p, col)) return;
        propsIn(p, col).forEach((card) => {
          if (card.kind !== "prop") return;
          if (!give || card.value < give.card.value) give = { col, card };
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

  // ---- 8b. No Mercy cards (only present in nomercy deck) ----
  // Yoink!: like Debt Collector but $10M — target the richest opponent who can pay something.
  c = p.hand.find((x) => x.action === "yoink");
  if (c) {
    const target = (leader != null && bankTotal(g.players[leader]) >= 3)
      ? leader : [...others].sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0];
    if (target != null && bankTotal(g.players[target]) >= 2) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} plays Yoink! on ${g.players[target].name} — $10M owed.`);
      announce(g, { kind: "yoink", actor: i, target, impact: "$10M please!" });
      g.pend = { type: "debt", src: i, amount: 10, queue: [target] };
      step(g); return true;
    }
  }
  // Pass Go, Go, Go!: draw to 7 when our hand is running low.
  c = p.hand.find((x) => x.action === "passgogogo");
  if (c && p.hand.length <= 4) {
    removeHand(p, c.id); g.discard.push(c); g.plays--;
    const need = Math.max(0, 7 - p.hand.length);
    if (need) draw(g, i, need);
    log(g, `${p.name} plays Pass Go, Go, Go! — draws to 7.`);
    announce(g, { kind: "passgogogo", actor: i, impact: "Draws to 7 cards" });
    return true;
  }
  // Heist: rob a bank card from everyone, worth it if the table has cash.
  c = p.hand.find((x) => x.action === "heist");
  if (c) {
    const richTargets = others.filter((o) => (g.players[o].bank || []).length > 0);
    const potentialLoot = richTargets.reduce((s, o) => s + Math.max(...(g.players[o].bank.map((b) => b.value))), 0);
    if (richTargets.length >= 1 && potentialLoot >= 4) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} pulls a Heist on the whole table!`);
      announce(g, { kind: "heist", actor: i, impact: "Robbing every bank!", big: true });
      g.pend = { type: "heist", src: i, queue: richTargets };
      step(g); return true;
    }
  }
  // Super Sly Deal: sweep the color where opponents hold the most cards (favor set-completing).
  c = p.hand.find((x) => x.action === "supersly");
  if (c) {
    let bestCol = null, bestCount = 0;
    ORDER.forEach((col) => {
      let cnt = 0;
      others.forEach((o) => {
        (g.players[o].props[col] || []).forEach((x) => { if (x.kind === "prop" || x.kind === "wild") cnt++; });
      });
      // prefer colors that help us complete a set we've started
      const bonus = (propsIn(p, col).length > 0 && !isFull(p, col)) ? 2 : 0;
      if (cnt + bonus > bestCount) { bestCount = cnt + bonus; bestCol = col; }
    });
    if (bestCol && bestCount >= 2) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} plays Super Sly Deal on ${SETS[bestCol].label}!`);
      announce(g, { kind: "supersly", actor: i, impact: `Sweeps all ${SETS[bestCol].label}!`, big: true });
      g.pend = { type: "supersly", src: i, color: bestCol, queue: [...others] };
      step(g); return true;
    }
  }
  // Unfair Trade: swap banks if an opponent's bank is meaningfully richer than ours.
  c = p.hand.find((x) => x.action === "unfairtrade");
  if (c && (p.bank || []).length > 0) {
    const richest = [...others].sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0];
    if (richest != null && bankTotal(g.players[richest]) >= bankTotal(p) + 4) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} forces an Unfair Trade with ${g.players[richest].name}.`);
      announce(g, { kind: "unfairtrade", actor: i, target: richest, impact: "Swapping banks!" });
      g.pend = { type: "unfairtrade", src: i, queue: [richest] };
      step(g); return true;
    }
  }

  // Forced Debt: chain the leader into debt (they lose a hand card + tempo).
  c = p.hand.find((x) => x.action === "forceddebt");
  if (c) {
    const target = leader != null && (g.players[leader].debtChips || 0) > 0
      ? leader
      : others.find((o) => (g.players[o].debtChips || 0) > 0);
    if (target != null) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `${p.name} plays Forced Debt on ${g.players[target].name}.`);
      announce(g, { kind: "forceddebt", actor: i, target, impact: "Chained into debt!" });
      g.pend = { type: "forceddebt", src: i, queue: [target] };
      step(g); return true;
    }
  }
  // Shack: +$5M rent on our most loaded color (one shack per color pile).
  c = p.hand.find((x) => x.action === "shack");
  if (c) {
    const elig = ORDER.filter((col) => propsIn(p, col).length > 0 && !bldsIn(p, col).some((b) => b.action === "shack"))
      .sort((a, b) => propsIn(p, b).length - propsIn(p, a).length);
    if (elig[0] && propsIn(p, elig[0]).length >= 2) {
      removeHand(p, c.id); p.props[elig[0]].push(c); g.plays--;
      log(g, `${p.name} adds a Shack to ${SETS[elig[0]].label} (+$5M rent).`);
      announce(g, { kind: "shack", actor: i, impact: `Shack on ${SETS[elig[0]].label} — +$5M rent` });
      return true;
    }
  }

  // Go Again: play as our LAST action for a whole fresh turn.
  c = p.hand.find((x) => x.action === "goagain");
  if (c && g.plays === 1) {
    removeHand(p, c.id); g.discard.push(c);
    g.plays = 3; draw(g, i, 2);
    log(g, `🔄 ${p.name} plays Go Again — takes another turn!`);
    announce(g, { kind: "goagain", actor: i, impact: "Takes another turn!", big: true });
    return true;
  }
  // Market Crash: take a property from everyone — best when it completes our sets.
  c = p.hand.find((x) => x.action === "marketcrash");
  if (c) {
    const targets = others.filter((o) => ORDER.some((col) => (g.players[o].props[col] || []).some((x) => x.kind === "prop" || x.kind === "wild")));
    const completesUs = targets.some((o) => ORDER.some((col) => {
      const effNeed = SETS[col].size - propsIn(p, col).length;
      return effNeed === 1 && (g.players[o].props[col] || []).some((x) => x.kind === "prop" || x.kind === "wild");
    }));
    if (targets.length >= 2 || completesUs) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `📉 ${p.name} plays Market Crash on the whole table!`);
      announce(g, { kind: "marketcrash", actor: i, impact: "Takes a property from everyone!", big: true });
      g.pend = { type: "marketcrash", src: i, queue: targets };
      step(g); return true;
    }
  }
  // Tough Luck: raid the leader's hand — property if they're close to winning, else money.
  c = p.hand.find((x) => x.action === "toughluck");
  if (c) {
    const target = leader != null ? leader : [...others].sort((a, b) => g.players[b].hand.length - g.players[a].hand.length)[0];
    if (target != null && g.players[target].hand.length >= 3) {
      const cardType = leaderClose ? "property" : "money";
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `😤 ${p.name} calls Tough Luck on ${g.players[target].name} — naming ${cardType}.`);
      announce(g, { kind: "toughluck", actor: i, target, impact: `Grabbing all ${cardType} cards!` });
      g.pend = { type: "toughluck", src: i, cardType, queue: [target] };
      step(g); return true;
    }
  }
  // Repossession: dismantle the leader when they've built up a big spread.
  c = p.hand.find((x) => x.action === "repossession");
  if (c && leader != null) {
    const lp = g.players[leader];
    const propCount = ORDER.reduce((s, col) => s + propsIn(lp, col).length, 0);
    if (propCount >= 4) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `🚚 ${p.name} plays Repossession on ${lp.name}!`);
      announce(g, { kind: "repossession", actor: i, target: leader, impact: "Keep one property — lose the rest!", big: true });
      g.pend = { type: "repossession", src: i, queue: [leader] };
      step(g); return true;
    }
  }
  // Tax Collector: gut the richest bank on the table.
  c = p.hand.find((x) => x.action === "taxcollector");
  if (c) {
    const richest = [...others].sort((a, b) => bankTotal(g.players[b]) - bankTotal(g.players[a]))[0];
    if (richest != null && bankTotal(g.players[richest]) >= 6 && (g.players[richest].bank || []).length >= 2) {
      removeHand(p, c.id); g.discard.push(c); g.plays--;
      log(g, `🧾 ${p.name} sends the Tax Collector after ${g.players[richest].name}!`);
      announce(g, { kind: "taxcollector", actor: i, target: richest, impact: "Keep one bank card — lose the rest!", big: true });
      g.pend = { type: "taxcollector", src: i, queue: [richest] };
      step(g); return true;
    }
  }

  // ---- 9. House/Hotel: boost rent on our biggest complete set. ----
  c = p.hand.find((x) => x.action === "house" || x.action === "hotel");
  if (c) {
    const eligible = fullColors(p).filter((col) => {
      if (col === "transit" || col === "utility") return false;
      const hasHouse = bldsIn(p, col).some((b) => b.action === "house");
      const hasHotel = bldsIn(p, col).some((b) => b.action === "hotel");
      return c.action === "house" ? !hasHouse : hasHouse && !hasHotel;
    }).sort((a, b) => setValue(p, b) - setValue(p, a));
    if (eligible[0]) {
      removeHand(p, c.id); p.props[eligible[0]].push(c); g.plays--;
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
  // Randomize who goes first (previously always the game creator / seat 0).
  const firstPlayer = Math.floor(Math.random() * players.length);
  const ruleset = opts.ruleset === "nomercy" ? "nomercy" : "classic";
  const g = { players, deck: buildDeck(ruleset), discard: [], cur: firstPlayer, plays: 3, log: [], pend: null, inter: null, winner: null,
    ruleset,
    botLevel: ["easy", "medium", "hard"].includes(opts.botLevel) ? opts.botLevel : "medium",
    adultMode: !!opts.adultMode };
  // No Mercy: each player starts with 3 debt chips they can be forced to hand out.
  if (ruleset === "nomercy") players.forEach((p) => { p.debtChips = 3; p.owedChips = []; });
  g.totalCards = g.deck.length;
  players.forEach((_, i) => draw(g, i, 5));
  draw(g, firstPlayer, 2); // starting player draws their opening 2 cards
  g.turnActorName = players[firstPlayer].name;
  g.turnActions = [];
  log(g, `🎲 ${players[firstPlayer].name} goes first!`);
  log(g, `— ${players[firstPlayer].name}'s turn —`);
  // Prominent on-screen banner announcing who leads off, shown before the first play.
  banner(g, { title: `${players[firstPlayer].name} goes first!`, subtitle: "Coin toss decided the lead-off", emoji: "🎲", big: true });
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
    log: g.log,
    announce: g.announce || null,
    recap: g.recap || null,
    transfer: g.transfer || null,
    winReplay: g.winReplay || null,
    adultMode: !!g.adultMode,
    ruleset: g.ruleset || "classic",
    winner: g.winner,
    inter: g.inter,
    pend: g.pend ? { type: g.pend.type, src: g.pend.src, amount: g.pend.amount || 0, target: g.pend.queue?.[0] } : null,
    canUndoBank: !!(g.lastBank && g.lastBank.seat === playerIdx && g.cur === playerIdx && g.winner == null && !g.inter),
    players: g.players.map((p, i) => ({
      name: p.name, isBot: p.isBot, connected: p.connected,
      handCount: p.hand.length,
      bank: p.bank, props: p.props,
      debtChips: p.debtChips != null ? p.debtChips : null,
      owedChips: p.owedChips ? p.owedChips.length : 0,
      hand: i === playerIdx ? p.hand : undefined,
    })),
  };
}
