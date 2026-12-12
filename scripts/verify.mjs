import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifacts = process.env.ARTIFACTS_DIR || "/opt/cursor/artifacts";
const port = Number(process.env.PORT || 4173);
const chromePath = process.env.CHROME_PATH || "/usr/local/bin/google-chrome";
const base = `http://127.0.0.1:${port}/`;

fs.mkdirSync(artifacts, { recursive: true });

function assertRelativePaths() {
  const files = ["index.html", "css/style.css", "js/game.js"];
  const problems = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    if (/(?:src|href)\s*=\s*["']\//.test(text) || /url\(\s*["']?\//.test(text)) {
      problems.push(file);
    }
  }
  if (!fs.existsSync(path.join(root, "index.html"))) problems.push("missing index.html");
  if (problems.length) {
    throw new Error("Root-absolute paths or missing index: " + problems.join(", "));
  }
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      try {
        const res = await fetch(base);
        if (res.ok) {
          resolve();
          return;
        }
      } catch {
        /* not up yet */
      }
      if (Date.now() - started > 8000) {
        reject(new Error("Static server did not start"));
        return;
      }
      setTimeout(tick, 100);
    };
    tick();
  });
}

async function releaseKeys(page) {
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "Space", "KeyA", "KeyD", "KeyW", "KeyR"]) {
    await page.keyboard.up(key);
  }
}

async function snap(page) {
  return page.evaluate(() => window.HELLO_MARIO.snapshot());
}

async function decide(page) {
  return page.evaluate(() => {
    const s = window.HELLO_MARIO.snapshot();
    const probe = window.HELLO_MARIO.probe;
    const p = s.player;
    const foot = p.y + p.h + 2;
    const chest = p.y + 6;
    let wall = false;
    for (const dist of [20, 40, 64]) {
      if (probe(p.x + p.w + dist, chest) || probe(p.x + p.w + dist, p.y + p.h - 8)) wall = true;
    }
    const ahead = p.x + p.w + 18;
    const floor =
      probe(ahead, foot) ||
      probe(ahead, foot + 36) ||
      probe(ahead, foot + 72) ||
      probe(ahead, foot + 110);
    const pit = !floor;
    const enemy = s.enemies.some((e) => {
      const dx = e.x - (p.x + p.w);
      return dx > -6 && dx < 86 && Math.abs(e.y - p.y) < 70;
    });
    return {
      mode: s.mode,
      x: p.x,
      y: p.y,
      vx: p.vx,
      lives: s.lives,
      coins: s.coins,
      score: s.score,
      onGround: p.onGround,
      jump: !!(p.onGround && (wall || pit || enemy)),
      spawnX: s.spawnX,
      frames: s.frames,
    };
  });
}

