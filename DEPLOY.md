# Pompano Deal — Online Multiplayer

Live, worldwide multiplayer for Pompano Deal. One person hosts a room, everyone
else joins with a 4-letter code or an invite link, exactly like Jackbox/Quiplash.
2 to 5 players, and the host can add AI bots to fill empty seats.

The server runs the real game engine, so nobody can cheat by editing their browser:
each player only ever receives their own hand.

---

## What's in here

- `server.js` — the game server (Express + Socket.IO). Generates room codes,
  runs the authoritative game, relays moves.
- `engine.js` — the Pompano Deal rules engine (server-side, can't be tampered with).
- `public/index.html` — the whole client: lobby + cartoon game UI. Served by the server.
- `render.yaml`, `railway.json`, `Procfile`, `.nvmrc` — deploy configs.

You do NOT upload this to your GoDaddy WordPress folder — that folder can't run
Node. This is a small app that lives on a free Node host. Your hidden
`ctrlaltelite.io/pompano/` page can stay as-is, or later link out to this.

---

## Fastest deploy — Render (free, ~5 minutes)

1. Put this folder in a GitHub repo:
   - Create a new repo at github.com (e.g. `pompano-deal-online`).
   - Upload all these files to it (drag-and-drop in the GitHub web UI works:
     "Add file" → "Upload files"). Do NOT upload `node_modules`.

2. Go to https://render.com and sign up (free, can use your GitHub login).

3. Click **New +** → **Blueprint**. Pick your repo. Render reads `render.yaml`
   and configures everything automatically. Click **Apply**.

4. Wait ~2 minutes for the first build. Render gives you a public URL like
   `https://pompano-deal.onrender.com`.

5. Open that URL. That's your game. Share it with anyone, anywhere.

Note on Render free tier: the server "sleeps" after 15 minutes of no activity and
takes ~30 seconds to wake on the next visit. Fine for family game night. If you
want it always-on, Render's paid tier (or Railway) removes the sleep.

---

## Alternative — Railway (no sleep, small monthly credit)

1. Same GitHub repo step as above.
2. Go to https://railway.app, sign in with GitHub.
3. **New Project** → **Deploy from GitHub repo** → pick the repo.
4. Railway auto-detects Node and uses `railway.json`. It deploys and gives you a URL.
5. Under the service's **Settings → Networking**, click **Generate Domain** to get
   a public `https://...up.railway.app` address.

---

## Using a custom subdomain (optional, e.g. play.ctrlaltelite.io)

Once deployed and you have the host's URL:

1. In Render (Settings → Custom Domains) or Railway (Settings → Networking),
   add `play.ctrlaltelite.io`. It shows you a CNAME target.
2. In GoDaddy DNS for ctrlaltelite.io, add a CNAME record:
   - Name/Host: `play`
   - Value/Points to: the target they gave you
3. Wait a few minutes. `https://play.ctrlaltelite.io` now serves the game with SSL.

---

## How a game works

1. Host opens the URL, types a name, taps **Create a Game**. Gets a code (e.g. `7PQ5`).
2. Host shares the code or the invite link (both copy buttons are in the lobby).
3. Friends open the link (or type the code on the home screen) and tap **Join**.
4. Host taps **🤖 Add bot** for any empty seats they want filled.
5. Host taps **Start Game**. Everyone plays on their own device, live.
6. First to 3 complete sets wins. Host can start a fresh room afterward.

Max 5 players (humans + bots combined). If someone's connection drops mid-game,
their seat is marked "away"; if they reload the page they'd start fresh (a future
enhancement is seat reconnection by token — see below).

---

## Run it locally first (optional sanity check)

Requires Node 18+.

```
npm install
npm start
```

Then open http://localhost:3000 in two browser tabs (or your phone on the same
Wi-Fi using your computer's local IP) to test create/join.

---

## Known limits / possible next steps

- **Reconnect:** a dropped player can't currently rejoin the same seat. Adding a
  rejoin token is straightforward if you want it.
- **Rooms are in memory:** if the server restarts, active rooms clear. Fine for
  casual play; a database would make rooms durable.
- **Spectators, chat, emotes, sound effects:** all easy adds on this foundation.
