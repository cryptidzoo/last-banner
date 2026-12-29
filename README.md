# Last Banner

A 3D far-future sandbox battle game with 36 factions, 477 battlefields across 36 worlds, city sieges, fleet battles in space, a 20-battle story campaign, a 61-battle Republic campaign, conquest, and multiplayer battles for up to four players.

## Play

Open the GitHub Pages link for this repository: https://cryptidzoo.github.io/last-banner/

For multiplayer, every player opens the same link and goes to **Multiplayer**. One player opens a table, the others sit down and mark themselves ready, and the host begins the battle. No account is needed. Multiplayer connects browsers directly using Trystero and public Nostr relays; some strict networks may prevent a connection.

Progress is saved in your own browser.

## Files

- `index.html` and `style.css` — the game page and styling
- `js/` — game code and faction models
- `js/room-shim.js` and `js/vendor/` — peer-to-peer multiplayer
- `img/` — game artwork
- `font/` — fonts and their licenses

Run locally with `python3 -m http.server` from this folder.