async function main() {
  assertRelativePaths();
  const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: root,
    stdio: "ignore",
  });
  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];
  let browser;
  const report = {
    ok: false,
    base,
    consoleErrorCount: 0,
    pageErrorCount: 0,
    httpErrorCount: 0,
  };

  try {
    await waitForServer();
    for (const rel of ["", "css/style.css", "js/game.js"]) {
      const res = await fetch(base + rel);
      if (!res.ok) httpErrors.push(`${rel || "/"} -> ${res.status}`);
    }

    browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("response", (res) => {
      const url = res.url();
      if (url.startsWith(base) && res.status() >= 400) httpErrors.push(`${url} -> ${res.status()}`);
    });

    await page.goto(base, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.HELLO_MARIO && window.HELLO_MARIO.snapshot().frames > 3);

    const opening = await snap(page);
    const canvasStats = await page.evaluate(() => {
      const c = document.getElementById("game");
      const context = c.getContext("2d", { willReadFrequently: true });
      const img = context.getImageData(0, 0, c.width, c.height);
      const data = img.data;
      let min = 255;
      let max = 0;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        const lum = (r + g + b) / 3;
        if (lum < min) min = lum;
        if (lum > max) max = lum;
        if (a > 200) colors.add((r >> 4) * 256 + (g >> 4) * 16 + (b >> 4));
      }
      return { width: c.width, height: c.height, min, max, colorBuckets: colors.size };
    });
    if (canvasStats.width !== 480 || canvasStats.height !== 270) {
      throw new Error("Unexpected canvas size " + JSON.stringify(canvasStats));
    }
    if (canvasStats.colorBuckets < 8 || canvasStats.max - canvasStats.min < 40) {
      throw new Error("Canvas looks empty " + JSON.stringify(canvasStats));
    }

    const framesBefore = opening.frames;
    await page.waitForTimeout(250);
    const framesAfter = (await snap(page)).frames;
    if (framesAfter <= framesBefore + 2) {
      throw new Error(`Game loop did not advance (${framesBefore} -> ${framesAfter})`);
    }

    await page.focus("#game");
    const x0 = (await snap(page)).player.x;
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(700);
    const afterRight = await snap(page);
    await page.keyboard.up("ArrowRight");
    if (!(afterRight.player.x > x0 + 40)) {
      throw new Error(`ArrowRight did not move player (${x0} -> ${afterRight.player.x})`);
    }
    if (!(afterRight.player.vx > 40)) {
      throw new Error(`ArrowRight did not build speed (vx=${afterRight.player.vx})`);
    }
    if (afterRight.coins < 1) {
      throw new Error("Running through the opening coins did not collect any");
    }

    await page.waitForFunction(() => Math.abs(window.HELLO_MARIO.snapshot().player.vx) < 8, null, { timeout: 3000 });
    const beforeLeft = (await snap(page)).player.x;
    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(280);
    const afterLeft = await snap(page);
    await page.keyboard.up("ArrowLeft");
    if (!(afterLeft.player.x < beforeLeft - 12)) {
      throw new Error(`ArrowLeft did not move player back (${beforeLeft} -> ${afterLeft.player.x})`);
    }

    await page.waitForFunction(() => Math.abs(window.HELLO_MARIO.snapshot().player.vx) < 8, null, { timeout: 3000 });
    const beforeD = (await snap(page)).player.x;
    await page.keyboard.down("KeyD");
    await page.waitForTimeout(280);
    const afterD = await snap(page);
    await page.keyboard.up("KeyD");
    if (!(afterD.player.x > beforeD + 12)) {
      throw new Error(`D did not move player right (${beforeD} -> ${afterD.player.x})`);
    }

    await page.waitForFunction(() => Math.abs(window.HELLO_MARIO.snapshot().player.vx) < 8, null, { timeout: 3000 });
    const beforeA = (await snap(page)).player.x;
    await page.keyboard.down("KeyA");
    await page.waitForTimeout(220);
    const afterA = await snap(page);
    await page.keyboard.up("KeyA");
    if (!(afterA.player.x < beforeA - 8)) {
      throw new Error(`A did not move player left (${beforeA} -> ${afterA.player.x})`);
    }

    async function assertJump(key) {
      await page.waitForFunction(() => {
        const p = window.HELLO_MARIO.snapshot().player;
        return p.onGround && Math.abs(p.vx) < 8;
      }, null, { timeout: 3000 });
      const y0 = (await snap(page)).player.y;
      await page.keyboard.down(key);
      let minY = y0;
      let leftGround = false;
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(40);
        const s = await snap(page);
        minY = Math.min(minY, s.player.y);
        if (!s.player.onGround || s.player.vy < 0) leftGround = true;
      }
      await page.keyboard.up(key);
      if (!(minY < y0 - 12) || !leftGround) {
        throw new Error(`${key} did not jump (y0=${y0} minY=${minY} leftGround=${leftGround})`);
      }
      await page.waitForFunction(() => window.HELLO_MARIO.snapshot().player.onGround, null, { timeout: 2000 });
    }

    await assertJump("Space");
    await assertJump("KeyW");
    await assertJump("ArrowUp");

    await page.screenshot({ path: path.join(artifacts, "hello_mario_playing_clear.png") });

    await releaseKeys(page);
    await page.keyboard.down("ArrowRight");
    let jumpHeld = false;
    let jumpUntil = 0;
    let lastProgressX = (await snap(page)).player.x;
    let lastProgressAt = Date.now();
    const startedRun = Date.now();
    let won = null;
    while (Date.now() - startedRun < 50000) {
      const d = await decide(page);
      if (d.mode === "win") {
        won = d;
        break;
      }
      if (d.mode === "gameover") {
        throw new Error("Game over before the flag: " + JSON.stringify(d));
      }
      if (d.x > lastProgressX + 6) {
        lastProgressX = d.x;
        lastProgressAt = Date.now();
      }
      const now = Date.now();
      if (d.jump) jumpUntil = now + 460;
      if (now - lastProgressAt > 1200 && d.onGround) {
        if (jumpHeld) {
          await page.keyboard.up("Space");
          jumpHeld = false;
        }
        jumpUntil = now + 460;
        lastProgressAt = now;
      }
      const wantJump = now < jumpUntil;
      if (wantJump && !jumpHeld) {
        await page.keyboard.down("Space");
        jumpHeld = true;
      } else if (!wantJump && jumpHeld) {
        await page.keyboard.up("Space");
        jumpHeld = false;
      }
      await page.waitForTimeout(30);
    }
    await releaseKeys(page);
    if (!won) throw new Error("Did not reach the flag within 50s");

    await page.waitForTimeout(200);
    const winTitle = await page.textContent("#overlay-title");
    const winVisible = await page.evaluate(() => document.getElementById("overlay").classList.contains("show"));
    if (!winVisible || !/WIN/i.test(winTitle || "")) {
      throw new Error("Win overlay missing: " + winTitle);
    }
    await page.screenshot({ path: path.join(artifacts, "hello_mario_win_clear.png") });

    await page.click("#overlay-restart");
    await page.waitForFunction(() => {
      const s = window.HELLO_MARIO.snapshot();
      return s.mode === "playing" && s.lives === 3 && s.score === 0 && Math.abs(s.player.x - s.spawnX) < 3;
    });

    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(250);
    await page.keyboard.up("ArrowRight");
    const moved = await snap(page);
    if (!(moved.player.x > moved.spawnX + 15)) {
      throw new Error("Player did not move after overlay restart");
    }
    await page.click("#restart");
    await page.waitForFunction(() => {
      const s = window.HELLO_MARIO.snapshot();
      return s.mode === "playing" && s.score === 0 && Math.abs(s.player.x - s.spawnX) < 3;
    });

    const lifeTrace = [];
    await page.keyboard.down("ArrowRight");
    const fallStart = Date.now();
    let sawGameOver = false;
    while (Date.now() - fallStart < 25000) {
      const s = await snap(page);
      const mark = `${s.mode}:${s.lives}:${Math.round(s.player.x)}`;
      if (lifeTrace[lifeTrace.length - 1] !== mark) lifeTrace.push(mark);
      if (s.mode === "gameover") {
        sawGameOver = true;
        break;
      }
      await page.waitForTimeout(80);
    }
    await page.keyboard.up("ArrowRight");
    if (!sawGameOver) throw new Error("Falling into pits did not reach game over: " + lifeTrace.join(" | "));
    const overTitle = await page.textContent("#overlay-title");
    if (!/GAME OVER/i.test(overTitle || "")) throw new Error("Game over title missing: " + overTitle);
    const lifeValues = lifeTrace
      .map((row) => Number(row.split(":")[1]))
      .filter((n, i, arr) => arr.indexOf(n) === i);
    await page.screenshot({ path: path.join(artifacts, "hello_mario_game_over_clear.png") });

    await page.keyboard.press("KeyR");
    await page.waitForFunction(() => {
      const s = window.HELLO_MARIO.snapshot();
      return s.mode === "playing" && s.lives === 3 && Math.abs(s.player.x - s.spawnX) < 3;
    });
    const overlayHidden = await page.evaluate(() => !document.getElementById("overlay").classList.contains("show"));
    if (!overlayHidden) throw new Error("Overlay stayed up after R restart");

    report.ok = consoleErrors.length === 0 && pageErrors.length === 0 && httpErrors.length === 0;
    report.consoleErrors = consoleErrors;
    report.pageErrors = pageErrors;
    report.httpErrors = httpErrors;
    report.consoleErrorCount = consoleErrors.length;
    report.pageErrorCount = pageErrors.length;
    report.httpErrorCount = httpErrors.length;
    report.canvas = canvasStats;
    report.loop = { framesBefore, framesAfter };
    report.movement = {
      startX: x0,
      afterArrowRight: afterRight.player.x,
      afterArrowLeft: afterLeft.player.x,
      afterD: afterD.player.x,
      coinsAfterRun: afterRight.coins,
      vxAfterRun: afterRight.player.vx,
    };
    report.jumps = ["Space", "KeyW", "ArrowUp"];
    report.win = { title: winTitle, score: won.score, coins: won.coins, x: won.x };
    report.restart = { overlayButton: true, onScreenButton: true, rKey: true };
    report.gameOver = { title: overTitle, lifeTrace, distinctLives: lifeValues };
    report.screenshots = [
      path.join(artifacts, "hello_mario_playing_clear.png"),
      path.join(artifacts, "hello_mario_win_clear.png"),
      path.join(artifacts, "hello_mario_game_over_clear.png"),
    ];
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }

  fs.writeFileSync(path.join(artifacts, "hello_mario_verify_clear.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
