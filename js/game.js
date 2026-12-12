/* Hello Mario — a small original side-scrolling platformer.
   No external assets. Relative URLs only, so it works from disk,
   a static server, or GitHub Pages under a project subpath. */
(function () {
  "use strict";

  const TILE = 32;
  const COLS = 114;
  const ROWS = 12;
  const VIEW_W = 480;
  const VIEW_H = 270;
  const GRAVITY = 1550;
  const JUMP_V = -600;
  const MAX_RUN = 200;
  const ACCEL = 1800;
  const FRICTION = 1600;
  const MAX_FALL = 720;
  const STEP = 1 / 120;

  const FONT = {
    "0": ["111", "101", "101", "101", "111"],
    "1": ["010", "110", "010", "010", "111"],
    "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "111", "001", "111"],
    "4": ["101", "101", "111", "001", "001"],
    "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"],
    "7": ["111", "001", "010", "010", "010"],
    "8": ["111", "101", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"],
    A: ["010", "101", "111", "101", "101"],
    C: ["111", "100", "100", "100", "111"],
    D: ["110", "101", "101", "101", "110"],
    E: ["111", "100", "110", "100", "111"],
    I: ["111", "010", "010", "010", "111"],
    J: ["001", "001", "001", "101", "010"],
    L: ["100", "100", "100", "100", "111"],
    M: ["10001", "11011", "10101", "10001", "10001"],
    O: ["010", "101", "101", "101", "010"],
    P: ["111", "101", "111", "100", "100"],
    R: ["110", "101", "110", "101", "101"],
    S: ["111", "100", "111", "001", "111"],
    T: ["111", "010", "010", "010", "010"],
    U: ["101", "101", "101", "101", "111"],
    V: ["101", "101", "101", "010", "010"],
    W: ["10001", "10001", "10101", "10101", "01010"],
    X: ["101", "101", "010", "101", "101"],
    "/": ["001", "010", "010", "010", "100"],
    "+": ["000", "010", "111", "010", "000"],
    "-": ["000", "000", "111", "000", "000"],
  };

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const panel = document.getElementById("panel");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayDetail = document.getElementById("overlay-detail");
  const overlayScore = document.getElementById("overlay-score");
  const restartBtn = document.getElementById("restart");
  const overlayRestartBtn = document.getElementById("overlay-restart");

  const mapW = COLS * TILE;
  const mapH = ROWS * TILE;

  const state = {
    mode: "playing",
    time: 0,
    frames: 0,
    score: 0,
    coins: 0,
    lives: 3,
    shake: 0,
    hurtFlash: 0,
    flagDrop: 0,
    spawn: { x: 64, y: 200 },
    checkpoint: { x: 64, y: 200 },
    flagCol: 104,
  };

  const camera = { x: 0, y: 0 };
  const held = new Set();
  let jumpEdge = false;
  let grid = [];
  let template = [];
  let player = null;
  let enemies = [];
  let coins = [];
  let particles = [];
  let flag = null;
  let audioCtx = null;
  let master = null;
  let lastTs = 0;
  let acc = 0;
  let started = false;

  const clouds = [
    { x: 40, y: 28, s: 1 },
    { x: 280, y: 58, s: 1.15 },
    { x: 560, y: 24, s: 0.9 },
    { x: 860, y: 64, s: 1.25 },
    { x: 1180, y: 30, s: 1 },
    { x: 1500, y: 70, s: 1.1 },
    { x: 1860, y: 26, s: 0.95 },
    { x: 2200, y: 60, s: 1.2 },
    { x: 2580, y: 34, s: 1 },
    { x: 3000, y: 68, s: 1.05 },
    { x: 3360, y: 22, s: 1.15 },
  ];

  function buildTemplate() {
    const g = Array.from({ length: ROWS }, function () {
      return Array(COLS).fill(".");
    });
    function set(c, r, ch) {
      if (c >= 0 && r >= 0 && c < COLS && r < ROWS) g[r][c] = ch;
    }
    function fill(c, r, w, h, ch) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) set(c + x, r + y, ch);
      }
    }
    function place(c, r, ch) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
      if (g[r][c] !== ".") return;
      g[r][c] = ch;
    }

    fill(0, 10, COLS, 2, "#");
    fill(18, 10, 2, 2, ".");
    fill(44, 10, 3, 2, ".");
    fill(66, 10, 2, 2, ".");
    fill(90, 10, 2, 2, ".");

    fill(11, 7, 5, 1, "B");
    set(12, 7, "?");
    set(13, 7, "?");
    set(14, 7, "?");
    fill(24, 7, 4, 1, "=");
    fill(52, 8, 2, 2, "I");
    fill(57, 7, 1, 1, "B");
    set(58, 7, "?");
    fill(59, 7, 1, 1, "B");

    const coinList = [
      [5, 9], [6, 9], [7, 9], [8, 9], [9, 9],
      [18, 8], [19, 8],
      [21, 9], [22, 9], [29, 9], [30, 9], [35, 9], [36, 9],
      [25, 6], [26, 6],
      [44, 8], [45, 8], [46, 8],
      [48, 9], [56, 9], [57, 9], [58, 9], [60, 9],
      [66, 8], [67, 8],
      [69, 9], [70, 9], [72, 9], [73, 9], [84, 9], [85, 9],
      [90, 8], [91, 8],
      [94, 9], [96, 9], [98, 9], [100, 9], [102, 9],
    ];
    coinList.forEach(function (pair) {
      place(pair[0], pair[1], "C");
    });

    place(3, 9, "P");
    place(32, 9, "E");
    place(74, 9, "E");

    for (let r = 5; r <= 9; r++) set(104, r, "F");

    fill(107, 7, 4, 3, "B");
    set(107, 6, "B");
    set(110, 6, "B");

    const starts = g.flat().filter(function (ch) { return ch === "P"; }).length;
    const poles = g.flat().filter(function (ch) { return ch === "F"; }).length;
    if (starts !== 1 || poles < 1) {
      throw new Error("Level is missing a start or a flagpole");
    }
    return g;
  }

  function cloneGrid(src) {
    return src.map(function (row) { return row.slice(); });
  }

  function isSolidChar(ch) {
    return ch === "#" || ch === "=" || ch === "B" || ch === "?" || ch === "D" || ch === "I";
  }

  function tileSolid(c, r) {
    if (c < 0 || c >= COLS) return true;
    if (r < 0 || r >= ROWS) return false;
    return isSolidChar(grid[r][c]);
  }

  function solidAt(x, y) {
    if (x < 0 || x >= mapW) return true;
    return tileSolid(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  function overlappingTiles(x, y, w, h) {
    const hits = [];
    const c0 = Math.floor(x / TILE);
    const c1 = Math.floor((x + w - 0.001) / TILE);
    const r0 = Math.floor(y / TILE);
    const r1 = Math.floor((y + h - 0.001) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!tileSolid(c, r)) continue;
        const left = c * TILE;
        const top = r * TILE;
        if (x < left + TILE && x + w > left && y < top + TILE && y + h > top) {
          hits.push({
            c: c,
            r: r,
            left: left,
            top: top,
            right: left + TILE,
            bottom: top + TILE,
            ch: r >= 0 && r < ROWS && c >= 0 && c < COLS ? grid[r][c] : "#",
          });
        }
      }
    }
    return hits;
  }

  function loadLevel() {
    grid = cloneGrid(template);
    enemies = [];
    coins = [];
    particles = [];
    flag = null;
    let flagTop = ROWS;
    let flagBottom = 0;
    let flagCol = 104;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c];
        if (ch === "P") {
          state.spawn.x = c * TILE + 7;
          state.spawn.y = (r + 1) * TILE - 26;
          grid[r][c] = ".";
        } else if (ch === "C") {
          coins.push({
            x: c * TILE + TILE / 2,
            y: r * TILE + TILE / 2,
            taken: false,
            phase: (c * 1.7 + r) % 6,
          });
          grid[r][c] = ".";
        } else if (ch === "E") {
          enemies.push({
            x: c * TILE + 6,
            y: (r + 1) * TILE - 18,
            w: 20,
            h: 18,
            dir: c % 2 === 0 ? -1 : 1,
            vy: 0,
            alive: true,
            squish: 0,
            flip: 0,
            phase: c * 0.4,
          });
          grid[r][c] = ".";
        } else if (ch === "F") {
          flagCol = c;
          flagTop = Math.min(flagTop, r);
          flagBottom = Math.max(flagBottom, r);
          grid[r][c] = ".";
        }
      }
    }

    state.flagCol = flagCol;
    const poleX = flagCol * TILE + TILE / 2 - 2;
    const top = flagTop * TILE;
    const bottom = 10 * TILE;
    flag = {
      x: poleX - 10,
      y: top,
      w: 30,
      h: bottom - top,
      poleX: poleX,
      top: top,
      bottom: bottom,
    };

    player = {
      x: state.spawn.x,
      y: state.spawn.y,
      w: 18,
      h: 26,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      coyote: 0.14,
      jumpBuffer: 0,
      invuln: 0,
    };
    state.checkpoint.x = state.spawn.x;
    state.checkpoint.y = state.spawn.y;
    snapCamera();
  }

  function restart() {
    state.mode = "playing";
    state.time = 0;
    state.score = 0;
    state.coins = 0;
    state.lives = 3;
    state.shake = 0;
    state.hurtFlash = 0;
    state.flagDrop = 0;
    jumpEdge = false;
    loadLevel();
    hideOverlay();
    canvas.focus();
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function unlockAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) {
      try {
        audioCtx = new AC();
        master = audioCtx.createGain();
        master.gain.value = 0.22;
        master.connect(audioCtx.destination);
      } catch (err) {
        audioCtx = null;
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function tone(freq, dur, type, gain, when) {
    if (!audioCtx || !master) return;
    try {
      const t0 = audioCtx.currentTime + (when || 0);
      const osc = audioCtx.createOscillator();
      const amp = audioCtx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freq, t0);
      amp.gain.setValueAtTime(Math.max(0.0001, gain), t0);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(amp);
      amp.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (err) {
      /* Sound is optional. */
    }
  }

  function sfxJump() { tone(520, 0.08, "square", 0.05); }
  function sfxCoin() {
    tone(880, 0.06, "square", 0.05);
    tone(1320, 0.1, "square", 0.05, 0.06);
  }
  function sfxBump() { tone(170, 0.07, "square", 0.04); }
  function sfxStomp() {
    tone(180, 0.08, "square", 0.05);
    tone(90, 0.1, "triangle", 0.04, 0.04);
  }
  function sfxHurt() {
    tone(240, 0.12, "square", 0.05);
    tone(120, 0.18, "square", 0.04, 0.06);
  }
  function sfxOneUp() {
    [523, 659, 784, 1046].forEach(function (f, i) {
      tone(f, 0.1, "square", 0.045, i * 0.08);
    });
  }
  function sfxWin() {
    [523, 659, 784, 1046, 784, 1175].forEach(function (f, i) {
      tone(f, 0.13, "square", 0.05, i * 0.1);
    });
  }

  function spawnText(x, y, text, color) {
    particles.push({
      x: x,
      y: y,
      vx: 0,
      vy: -28,
      life: 0.7,
      text: text,
      color: color || "#fff8e8",
    });
  }

  function spawnDust(x, y) {
    for (let i = 0; i < 4; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y,
        vx: (Math.random() - 0.5) * 40,
        vy: -20 - Math.random() * 30,
        life: 0.25 + Math.random() * 0.15,
        color: "#e7d2a8",
        size: 2,
        grav: true,
      });
    }
  }

  function burstConfetti() {
    const colors = ["#ffd23f", "#ef3b3b", "#3ecf55", "#2d4ecf", "#fff"];
    for (let i = 0; i < 28; i++) {
      particles.push({
        x: player.x + player.w / 2,
        y: player.y,
        vx: (Math.random() - 0.5) * 180,
        vy: -80 - Math.random() * 140,
        life: 0.8 + Math.random() * 0.5,
        color: colors[i % colors.length],
        size: 3,
        grav: true,
      });
    }
  }

  function grantCoin(x, y) {
    const before = Math.floor(state.coins / 20);
    state.coins += 1;
    state.score += 100;
    const after = Math.floor(state.coins / 20);
    sfxCoin();
    spawnText(x, y - 10, "+100");
    if (after > before) {
      state.lives += after - before;
      sfxOneUp();
      spawnText(x, y - 24, "1UP", "#ffd23f");
    }
  }

  function showOverlay(title, detail, scoreLine) {
    overlayTitle.textContent = title;
    overlayDetail.textContent = detail;
    overlayScore.textContent = scoreLine;
    panel.classList.toggle("win", state.mode === "win");
    panel.classList.toggle("lose", state.mode === "gameover");
    overlay.classList.add("show");
  }

  function hideOverlay() {
    overlay.classList.remove("show");
  }

  function win() {
    if (state.mode !== "playing") return;
    state.mode = "win";
    state.score += 1000;
    player.vx = 0;
    sfxWin();
    burstConfetti();
    showOverlay(
      "YOU WIN",
      "You reached the flagpole.",
      "Score " + state.score + "  ·  Coins " + state.coins
    );
  }

  function loseLife(reason) {
    if (state.mode !== "playing") return;
    state.lives -= 1;
    state.shake = 0.22;
    state.hurtFlash = 0.35;
    sfxHurt();
    if (state.lives <= 0) {
      state.mode = "gameover";
      showOverlay(
        "GAME OVER",
        "You ran out of lives.",
        "Score " + state.score + "  ·  Coins " + state.coins
      );
      return;
    }
    spawnText(player.x, player.y - 8, "-1", "#ffb4b4");
    if (reason === "fall") {
      player.x = state.checkpoint.x;
      player.y = state.checkpoint.y;
      player.vx = 0;
      player.vy = 0;
    } else {
      player.vy = -200;
      player.vx = -player.facing * 90;
    }
    player.invuln = 1.25;
    player.onGround = false;
  }

  function bonk(hit) {
    if (!hit || hit.ch !== "?") return;
    grid[hit.r][hit.c] = "D";
    const x = hit.left + TILE / 2;
    const y = hit.top + 8;
    sfxBump();
    grantCoin(x, y);
    particles.push({
      x: x,
      y: hit.top,
      vx: 0,
      vy: -70,
      life: 0.28,
      color: "#ffd23f",
      size: 6,
      grav: true,
      coin: true,
    });
  }

  function resolveX(ent, prevX) {
    const hits = overlappingTiles(ent.x, ent.y, ent.w, ent.h);
    if (!hits.length) return;
    if (ent.x > prevX) {
      ent.x = Math.min.apply(null, hits.map(function (h) { return h.left; })) - ent.w;
    } else if (ent.x < prevX) {
      ent.x = Math.max.apply(null, hits.map(function (h) { return h.right; }));
    }
    ent.vx = 0;
  }

  function resolveY(ent, prevY) {
    const hits = overlappingTiles(ent.x, ent.y, ent.w, ent.h);
    if (!hits.length) return false;
    if (ent.y >= prevY) {
      ent.y = Math.min.apply(null, hits.map(function (h) { return h.top; })) - ent.h;
      if (ent.vy > 220 && ent === player) spawnDust(ent.x + ent.w / 2, ent.y + ent.h);
      ent.vy = 0;
      ent.onGround = true;
    } else {
      ent.y = Math.max.apply(null, hits.map(function (h) { return h.bottom; }));
      ent.vy = 0;
      if (ent === player) hits.forEach(bonk);
    }
    return true;
  }

  function jumpHeld() {
    return held.has("Space") || held.has("ArrowUp") || held.has("KeyW");
  }

  function updateParticles(dt) {
    particles.forEach(function (p) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.grav) p.vy += 500 * dt;
    });
    if (particles.length > 80) particles.splice(0, particles.length - 80);
    particles = particles.filter(function (p) { return p.life > 0; });
  }

  function updateEnemy(e, dt) {
    if (!e.alive) {
      e.squish -= dt;
      return;
    }
    e.flip -= dt;
    const next = e.x + e.dir * 42 * dt;
    const front = e.dir > 0 ? next + e.w + 1 : next - 1;
    const wall = solidAt(front, e.y + e.h * 0.45);
    const floor = solidAt(front, e.y + e.h + 3);
    if (e.flip <= 0 && (wall || !floor)) {
      e.dir *= -1;
      e.flip = 0.2;
    }
    const prevX = e.x;
    e.x += e.dir * 42 * dt;
    resolveX(e, prevX);
    e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
    const prevY = e.y;
    e.y += e.vy * dt;
    e.onGround = false;
    resolveY(e, prevY);
    if (e.y > mapH) e.alive = false;
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function updateCamera(dt) {
    const maxX = Math.max(0, mapW - VIEW_W);
    const maxY = Math.max(0, mapH - VIEW_H);
    const targetX = clamp(player.x + player.w * 0.5 - VIEW_W * 0.36, 0, maxX);
    const targetY = clamp(player.y + player.h * 0.5 - VIEW_H * 0.58, 0, maxY);
    const t = 1 - Math.exp(-8 * dt);
    camera.x += (targetX - camera.x) * t;
    camera.y += (targetY - camera.y) * t;
  }

  function snapCamera() {
    const maxX = Math.max(0, mapW - VIEW_W);
    const maxY = Math.max(0, mapH - VIEW_H);
    camera.x = clamp(player.x + player.w * 0.5 - VIEW_W * 0.36, 0, maxX);
    camera.y = clamp(player.y + player.h * 0.5 - VIEW_H * 0.58, 0, maxY);
  }

  function update(dt) {
    state.time += dt;
    state.shake = Math.max(0, state.shake - dt);
    state.hurtFlash = Math.max(0, state.hurtFlash - dt);
    updateParticles(dt);
    if (state.mode === "win") {
      state.flagDrop = Math.min(1, state.flagDrop + dt / 0.55);
    }
    if (state.mode !== "playing") return;

    const left = held.has("ArrowLeft") || held.has("KeyA");
    const right = held.has("ArrowRight") || held.has("KeyD");
    if (left && !right) {
      player.vx -= ACCEL * (player.onGround ? 1 : 0.7) * dt;
      player.facing = -1;
    } else if (right && !left) {
      player.vx += ACCEL * (player.onGround ? 1 : 0.7) * dt;
      player.facing = 1;
    } else if (player.onGround) {
      const drop = FRICTION * dt;
      if (Math.abs(player.vx) <= drop) player.vx = 0;
      else player.vx -= Math.sign(player.vx) * drop;
    } else {
      player.vx *= 1 - 0.35 * dt;
    }
    player.vx = clamp(player.vx, -MAX_RUN, MAX_RUN);

    if (jumpEdge) {
      player.jumpBuffer = 0.14;
      jumpEdge = false;
    } else {
      player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    }

    if (player.jumpBuffer > 0 && (player.onGround || player.coyote > 0)) {
      player.vy = JUMP_V;
      player.onGround = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      sfxJump();
    }

    if (player.onGround && player.vy >= 0) player.vy = 0;
    else player.vy = Math.min(MAX_FALL, player.vy + GRAVITY * dt);

    const prevX = player.x;
    player.x += player.vx * dt;
    player.x = clamp(player.x, 0, mapW - player.w);
    resolveX(player, prevX);

    const prevY = player.y;
    player.onGround = false;
    player.y += player.vy * dt;
    resolveY(player, prevY);

    const grounded = overlappingTiles(player.x + 2, player.y + player.h, player.w - 4, 1).length > 0;
    if (grounded) {
      player.onGround = true;
      if (player.vy > 0) player.vy = 0;
      player.coyote = 0.14;
    } else {
      player.coyote = Math.max(0, player.coyote - dt);
    }

    if (player.onGround && Math.abs(player.vx) > 40 && Math.floor(state.time * 18) !== Math.floor((state.time - dt) * 18)) {
      spawnDust(player.x + player.w / 2, player.y + player.h - 1);
    }

    enemies.forEach(function (e) { updateEnemy(e, dt); });
    enemies = enemies.filter(function (e) { return e.alive || e.squish > 0; });

    if (state.mode === "playing") {
      enemies.forEach(function (e) {
        if (!e.alive || state.mode !== "playing") return;
        const box = { x: e.x + 2, y: e.y + 2, w: e.w - 4, h: e.h - 3 };
        if (!overlaps(player, box)) return;
        const feet = player.y + player.h;
        if (player.vy > 0 && feet < e.y + e.h * 0.6) {
          e.alive = false;
          e.squish = 0.28;
          player.vy = -300;
          player.onGround = false;
          state.score += 200;
          sfxStomp();
          spawnText(e.x, e.y - 6, "+200");
        } else if (player.invuln <= 0) {
          loseLife("enemy");
        }
      });
    }

    if (state.mode === "playing") {
      coins.forEach(function (c) {
        if (c.taken) return;
        const box = { x: c.x - 8, y: c.y - 8, w: 16, h: 16 };
        if (overlaps(player, box)) {
          c.taken = true;
          grantCoin(c.x, c.y);
        }
      });
    }

    if (state.mode === "playing" && flag && overlaps(player, flag)) win();

    if (state.mode === "playing" && player.y > mapH + 8) loseLife("fall");

    if (player.invuln > 0) player.invuln -= dt;

    if (state.mode === "playing" && player.onGround && player.invuln <= 0) {
      const mid = player.x + player.w / 2;
      const foot = player.y + player.h + 2;
      if (solidAt(mid, foot) && solidAt(mid - 48, foot) && solidAt(mid + 48, foot)) {
        state.checkpoint.x = player.x;
        state.checkpoint.y = player.y;
      }
    }

    updateCamera(dt);
  }

  function glyph(ch) {
    if (FONT[ch]) return FONT[ch];
    const up = ch.toUpperCase();
    return FONT[up] || null;
  }

  function textWidth(text, scale) {
    let w = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === " ") {
        w += 4 * scale;
        continue;
      }
      const g = glyph(ch);
      w += ((g ? g[0].length : 3) + 1) * scale;
    }
    return w;
  }

  function drawText(text, x, y, color, scale) {
    ctx.fillStyle = color;
    let cx = x;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === " ") {
        cx += 4 * scale;
        continue;
      }
      const g = glyph(ch);
      if (!g) {
        cx += 4 * scale;
        continue;
      }
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < g[r].length; c++) {
          if (g[r][c] === "1") ctx.fillRect(cx + c * scale, y + r * scale, scale, scale);
        }
      }
      cx += (g[0].length + 1) * scale;
    }
  }

  function drawCloud(x, y, s) {
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    const u = 4 * s;
    ctx.fillRect(x, y, u * 7, u * 2);
    ctx.fillRect(x + u * 1.2, y - u * 1.6, u * 4, u * 2);
    ctx.fillRect(x + u * 3.4, y - u, u * 3, u * 1.6);
  }

  function drawHills() {
    const base = Math.round(188 - camera.y * 0.15);
    for (let i = -1; i < 10; i++) {
      const x = Math.round(i * 220 - (camera.x * 0.2) % 220);
      ctx.fillStyle = "#1e6b52";
      ctx.fillRect(x + 18, base - 18, 130, 80);
      ctx.fillRect(x + 40, base - 48, 86, 36);
      ctx.fillRect(x + 58, base - 68, 48, 24);
    }
    for (let i = -1; i < 12; i++) {
      const x = Math.round(i * 160 - (camera.x * 0.38) % 160);
      ctx.fillStyle = "#2f8d45";
      ctx.fillRect(x, base + 8, 108, 70);
      ctx.fillRect(x + 14, base - 16, 78, 28);
      ctx.fillRect(x + 30, base - 34, 46, 20);
      ctx.fillStyle = "#6ed15a";
      ctx.fillRect(x + 14, base - 16, 78, 5);
    }
  }

  function drawBush(x, y) {
    ctx.fillStyle = "#1f8a32";
    ctx.fillRect(x, y + 6, 10, 10);
    ctx.fillRect(x + 8, y, 14, 16);
    ctx.fillRect(x + 20, y + 6, 10, 10);
    ctx.fillStyle = "#67d85a";
    ctx.fillRect(x + 10, y + 2, 8, 4);
  }

  function drawTile(c, r, ch) {
    const x = c * TILE;
    const y = r * TILE;
    if (ch === "#") {
      const grassy = !tileSolid(c, r - 1);
      ctx.fillStyle = grassy ? "#c46a32" : "#9a4e22";
      ctx.fillRect(x, y, TILE, TILE);
      if (grassy) {
        ctx.fillStyle = c === state.flagCol ? "#ffd23f" : "#5ec63a";
        ctx.fillRect(x, y, TILE, 8);
        ctx.fillStyle = c === state.flagCol ? "#e0a818" : "#3e9a28";
        ctx.fillRect(x, y + 6, TILE, 3);
      }
      ctx.fillStyle = "rgba(80, 32, 12, 0.35)";
      const h = ((c * 17 + r * 13) >>> 0) % 5;
      ctx.fillRect(x + 6 + h, y + 14, 3, 3);
      ctx.fillRect(x + 18, y + 22, 4, 2);
    } else if (ch === "=") {
      ctx.fillStyle = "#3e9a28";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#6ed15a";
      ctx.fillRect(x, y, TILE, 6);
      ctx.fillStyle = "#2c6e1c";
      ctx.fillRect(x, y + TILE - 5, TILE, 5);
    } else if (ch === "B" || ch === "D") {
      ctx.fillStyle = ch === "D" ? "#c49a62" : "#d2743a";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = ch === "D" ? "#8d6a3e" : "#8a3d1c";
      ctx.fillRect(x, y + 15, TILE, 2);
      ctx.fillRect(x + 15, y, 2, 15);
      ctx.fillRect(x, y + 17, 15, 2);
      if (c === 108 && r === 9) {
        ctx.fillStyle = "#1b140c";
        ctx.fillRect(x + 8, y + 8, 16, 24);
        ctx.fillStyle = "#ffd23f";
        ctx.fillRect(x + 18, y + 18, 3, 3);
      }
    } else if (ch === "?") {
      const blink = Math.sin(state.time * 7 + c) > 0;
      ctx.fillStyle = "#e6a318";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = blink ? "#fff1a8" : "#ffd56a";
      ctx.fillRect(x + 3, y + 3, 26, 26);
      ctx.fillStyle = "#e6a318";
      ctx.fillRect(x + 6, y + 6, 20, 20);
      ctx.fillStyle = "#fff";
      ctx.fillRect(x + 10, y + 8, 12, 3);
      ctx.fillRect(x + 19, y + 10, 3, 6);
      ctx.fillRect(x + 14, y + 16, 6, 3);
      ctx.fillRect(x + 14, y + 22, 3, 3);
    } else if (ch === "I") {
      const lip = !tileSolid(c, r - 1);
      ctx.fillStyle = "#178a38";
      ctx.fillRect(x + 4, y, 24, TILE);
      ctx.fillStyle = "#3ecf55";
      ctx.fillRect(x + 8, y, 7, TILE);
      if (lip) {
        ctx.fillStyle = "#178a38";
        ctx.fillRect(x, y, TILE, 10);
        ctx.fillStyle = "#3ecf55";
        ctx.fillRect(x + 6, y + 2, 8, 6);
      }
    }
    if (isSolidChar(ch)) {
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(x, y + TILE - 1, TILE, 1);
      ctx.fillRect(x + TILE - 1, y, 1, TILE);
    }
  }

  function drawFlag() {
    const x = flag.poleX;
    const clothY = flag.top + 8 + state.flagDrop * (flag.bottom - flag.top - 36);
    ctx.fillStyle = "#f4f7fb";
    ctx.fillRect(x, flag.top, 4, flag.bottom - flag.top);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(x - 4, flag.top - 2, 12, 8);
    ctx.fillStyle = "#21b14a";
    const wave = Math.sin(state.time * 6) * 3;
    ctx.beginPath();
    ctx.moveTo(x + 4, clothY);
    ctx.lineTo(x + 24, clothY + 8 + wave);
    ctx.lineTo(x + 4, clothY + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0e7a32";
    ctx.fillRect(x - 8, flag.bottom - 6, 20, 6);
  }

  function drawCoin(c) {
    if (c.taken) return;
    const bob = Math.sin(state.time * 4 + c.phase) * 2;
    const spin = Math.abs(Math.cos(state.time * 6 + c.phase));
    const rx = 2 + spin * 6;
    ctx.fillStyle = "#e0a020";
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + bob, rx, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe56a";
    ctx.beginPath();
    ctx.ellipse(c.x - 1, c.y + bob, Math.max(1, rx * 0.45), 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemy(e) {
    const x = Math.round(e.x);
    const hop = e.alive ? Math.abs(Math.sin(state.time * 10 + e.phase)) * 2 : 0;
    const h = e.alive ? e.h : 6;
    const y = Math.round(e.alive ? e.y - hop : e.y + e.h - 6);
    ctx.fillStyle = "#5b35c9";
    ctx.fillRect(x, y, e.w, h);
    ctx.fillStyle = "#f0c84a";
    ctx.fillRect(x + 3, y + Math.floor(h * 0.45), e.w - 6, Math.max(3, Math.floor(h * 0.35)));
    if (e.alive) {
      const eye = e.dir > 0 ? 1 : 0;
      ctx.fillStyle = "#fff";
      ctx.fillRect(x + 3, y + 3, 5, 5);
      ctx.fillRect(x + 12, y + 3, 5, 5);
      ctx.fillStyle = "#1b140c";
      ctx.fillRect(x + 4 + eye, y + 5, 2, 2);
      ctx.fillRect(x + 13 + eye, y + 5, 2, 2);
      ctx.fillStyle = "#3a2088";
      const step = Math.floor(state.time * 10 + e.phase) % 2;
      ctx.fillRect(x + 2, y + h - 3, 5, 3);
      ctx.fillRect(x + 12, y + h - 3 - step, 5, 3);
    }
  }

  function drawPlayer() {
    if (player.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) return;
    const bob = player.onGround && Math.abs(player.vx) > 20 ? (Math.floor(state.time * 14) % 2) * 1 : 0;
    const leg = Math.floor(state.time * 14) % 2 === 0;
    ctx.save();
    ctx.translate(Math.round(player.x + player.w / 2), Math.round(player.y));
    ctx.scale(player.facing, 1);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(-8, 24, 16, 3);
    ctx.fillStyle = "#ef3b3b";
    ctx.fillRect(-8, bob, 16, 6);
    ctx.fillRect(-11, 4 + bob, 8, 3);
    ctx.fillStyle = "#ffd0a8";
    ctx.fillRect(-6, 5 + bob, 12, 8);
    ctx.fillStyle = "#1b140c";
    ctx.fillRect(2, 7 + bob, 2, 3);
    ctx.fillStyle = "#ef3b3b";
    ctx.fillRect(-7, 13 + bob, 14, 5);
    ctx.fillStyle = "#2d4ecf";
    ctx.fillRect(-7, 16 + bob, 14, 6);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(-1, 18 + bob, 2, 2);
    ctx.fillStyle = "#2d4ecf";
    if (!player.onGround) {
      ctx.fillRect(-7, 21, 5, 4);
      ctx.fillRect(2, 20, 5, 4);
    } else if (leg) {
      ctx.fillRect(-8, 21, 5, 5);
      ctx.fillRect(2, 22, 5, 4);
    } else {
      ctx.fillRect(-6, 22, 5, 4);
      ctx.fillRect(3, 21, 5, 5);
    }
    ctx.fillStyle = "#3a2416";
    ctx.fillRect(-9, 24, 6, 3);
    ctx.fillRect(2, 24, 6, 3);
    ctx.restore();
  }

  function drawHud() {
    ctx.fillStyle = "rgba(8, 20, 40, 0.45)";
    ctx.fillRect(0, 0, VIEW_W, 20);
    ctx.fillRect(0, VIEW_H - 16, VIEW_W, 16);
    const score = "SCORE " + String(state.score).padStart(6, "0");
    const lives = "LIVES " + state.lives;
    const coinsLabel = "X" + String(state.coins).padStart(2, "0");
    drawText(score, 8, 5, "#fff8e8", 2);
    const coinLabelW = textWidth(coinsLabel, 2);
    const cx = (VIEW_W - coinLabelW) / 2;
    ctx.fillStyle = "#ffe56a";
    ctx.beginPath();
    ctx.ellipse(cx - 10, 10, 5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e0a020";
    ctx.fillRect(cx - 11, 7, 2, 6);
    drawText(coinsLabel, cx, 5, "#fff8e8", 2);
    drawText(lives, VIEW_W - 8 - textWidth(lives, 2), 5, "#fff8e8", 2);
    const hint = "ARROWS/AD MOVE   SPACE JUMP   R RESTART";
    drawText(hint, (VIEW_W - textWidth(hint, 2)) / 2, VIEW_H - 14, "#fff8e8", 2);

    if (state.hurtFlash > 0) {
      ctx.fillStyle = "rgba(255, 48, 48, " + Math.min(0.35, state.hurtFlash) + ")";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function render() {
    const camX = Math.round(camera.x);
    const camY = Math.round(camera.y);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#6eb6ff";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, "#4aa3ef");
    sky.addColorStop(1, "#b9e6ff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = "#ffe56a";
    ctx.fillRect(392, 26, 26, 26);
    ctx.fillStyle = "#fff4b0";
    ctx.fillRect(398, 32, 10, 10);

    clouds.forEach(function (c, i) {
      let sx = c.x - camX * 0.28 + Math.sin(state.time * 0.4 + i) * 2;
      sx = ((sx % (mapW + 80)) + (mapW + 80)) % (mapW + 80) - 40;
      drawCloud(Math.round(sx), c.y, c.s);
    });

    drawHills();

    ctx.save();
    if (state.shake > 0) {
      const mag = state.shake * 18;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    ctx.translate(-camX, -camY);

    const c0 = Math.max(0, Math.floor(camX / TILE) - 1);
    const c1 = Math.min(COLS - 1, Math.floor((camX + VIEW_W) / TILE) + 1);
    const r0 = Math.max(0, Math.floor(camY / TILE) - 1);
    const r1 = Math.min(ROWS - 1, Math.floor((camY + VIEW_H) / TILE) + 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch = grid[r][c];
        if (ch !== ".") drawTile(c, r, ch);
      }
    }

    for (let c = c0; c <= c1; c += 1) {
      if (c % 8 !== 2) continue;
      if (!tileSolid(c, 10)) continue;
      if (grid[9][c] !== "." || grid[9][Math.min(COLS - 1, c + 1)] !== ".") continue;
      if (Math.abs(c - state.flagCol) < 2) continue;
      drawBush(c * TILE, 10 * TILE - 16);
    }

    drawFlag();
    coins.forEach(drawCoin);
    enemies.forEach(drawEnemy);
    particles.forEach(function (p) {
      if (p.text) {
        drawText(p.text, Math.round(p.x), Math.round(p.y), p.color, 1);
      } else if (p.coin) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 4, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size || 2, p.size || 2);
      }
    });
    drawPlayer();
    ctx.restore();
    drawHud();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    let dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 8) {
      update(STEP);
      acc -= STEP;
      guard += 1;
    }
    state.frames += 1;
    render();
    requestAnimationFrame(loop);
  }

  function onKeyDown(e) {
    unlockAudio();
    const jumpCodes = { Space: 1, ArrowUp: 1, KeyW: 1 };
    const wasJump = jumpHeld();
    if (jumpCodes[e.code] || e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyA" || e.code === "KeyD" || e.code === "ArrowDown") {
      e.preventDefault();
    }
    if (e.code === "KeyR" && !e.repeat) {
      e.preventDefault();
      restart();
      return;
    }
    if (!e.repeat) held.add(e.code);
    else held.add(e.code);
    if (jumpCodes[e.code] && !e.repeat && !wasJump && state.mode === "playing") jumpEdge = true;
  }

  function onKeyUp(e) {
    held.delete(e.code);
    if ((e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") && !jumpHeld() && player && player.vy < 0) {
      player.vy *= 0.48;
    }
  }

  restartBtn.addEventListener("mousedown", function (e) { e.preventDefault(); });
  overlayRestartBtn.addEventListener("mousedown", function (e) { e.preventDefault(); });
  restartBtn.addEventListener("click", restart);
  overlayRestartBtn.addEventListener("click", restart);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("pointerdown", function () {
    unlockAudio();
    canvas.focus();
  });

  template = buildTemplate();
  restart();
  if (!started) {
    started = true;
    requestAnimationFrame(loop);
  }

  window.HELLO_MARIO = {
    snapshot: function () {
      return {
        ready: state.frames > 0,
        frames: state.frames,
        mode: state.mode,
        score: state.score,
        coins: state.coins,
        lives: state.lives,
        spawnX: state.spawn.x,
        spawnY: state.spawn.y,
        time: state.time,
        player: player ? {
          x: player.x,
          y: player.y,
          vx: player.vx,
          vy: player.vy,
          w: player.w,
          h: player.h,
          onGround: player.onGround,
          facing: player.facing,
        } : null,
        enemies: enemies.filter(function (e) { return e.alive; }).map(function (e) {
          return { x: e.x, y: e.y, w: e.w, h: e.h };
        }),
        flag: flag ? { x: flag.x, y: flag.y, w: flag.w, h: flag.h, poleX: flag.poleX } : null,
        mapW: mapW,
        mapH: mapH,
      };
    },
    probe: function (x, y) {
      return solidAt(x, y);
    },
  };
})();
