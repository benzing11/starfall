(function () {
  'use strict';

  // ====== CONFIG ======
  const CFG = {
    PLAYER_SPEED: 0.09,
    PLAYER_SIZE: 16,
    ENEMY_BASE_SPEED: 1.15,
    ENEMY_SPEED_RAMP: 0.14,
    SPAWN_INTERVAL_BASE: 950,
    SPAWN_INTERVAL_MIN: 220,
    SPAWN_INTERVAL_DECAY: 26,
    GRID_SPEED: 2.4,
    GRID_HORIZON: 0.42,
    COMBO_TIMEOUT: 2000,
    TRAIL_LENGTH: 26,
    MAX_PARTICLES: 220,
    PARTICLE_LIFE: 55,
    SHAKE_DECAY: 0.9,
    NEAR_MISS_DIST: 40,
    NEAR_MISS_SCORE: 50,
    SCORE_TICK: 0.012,
    WAVE_DURATION: 15000,
  };

  const PALETTE = {
    ice: '#a8d8ff',
    iceSoft: 'rgba(168, 216, 255, 0.35)',
    iceFaint: 'rgba(168, 216, 255, 0.12)',
    iceDark: '#5a7fb0',
    white: '#e6ecf2',
    muted: '#8fa3b8',
    charcoal: '#101216',
    bgTop: '#0b0d11',
    bgBottom: '#0f1419',
    danger: 'rgba(120, 160, 200, 0.10)',
  };

  const SHIPS = {
    viper: {
      name: 'Viper',
      accent: PALETTE.ice,
      accentDark: '#6f9fd4',
      speed: 1.0,
      turnRate: 1.0,
      trailIntensity: 1.0,
    },
    reaper: {
      name: 'Reaper',
      accent: '#cfe0f2',
      accentDark: '#7f97b5',
      speed: 1.1,
      turnRate: 1.4,
      trailIntensity: 0.7,
    },
    drift: {
      name: 'Drift',
      accent: '#9cc8ea',
      accentDark: '#5f86ad',
      speed: 0.85,
      turnRate: 0.9,
      trailIntensity: 1.5,
    },
  };

  const ENEMY_TYPES = [
    {
      name: 'dart',
      color: PALETTE.iceDark,
      colorAlt: PALETTE.muted,
      speed: 1.1,
      size: 12,
      score: 100,
      draw: drawEnemyDart,
    },
    {
      name: 'orb',
      color: PALETTE.muted,
      colorAlt: '#a9bacb',
      speed: 0.75,
      size: 16,
      score: 75,
      draw: drawEnemyOrb,
    },
    {
      name: 'shard',
      color: '#c9dcf0',
      colorAlt: '#7f97b5',
      speed: 1.35,
      size: 11,
      score: 150,
      draw: drawEnemyShard,
    },
  ];

  // ====== DOM ======
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const introScreen = document.getElementById('introScreen');
  const shipSelect = document.getElementById('shipSelect');
  const hudEl = document.getElementById('hud');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const audioPrompt = document.getElementById('audioPrompt');
  const warpCanvas = document.getElementById('warpCanvas');
  const wctx = warpCanvas ? warpCanvas.getContext('2d') : null;
  const startBtn = document.getElementById('startBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const changeShipBtn = document.getElementById('changeShipBtn');
  const soundToggleBtn = document.getElementById('soundToggleBtn');

  const scoreDisplay = document.getElementById('scoreDisplay');
  const comboDisplay = document.getElementById('comboDisplay');
  const waveDisplay = document.getElementById('waveDisplay');
  const enemyDisplay = document.getElementById('enemyDisplay');
  const bestDisplay = document.getElementById('bestDisplay');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');
  const finalWaveEl = document.getElementById('finalWave');
  const finalTimeEl = document.getElementById('finalTime');

  // ====== STATE ======
  let W, H;
  let mouseX = 0, mouseY = 0;
  let mouseInCanvas = false;
  let state = 'intro';
  let selectedShip = localStorage.getItem('starfallShip') || 'viper';
  let bestScore = parseInt(localStorage.getItem('starfallBest') || '0', 10);
  let audioMuted = localStorage.getItem('starfallMuted') === '1';

  let player = null;
  let enemies = [];
  let particles = [];
  let trail = [];
  let score = 0;
  let combo = 1;
  let comboTimer = 0;
  let wave = 1;
  let waveTimer = 0;
  let spawnInterval = CFG.SPAWN_INTERVAL_BASE;
  let spawnTimer = 0;
  let gameTime = 0;
  let shakeX = 0, shakeY = 0, shakeIntensity = 0;
  let nearMissFlash = 0;
  let gridOffset = 0;
  let scoreDisplayVal = 0;
  let scoreAccum = 0;
  let introTimer = 0;

  // Ambient
  let ambientParticles = [];

  // ====== AUDIO (bundled loop) ======
  const music = new Audio('music/bgm.ogg');
  music.loop = true;
  music.volume = 0.6;

  function applyMute() {
    music.muted = audioMuted;
    soundToggleBtn.innerHTML = audioMuted ? '&#128263;' : '&#128266;';
  }

  function toggleAudio() {
    audioMuted = !audioMuted;
    localStorage.setItem('starfallMuted', audioMuted ? '1' : '0');
    applyMute();
  }

  function playMusic() {
    if (music.paused) {
      music.play().catch(function () {});
    }
  }

  function stopMusic() {
    music.pause();
    music.currentTime = 0;
  }

  // ====== PARTICLES ======
  function spawnParticle(x, y, vx, vy, color, life) {
    if (particles.length >= CFG.MAX_PARTICLES) particles.shift();
    particles.push({ x: x, y: y, vx: vx, vy: vy, color: color, life: life, maxLife: life, size: Math.random() * 2.5 + 0.8 });
  }

  function spawnExplosion(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = Math.random() * 3.5 + 1;
      spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, color, CFG.PARTICLE_LIFE);
    }
  }

  function updateParticles() {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawParticles() {
    ctx.globalAlpha = 1;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var a = p.life / p.maxLife;
      ctx.globalAlpha = a * 0.7;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ====== AMBIENT PARTICLES ======
  function spawnAmbient() {
    ambientParticles.push({
      x: Math.random() * (W || 1600),
      y: Math.random() * (H || 900),
      vx: (Math.random() - 0.5) * 0.25,
      vy: -Math.random() * 0.3 - 0.08,
      size: Math.random() * 1.8 + 0.5,
      life: 1,
      decay: 0.0012 + Math.random() * 0.0015,
    });
  }

  function updateAmbient() {
    if (ambientParticles.length < 36 && Math.random() < 0.12) spawnAmbient();
    for (var i = ambientParticles.length - 1; i >= 0; i--) {
      var p = ambientParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0 || p.y < -10) ambientParticles.splice(i, 1);
    }
  }

  function drawAmbient() {
    ctx.globalAlpha = 1;
    for (var i = 0; i < ambientParticles.length; i++) {
      var p = ambientParticles[i];
      ctx.globalAlpha = p.life * 0.28;
      ctx.fillStyle = PALETTE.ice;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ====== SHIP MODEL DRAWING (minimalist, flat) ======
  function drawShipModel(c, key, x, y, scale, time) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    var ship = SHIPS[key];
    var pulse = Math.sin(time * 2.5) * 0.06 + 0.04;

    if (key === 'viper') {
      c.strokeStyle = ship.accent;
      c.lineWidth = 2;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(0, -20);
      c.lineTo(-14, 14);
      c.lineTo(0, 7);
      c.lineTo(14, 14);
      c.closePath();
      c.stroke();
      // core
      c.fillStyle = ship.accent;
      c.globalAlpha = 0.5 + pulse;
      c.beginPath();
      c.arc(0, 0, 2.5, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
      // wings
      c.fillStyle = ship.accentDark;
      c.beginPath();
      c.arc(-13, 13, 1.6, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(13, 13, 1.6, 0, Math.PI * 2);
      c.fill();
    } else if (key === 'reaper') {
      c.strokeStyle = ship.accent;
      c.lineWidth = 2;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(0, -22);
      c.lineTo(-17, 3);
      c.lineTo(-9, 0);
      c.lineTo(-15, 18);
      c.lineTo(-4, 9);
      c.lineTo(0, 15);
      c.lineTo(4, 9);
      c.lineTo(15, 18);
      c.lineTo(9, 0);
      c.lineTo(17, 3);
      c.closePath();
      c.stroke();
      c.fillStyle = ship.accent;
      c.globalAlpha = 0.5 + pulse;
      c.beginPath();
      c.arc(0, -2, 2.5, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    } else {
      // drift - rounded
      c.strokeStyle = ship.accent;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, -1, 15, 17, 0, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = ship.accentDark;
      c.lineWidth = 1;
      c.globalAlpha = 0.6;
      c.beginPath();
      c.arc(0, -1, 8, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
      // orbiting dots
      c.fillStyle = ship.accent;
      for (var i = 0; i < 3; i++) {
        var a = time * 2 + (i * Math.PI * 2) / 3;
        c.beginPath();
        c.arc(Math.cos(a) * 11, Math.sin(a) * 11 - 1, 1.6, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  function drawShipPreview(canvasEl, key) {
    var c = canvasEl.getContext('2d');
    var cw = canvasEl.width;
    var ch = canvasEl.height;
    var t = performance.now() / 1000;

    c.clearRect(0, 0, cw, ch);
    c.save();
    c.translate(cw / 2, ch / 2);
    // engine
    var fl = 8 + Math.sin(t * 10) * 3;
    c.fillStyle = SHIPS[key].accent;
    c.globalAlpha = 0.14;
    c.beginPath();
    c.ellipse(0, 20, 3, fl, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    drawShipModel(c, key, 0, 0, 1.15, t);
    c.restore();
  }

  // ====== ENEMY MODEL DRAWING ======
  function drawEnemyDart(c, x, y, size, time, color, colorAlt) {
    c.save();
    c.translate(x, y);
    c.strokeStyle = color;
    c.lineWidth = 1.8;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(size, 0);
    c.lineTo(-size * 0.6, -size * 0.5);
    c.lineTo(-size * 0.3, 0);
    c.lineTo(-size * 0.6, size * 0.5);
    c.closePath();
    c.stroke();
    // tail
    var fl = Math.sin(time * 7) * 0.5 + 0.5;
    c.strokeStyle = colorAlt;
    c.globalAlpha = 0.3 + fl * 0.3;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-size * 0.4, 0);
    c.lineTo(-size * 1.1, 0);
    c.stroke();
    c.globalAlpha = 1;
    c.restore();
  }

  function drawEnemyOrb(c, x, y, size, time, color, colorAlt) {
    c.save();
    c.translate(x, y);
    c.strokeStyle = color;
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = color;
    c.globalAlpha = 0.4;
    c.beginPath();
    c.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    for (var i = 0; i < 3; i++) {
      var a = time * 2.2 + (i * Math.PI * 2) / 3;
      var r = size * 0.78;
      c.fillStyle = colorAlt;
      c.beginPath();
      c.arc(Math.cos(a) * r, Math.sin(a) * r, 2.2, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawEnemyShard(c, x, y, size, time, color, colorAlt) {
    c.save();
    c.translate(x, y);
    var rot = time * 1.3;
    c.rotate(rot);
    c.strokeStyle = color;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, -size);
    c.lineTo(-size * 0.65, 0);
    c.lineTo(0, size);
    c.lineTo(size * 0.65, 0);
    c.closePath();
    c.stroke();
    c.fillStyle = color;
    c.globalAlpha = 0.4;
    c.beginPath();
    c.arc(0, 0, 2.5, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    c.restore();
  }

  // ====== PLAYER ======
  function createPlayer() {
    return {
      x: W / 2,
      y: H * 0.65,
      size: CFG.PLAYER_SIZE,
      angle: -Math.PI / 2,
      bobTime: 0,
      shieldPulse: 0,
      ship: selectedShip,
      config: SHIPS[selectedShip],
    };
  }

  function updatePlayer(dt) {
    if (!player || !mouseInCanvas) return;
    var dx = mouseX - player.x;
    var dy = mouseY - player.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var speed = CFG.PLAYER_SPEED * player.config.turnRate;
    if (dist > 2) {
      player.x += dx * speed;
      player.y += dy * speed;
      player.angle = Math.atan2(dy, dx);
    }
    player.x = Math.max(player.size, Math.min(W - player.size, player.x));
    player.y = Math.max(player.size, Math.min(H - player.size, player.y));
    player.bobTime += dt * 0.003;

    trail.push({ x: player.x, y: player.y, t: performance.now(), life: CFG.TRAIL_LENGTH });
    if (trail.length > CFG.TRAIL_LENGTH) trail.shift();

    if (Math.random() < 0.25 * player.config.trailIntensity) {
      spawnParticle(player.x + (Math.random() - 0.5) * 5, player.y + (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 0.4, Math.random() * 0.8, SHIPS[player.ship].accent, 16 + Math.random() * 12);
    }
  }

  function drawPlayer() {
    if (!player) return;
    var bob = Math.sin(player.bobTime * 3) * 2;
    var t = performance.now() / 1000;
    ctx.save();
    ctx.translate(player.x, player.y + bob);

    // trail
    for (var i = 1; i < trail.length; i++) {
      var a = i / trail.length;
      ctx.globalAlpha = a * 0.4;
      ctx.fillStyle = SHIPS[player.ship].accent;
      ctx.beginPath();
      ctx.arc(trail[i].x - player.x, trail[i].y - player.y - bob, a * 2.5 * player.config.trailIntensity, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // shield
    if (player.shieldPulse > 0) {
      ctx.strokeStyle = SHIPS[player.ship].accent;
      ctx.globalAlpha = player.shieldPulse * 0.5;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, player.size * 1.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      player.shieldPulse *= 0.94;
    }

    ctx.save();
    ctx.rotate(player.angle + Math.PI / 2);
    drawShipModel(ctx, player.ship, 0, 0, 1, t);
    ctx.restore();
    ctx.restore();
  }

  // ====== ENEMIES ======
  function spawnEnemy() {
    var type = ENEMY_TYPES[Math.floor(Math.random() * ENEMY_TYPES.length)];
    var side = Math.floor(Math.random() * 4);
    var x, y, margin = 30;
    if (side === 0) { x = -margin; y = Math.random() * H; }
    else if (side === 1) { x = W + margin; y = Math.random() * H; }
    else if (side === 2) { x = Math.random() * W; y = -margin; }
    else { x = Math.random() * W; y = H + margin; }
    enemies.push({ x: x, y: y, type: type, size: type.size, time: Math.random() * 10 });
  }

  function updateEnemies(dt) {
    if (!player) return;
    var mult = 1 + wave * CFG.ENEMY_SPEED_RAMP;
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      var dx = player.x - e.x;
      var dy = player.y - e.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) {
        var sp = CFG.ENEMY_BASE_SPEED * e.type.speed * mult;
        e.x += (dx / dist) * sp;
        e.y += (dy / dist) * sp;
      }
      e.time += dt * 0.003;
      if (e.x < -100 || e.x > W + 100 || e.y < -100 || e.y > H + 100) enemies.splice(i, 1);
    }
  }

  function drawEnemies() {
    var t = performance.now() / 1000;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      e.type.draw(ctx, e.x, e.y, e.size, t, e.type.color, e.type.colorAlt);
    }
  }

  // ====== COLLISIONS ======
  function checkCollisions() {
    if (!player) return;
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      var dx = player.x - e.x;
      var dy = player.y - e.y;
      var dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < player.size + e.size * 0.6) {
        gameOver();
        return;
      }
      if (dist < player.size + CFG.NEAR_MISS_DIST) {
        if (!e.nearMissed) {
          e.nearMissed = true;
          combo = Math.min(combo + 1, 20);
          comboTimer = CFG.COMBO_TIMEOUT;
          score += CFG.NEAR_MISS_SCORE * combo;
          nearMissFlash = 1;
          player.shieldPulse = 1;
          shakeIntensity = Math.min(2.5 + combo * 0.4, 6);
          spawnParticle(e.x, e.y, (Math.random() - 0.5) * 2, -2, PALETTE.white, 24);
        }
      }
    }
  }

  // ====== GRID BACKGROUND ======
  var stars = null;
  function getStars() {
    if (stars) return stars;
    stars = [];
    for (var i = 0; i < 100; i++) {
      stars.push({ x: Math.random(), y: Math.random(), size: Math.random() * 1.3 + 0.4, sp: Math.random() * 2 + 0.8, off: Math.random() * Math.PI * 2 });
    }
    return stars;
  }

  function drawGrid() {
    var horizon = H * CFG.GRID_HORIZON;
    var now = performance.now() / 1000;

    var sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, PALETTE.bgTop);
    sky.addColorStop(1, '#10171e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);

    var s = getStars();
    for (var i = 0; i < s.length; i++) {
      var tw = Math.sin(now * s[i].sp + s[i].off) * 0.4 + 0.6;
      ctx.globalAlpha = tw * 0.55;
      ctx.fillStyle = PALETTE.ice;
      ctx.beginPath();
      ctx.arc(s[i].x * W, s[i].y * horizon, s[i].size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    var floor = ctx.createLinearGradient(0, horizon, 0, H);
    floor.addColorStop(0, 'rgba(20, 28, 38, 0.7)');
    floor.addColorStop(1, 'rgba(8, 10, 13, 0.95)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, horizon, W, H - horizon);

    gridOffset = (gridOffset + CFG.GRID_SPEED) % (H * 0.08);
    ctx.strokeStyle = 'rgba(168, 216, 255, 0.06)';
    ctx.lineWidth = 1;
    for (var i2 = 0; i2 < 30; i2++) {
      var tt = (i2 / 30 + gridOffset / (H * 0.08)) % 1;
      var pt = tt * tt;
      var y = horizon + pt * (H - horizon);
      ctx.globalAlpha = pt * 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (var v = 0; v <= 16; v++) {
      var tx = W / 2 + (v - 8) * (W / 16) * 0.1;
      var bx = (v / 16) * W;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(tx, horizon);
      ctx.lineTo(bx, H);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // horizon glow
    var glow = ctx.createLinearGradient(0, horizon - 2, 0, horizon + 5);
    glow.addColorStop(0, 'transparent');
    glow.addColorStop(0.5, 'rgba(168, 216, 255, 0.10)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon - 2, W, 7);
  }

  // ====== HUD ======
  function updateHUD() {
    scoreDisplayVal += (score - scoreDisplayVal) * 0.15;
    if (Math.abs(scoreDisplayVal - score) < 1) scoreDisplayVal = score;
    scoreDisplay.textContent = Math.floor(scoreDisplayVal);
    comboDisplay.textContent = 'x' + combo;
    comboDisplay.className = 'hud-val combo' + (combo >= 4 ? ' high' : '');
    waveDisplay.textContent = wave;
    enemyDisplay.textContent = enemies.length;
    bestDisplay.textContent = bestScore;
  }

  // ====== GAME OVER ======
  function gameOver() {
    if (state !== 'playing') return;
    state = 'dying';

    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('starfallBest', bestScore.toString());
    }
    finalBestEl.textContent = bestScore;
    finalWaveEl.textContent = wave;
    finalTimeEl.textContent = (gameTime / 1000).toFixed(0) + 's';

    hudEl.classList.add('hidden');
    stopMusic();
    spawnExplosion(player.x, player.y, SHIPS[player.ship].accent, 22);
    spawnExplosion(player.x, player.y, PALETTE.white, 8);
    shakeIntensity = 10;

    setTimeout(function () {
      finalScoreEl.textContent = 0;
      state = 'gameover';
      gameOverScreen.classList.add('active');
      // integer count-up
      var shown = 0;
      var target = Math.floor(score);
      var step = Math.max(1, Math.floor(target / 40));
      var iv = setInterval(function () {
        shown += step;
        if (shown >= target) {
          shown = target;
          clearInterval(iv);
        }
        finalScoreEl.textContent = shown;
      }, 20);
      player = null;
      enemies = [];
      trail = [];
    }, 400);
  }

  // ====== WAVES ======
  function updateWaves(dt) {
    waveTimer += dt;
    if (waveTimer >= CFG.WAVE_DURATION) {
      waveTimer = 0;
      wave++;
      spawnInterval = Math.max(CFG.SPAWN_INTERVAL_MIN, spawnInterval - CFG.SPAWN_INTERVAL_DECAY);
    }
    spawnTimer += dt;
    if (spawnTimer >= spawnInterval) {
      spawnTimer = 0;
      spawnEnemy();
    }
  }

  // ====== SCREEN HELPERS ======
  function showScreen(el) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    el.classList.add('active');
  }

  function renderShipPreviews() {
    var cards = document.querySelectorAll('.ship-card');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].dataset.ship === selectedShip) cards[i].classList.add('selected');
      else cards[i].classList.remove('selected');
    }
  }

  // ====== STARFIELD WARP TRANSITION ======
  function starWarp(onDone) {
    if (!wctx) {
      if (onDone) onDone();
      return;
    }
    var ww = W, wh = H;
    warpCanvas.width = ww;
    warpCanvas.height = wh;
    warpCanvas.style.display = 'block';
    warpCanvas.style.zIndex = '25';
    warpCanvas.style.pointerEvents = 'none';

    var cx = ww / 2, cy = wh / 2;
    var stars = [];
    var i;
    for (i = 0; i < 90; i++) {
      var ang = Math.random() * Math.PI * 2;
      var dist = Math.random() * Math.max(ww, wh) * 0.7;
      stars.push({
        x: cx + Math.cos(ang) * dist,
        y: cy + Math.sin(ang) * dist,
        tx: cx + (Math.random() - 0.5) * 60,
        ty: cy + (Math.random() - 0.5) * 60,
        size: Math.random() * 2 + 1,
        sp: Math.random() * 6 + 4,
      });
    }

    var t0 = performance.now();
    var FORM_MS = 650, BURST_MS = 500;

    function frame(now) {
      var dt = now - t0;
      wctx.clearRect(0, 0, ww, wh);

      var centerGlow = 0;
      if (dt < FORM_MS) {
        // converge inward
        var p = dt / FORM_MS;
        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          s.x += (s.tx - s.x) * 0.18;
          s.y += (s.ty - s.y) * 0.18;
          drawWarpStar(s.x, s.y, s.size * (0.6 + p * 0.9), p * 0.9);
        }
        centerGlow = p;
      } else if (dt < FORM_MS + BURST_MS) {
        // burst outward
        var bp = (dt - FORM_MS) / BURST_MS;
        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          var ang = Math.atan2(s.ty - cy, s.tx - cx) + (Math.random() - 0.5) * 0.4;
          var rad = 40 + bp * Math.max(ww, wh) * 0.8;
          var x = cx + Math.cos(ang) * rad;
          var y = cy + Math.sin(ang) * rad;
          drawWarpStar(x, y, s.size * (1.4 - bp * 0.6), (1 - bp) * 0.9);
        }
        centerGlow = 1 - bp;
      } else {
        warpCanvas.style.display = 'none';
        if (onDone) onDone();
        return;
      }

      // center bright point
      if (centerGlow > 0) {
        var g = wctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
        g.addColorStop(0, 'rgba(168,216,255,' + (centerGlow * 0.9) + ')');
        g.addColorStop(1, 'rgba(168,216,255,0)');
        wctx.fillStyle = g;
        wctx.fillRect(0, 0, ww, wh);
      }

      requestAnimationFrame(frame);
    }

    function drawWarpStar(x, y, size, alpha) {
      wctx.fillStyle = 'rgba(190,225,255,' + alpha + ')';
      wctx.beginPath();
      wctx.arc(x, y, size, 0, Math.PI * 2);
      wctx.fill();
    }

    requestAnimationFrame(frame);
  }

  // ====== STATE TRANSITIONS ======
  function transitionToShipSelect() {
    state = 'transitioning';
    introScreen.classList.add('fade-out');
    audioPrompt.classList.remove('show');
    starWarp(function () {
      introScreen.classList.remove('fade-out');
      introScreen.classList.remove('active');
      shipSelect.classList.add('active');
      state = 'shipselect';
      renderShipPreviews();
      soundToggleBtn.classList.remove('hidden');
    });
  }

  function transitionToPlaying() {
    state = 'transitioning';
    shipSelect.classList.add('fade-out');
    soundToggleBtn.classList.add('hidden');
    starWarp(function () {
      shipSelect.classList.remove('fade-out');
      shipSelect.classList.remove('active');
      hudEl.classList.remove('hidden');
      soundToggleBtn.classList.remove('hidden');
      startGame();
    });
  }

  function transitionToShipSelectFromOver() {
    state = 'transitioning';
    gameOverScreen.classList.add('fade-out');
    hudEl.classList.add('hidden');
    starWarp(function () {
      gameOverScreen.classList.remove('fade-out');
      gameOverScreen.classList.remove('active');
      shipSelect.classList.add('active');
      state = 'shipselect';
      renderShipPreviews();
    });
  }

  // Starfield warp retry
  function restartGame() {
    if (state !== 'gameover') return;
    state = 'transitioning';
    gameOverScreen.classList.add('fade-out');
    hudEl.classList.add('hidden');
    starWarp(function () {
      gameOverScreen.classList.remove('fade-out');
      gameOverScreen.classList.remove('active');
      hudEl.classList.remove('hidden');
      startGame();
    });
  }

  // ====== GAME LIFECYCLE ======
  function startGame() {
    state = 'playing';
    player = createPlayer();
    enemies = [];
    particles = [];
    trail = [];
    score = 0;
    scoreDisplayVal = 0;
    scoreAccum = 0;
    combo = 1;
    comboTimer = 0;
    wave = 1;
    waveTimer = 0;
    gameTime = 0;
    spawnInterval = CFG.SPAWN_INTERVAL_BASE;
    spawnTimer = 0;
    shakeIntensity = 0;
    nearMissFlash = 0;
    bestDisplay.textContent = bestScore;
    playMusic();
  }

  // ====== MAIN LOOP ======
  var lastTime = 0;
  var previewRAF = null;

  function animatePreviews() {
    if (state === 'shipselect') {
      var cvs = document.querySelectorAll('.ship-preview');
      for (var i = 0; i < cvs.length; i++) {
        drawShipPreview(cvs[i], cvs[i].closest('.ship-card').dataset.ship);
      }
    }
    previewRAF = requestAnimationFrame(animatePreviews);
  }

  function gameLoop(ts) {
    var dt = Math.min(ts - lastTime, 50);
    lastTime = ts;

    if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
      canvas.width = W = window.innerWidth;
      canvas.height = H = window.innerHeight;
    }

    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (shakeIntensity > 0.1) {
      ctx.translate((Math.random() - 0.5) * shakeIntensity * 2, (Math.random() - 0.5) * shakeIntensity * 2);
      shakeIntensity *= CFG.SHAKE_DECAY;
    }

    drawGrid();
    updateAmbient();
    drawAmbient();

    if (state === 'intro') {
      introTimer += dt;
      if (introTimer > 2000) audioPrompt.classList.add('show');
      if (introTimer > 4500) audioPrompt.classList.remove('show');
    }

    if (state === 'playing') {
      gameTime += dt;
      updatePlayer(dt);
      updateWaves(dt);
      updateEnemies(dt);
      checkCollisions();
      updateParticles();
      updateHUD();

      // integer score tick via accumulator
      scoreAccum += dt * CFG.SCORE_TICK * combo;
      if (scoreAccum >= 1) {
        var scoreAdd = Math.floor(scoreAccum);
        score += scoreAdd;
        scoreAccum -= scoreAdd;
      }
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) { combo = 1; comboTimer = 0; }
      }
      if (nearMissFlash > 0) nearMissFlash *= 0.92;

      // danger vignette
      if (player) {
        var nearest = Infinity;
        for (var i = 0; i < enemies.length; i++) {
          var ex = player.x - enemies[i].x;
          var ey = player.y - enemies[i].y;
          var d = Math.sqrt(ex * ex + ey * ey);
          if (d < nearest) nearest = d;
        }
        if (nearest < 130) {
          var danger = 1 - nearest / 130;
          ctx.fillStyle = 'rgba(120, 160, 200, ' + (danger * 0.06) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
      if (nearMissFlash > 0.05) {
        ctx.fillStyle = 'rgba(230, 236, 242, ' + (nearMissFlash * 0.08) + ')';
        ctx.fillRect(0, 0, W, H);
      }

      drawParticles();
      drawEnemies();
      drawPlayer();
    }

    if (state === 'dying' || state === 'gameover') {
      updateParticles();
      drawParticles();
    }

    ctx.restore();
    requestAnimationFrame(gameLoop);
  }

  // ====== INPUT ======
  canvas.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
    mouseInCanvas = true;
  });

  canvas.addEventListener('mouseleave', function () {
    mouseInCanvas = false;
  });

  canvas.addEventListener('click', function () {
    if (state === 'intro') transitionToShipSelect();
  });

  introScreen.addEventListener('click', function () {
    if (state === 'intro') transitionToShipSelect();
  });

  startBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (state === 'shipselect' && document.querySelector('.ship-card.selected')) {
      transitionToPlaying();
    }
  });

  var cards = document.querySelectorAll('.ship-card');
  for (var ci = 0; ci < cards.length; ci++) {
    (function (card) {
      card.addEventListener('click', function (e) {
        e.stopPropagation();
        selectedShip = card.dataset.ship;
        localStorage.setItem('starfallShip', selectedShip);
        renderShipPreviews();
      });
    })(cards[ci]);
  }

  playAgainBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    restartGame();
  });

  changeShipBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (state === 'gameover') transitionToShipSelectFromOver();
  });

  soundToggleBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleAudio();
  });

  // ====== INIT ======
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
  applyMute();
  showScreen(introScreen);
  bestDisplay.textContent = bestScore;

  animatePreviews();
  requestAnimationFrame(gameLoop);
})();