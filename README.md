# Emilia’s Dino Escape

A 3D browser game based on an idea by Emilia. Play as the runner and escape the dinosaur by dodging obstacles, jumping, and ducking. In online multiplayer, one player runs and the other controls the dinosaur.

[Play Emilia’s Dino Escape](https://emilias-dino-escape.pages.dev/)

## Controls

| Action | Keyboard |
| --- | --- |
| Move left or right | Left / Right arrows or A / D |
| Jump | Up arrow, W, or Space |
| Duck | Down arrow or S |

Phones and tablets have on-screen controls. To play online, create a room and share the room code with the other player.

## Run locally

From the repository folder, run `python3 -m http.server 8000` and open [localhost:8000/dinosaur-escape.html](http://localhost:8000/dinosaur-escape.html). The game loads Three.js from a CDN. Local single-player needs only the static page. Online rooms also need the Cloudflare WebSocket backend.

## Project files

- [dinosaur-escape.html](dinosaur-escape.html) — game client
- [sites/emilias-dino-escape/dist/index.html](sites/emilias-dino-escape/dist/index.html) — static site entry point
- [pages-multiplayer.mjs](pages-multiplayer.mjs) — static asset and room request routing
- [multiplayer-worker.mjs](multiplayer-worker.mjs) — room backend using Cloudflare Durable Objects
- [Next-version specification](docs/next-version-specification.md)
