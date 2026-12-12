# Hello Mario

A small, playable side-scrolling platformer that runs in a desktop browser. There is no build step and no install required to play.

This is an original hello-world game in the classic platformer style. It does not use Nintendo's characters, art, audio, or level data.

## Play

**GitHub Pages:** [https://connect-world-1985-ai.github.io/2026-12-12-hello-mario/](https://connect-world-1985-ai.github.io/2026-12-12-hello-mario/)

**On your computer**, open `index.html` in a desktop browser.

Or serve the repository folder with any static file server:

```bash
python3 -m http.server 8080
```

Then open [http://127.0.0.1:8080/](http://127.0.0.1:8080/).

`index.html` lives at the repository root. Styles and scripts use relative paths (`css/style.css`, `js/game.js`), so the same files work when the site is hosted under `/2026-12-12-hello-mario/` on GitHub Pages.

## How to play

Reach the flagpole at the end of the level.

- Run along the ground and jump across the pits.
- Coins are worth 100 points. Every 20 coins grants an extra life.
- Gold `?` blocks release a coin when you bump them from below.
- Purple nibs patrol the ground. Jump on them to stomp them (200 points). Touching one from the side costs a life.
- Green pipes are solid. Jump early so you sail over them.
- Falling into a pit costs a life and returns you to the last safe stretch of ground.
- You start with 3 lives. Lose them all and the game is over.
- Touch the flagpole to win.

Hold jump for a higher leap and release early for a short hop. Jumps still forgive you for a brief moment after you step off a ledge.

## Controls

| Action | Keys |
| --- | --- |
| Move left / right | Arrow keys, or `A` / `D` |
| Jump | `Space`, `Up` arrow, or `W` |
| Restart | `R`, or the on-screen **Restart** button |

The same restart control works from the win screen and the game over screen. Click the game once if your browser has not focused the page yet.

## Project layout

- `index.html` — page, canvas, and restart button
- `css/style.css` — layout and win / game-over panel
- `js/game.js` — the whole game: level, physics, drawing, and sound
- `.nojekyll` — tells GitHub Pages to serve the files as-is

Everything is drawn on the canvas. There are no image files to download. Jump, coin, and win sounds are generated in the browser after your first key press or click.

## Optional check

Playing does not need Node. To repeat the headless browser check:

```bash
npm install
npm run verify
```

That serves the folder, drives the game with a real keyboard in headless Chrome, and checks rendering, movement, jumping, the win screen, restart, and game over.
