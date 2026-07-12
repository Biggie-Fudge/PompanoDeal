/**
 * uiEnhancements.js
 * Pompano Deal - Four UI enhancements (July 2026)
 *
 *  1. Full-screen animation when a Just Say No counters another
 *     Just Say No ("Not Today" / "Boom Shakalaka")
 *  2. Stars in the player status bar for completed sets
 *  3. Rainbow wild indicator in the player status area
 *  4. Railroad color change is in uiEnhancements.css
 *
 * CLAUDE CODE INSTRUCTION: wire the three functions below into the
 * existing engine and status bar component. Pair with
 * uiEnhancements.css. Hook points are marked HOOK.
 */

/* ------------------------------------------------------------------
 * 1. JUST SAY NO COUNTER ANIMATION
 * ------------------------------------------------------------------
 * The engine already resolves JSN chains (JSN, counter-JSN, counter-
 * counter-JSN). Track chain depth on the pending action:
 *
 *   HOOK: wherever a JSN is applied to a pending action, increment
 *   pendingAction.jsnChainDepth (starts at 0). Then call:
 *     maybeShowJsnCounter(pendingAction, playerName)
 *
 * Depth 1 = normal JSN (no special animation, existing behavior).
 * Depth 2+ = a JSN countering a JSN. Full-screen takeover like the
 * Deal Breaker animation.
 */

const JSN_COUNTER_PHRASES = ['NOT TODAY', 'BOOM SHAKALAKA'];

function maybeShowJsnCounter(pendingAction, playerName) {
  const depth = pendingAction.jsnChainDepth || 0;
  if (depth < 2) return false;
  const phrase = JSN_COUNTER_PHRASES[Math.floor(Math.random() * JSN_COUNTER_PHRASES.length)];
  showJsnCounterOverlay(phrase, playerName);
  return true;
}

/**
 * Renders the overlay. If the game has an existing full-screen
 * announcement system (Deal Breaker), prefer routing through that
 * with these phrase/subtitle values. This standalone version matches
 * the game's dark teal aesthetic and self-removes.
 */
function showJsnCounterOverlay(phrase, playerName) {
  const overlay = document.createElement('div');
  overlay.className = 'jsn-counter-overlay';
  overlay.innerHTML = `
    <div class="jsn-counter-inner">
      <div class="jsn-counter-icon">&#128683;&#128683;</div>
      <div class="jsn-counter-phrase">${phrase}</div>
      <div class="jsn-counter-sub">${playerName} counters the Just Say No!</div>
    </div>`;
  document.body.appendChild(overlay);
  // Match Deal Breaker timing; adjust if that animation runs longer
  setTimeout(() => overlay.classList.add('jsn-out'), 1900);
  setTimeout(() => overlay.remove(), 2400);
}

/* ------------------------------------------------------------------
 * 2. COMPLETED SET STARS IN PLAYER STATUS BAR
 * ------------------------------------------------------------------
 * HOOK: in the player status bar component (the row with avatar,
 * name, "bank $22M", play dots, End Turn), insert the HTML from
 * renderSetStars(table) right after the bank amount. Re-render
 * whenever table state changes (same trigger that updates bank).
 *
 * 3 stars wins, so the display is 3 slots: earned stars gold and
 * filled, remaining slots dim outlines. At 2 sets the stars pulse
 * as a "game point" warning so everyone can see who is about to win.
 */

function renderSetStars(table, setsToWin = 3) {
  const complete = table.piles.filter(p => p.isComplete).length;
  const gamePoint = complete >= setsToWin - 1 && complete < setsToWin;
  let html = `<span class="set-stars${gamePoint ? ' game-point' : ''}" `
           + `title="${complete} of ${setsToWin} sets complete">`;
  for (let i = 0; i < setsToWin; i++) {
    html += i < complete
      ? '<span class="set-star earned">&#9733;</span>'
      : '<span class="set-star empty">&#9734;</span>';
  }
  html += '</span>';
  return html;
}

/* ------------------------------------------------------------------
 * 3. RAINBOW WILD INDICATOR IN PLAYER STATUS AREA
 * ------------------------------------------------------------------
 * HOOK: same status bar component. Insert renderRainbowIndicator()
 * next to the set stars. Shows one rainbow chip per rainbow wild
 * that player has on the table, so at a glance everyone knows whose
 * sets contain a stealable rainbow wild. Reuses the conic-gradient
 * chip look from the on-card marker.
 */

function renderRainbowIndicator(table) {
  const count = table.piles.reduce((n, pile) =>
    n + pile.cards.filter(c => c.type === 'wild_rainbow').length, 0);
  if (count === 0) return '';
  let chips = '';
  for (let i = 0; i < count; i++) {
    chips += '<span class="rainbow-chip" title="Rainbow wild in play"></span>';
  }
  return `<span class="rainbow-indicator">${chips}</span>`;
}

module.exports = {
  maybeShowJsnCounter,
  showJsnCounterOverlay,
  renderSetStars,
  renderRainbowIndicator,
  JSN_COUNTER_PHRASES,
};
