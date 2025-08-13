// Neon Arena — Top‑Down Shooter
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const hud = {
    healthText: document.getElementById('healthText'),
    armorText: document.getElementById('armorText'),
    ammoText: document.getElementById('ammoText'),
    scoreText: document.getElementById('scoreText'),
    waveText: document.getElementById('waveText'),
    waveMaxText: document.getElementById('waveMaxText'),
    pauseBtn: document.getElementById('pauseBtn'),
    restartBtn: document.getElementById('restartBtn'),
  };

  const overlay = {
    el: document.getElementById('overlay'),
    title: document.getElementById('overlayTitle'),
    subtitle: document.getElementById('overlaySubtitle'),
    resumeBtn: document.getElementById('resumeBtn'),
    restartBtn: document.getElementById('overlayRestartBtn'),
  };

  const mobile = {
    controls: document.getElementById('mobileControls'),
    joystick: document.getElementById('joystick'),
    stick: document.getElementById('stick'),
    fireBtn: document.getElementById('fireBtn'),
    dashBtn: document.getElementById('dashBtn'),
  };

  const crosshair = document.getElementById('crosshair');

  const W = canvas.width;
  const H = canvas.height;

  // Game State
  const state = {
    paused: false,
    gameOver: false,
    youWin: false,
    score: 0,
    waveIndex: 0,
    waves: [
      { count: 6, speed: 1.2 },
      { count: 10, speed: 1.4 },
      { count: 14, speed: 1.6 },
      { count: 16, speed: 1.8 },
      { count: 20, speed: 2.0 },
    ],
    enemiesRemaining: 0,
    time: 0,
  };
  hud.waveMaxText.textContent = state.waves.length.toString();

  // Utility
  const rand = (min, max) => Math.random() * (max - min) + min;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);

  // Entities
  const player = {
    x: W/2, y: H/2, r: 14,
    color: '#7cf9ff',
    health: 100,
    armor: 0,
    speed: 2.6,
    vx: 0, vy: 0,
    aimX: W/2, aimY: H/2,
    fireCooldown: 0,
    dashCooldown: 0,
    invulnTime: 0,
  };

  const bullets = [];
  const enemies = [];
  const particles = [];
  const pickups = [];

  function spawnWave() {
    const wave = state.waves[state.waveIndex];
    if (!wave) return;
    enemies.length = 0;
    for (let i=0;i<wave.count;i++) {
      const side = Math.floor(rand(0,4));
      let x=0,y=0;
      if (side===0){x=-20;y=rand(0,H);} // left
      if (side===1){x=W+20;y=rand(0,H);} // right
      if (side===2){x=rand(0,W);y=-20;} // top
      if (side===3){x=rand(0,W);y=H+20;} // bottom
      enemies.push({
        x, y, r: 12, hp: 30,
        speed: wave.speed + rand(-0.2,0.4),
        color: '#ff6aa7',
        strafe: rand(0.8,1.5),
        jitter: rand(0.5,1.5),
        knock: 0,
      });
    }
    state.enemiesRemaining = enemies.length;
    hud.waveText.textContent = (state.waveIndex + 1).toString();
  }

  function resetGame() {
    state.paused = false;
    state.gameOver = false;
    state.youWin = false;
    state.score = 0;
    state.waveIndex = 0;
    state.time = 0;
    player.x = W/2; player.y = H/2;
    player.health = 100; player.armor = 0;
    player.vx = 0; player.vy = 0;
    player.invulnTime = 0;
    bullets.length = 0;
    enemies.length = 0;
    particles.length = 0;
    pickups.length = 0;
    spawnWave();
    updateHUD();
    hideOverlay();
  }

  // Input
  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (e.key.toLowerCase() === 'p') togglePause();
    if (e.key.toLowerCase() === 'r') resetGame();
    if (e.code === 'Space') tryFire();
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    player.aimX = (e.clientX - rect.left) * (canvas.width / rect.width);
    player.aimY = (e.clientY - rect.top) * (canvas.height / rect.height);
    crosshair.style.left = e.clientX + 'px';
    crosshair.style.top = e.clientY + 'px';
  });
  canvas.addEventListener('mousedown', () => tryFire());
  hud.pauseBtn.addEventListener('click', togglePause);
  hud.restartBtn.addEventListener('click', resetGame);
  overlay.resumeBtn.addEventListener('click', togglePause);
  overlay.restartBtn.addEventListener('click', resetGame);

  // Mobile joystick
  let joyActive = false, joyCenter = {x:0,y:0};
  function setStick(x,y){
    const r = 55;
    const dx = clamp(x - joyCenter.x, -r, r);
    const dy = clamp(y - joyCenter.y, -r, r);
    mobile.stick.style.left = (joyCenter.x - mobile.joystick.getBoundingClientRect().left + dx - 35) + 'px';
    mobile.stick.style.top  = (joyCenter.y - mobile.joystick.getBoundingClientRect().top  + dy - 35) + 'px';
    // map to keys
    const ax = dx / r, ay = dy / r;
    keys['arrowleft'] = ax < -0.3; keys['a'] = keys['a'] || keys['arrowleft'];
    keys['arrowright'] = ax > 0.3; keys['d'] = keys['d'] || keys['arrowright'];
    keys['arrowup'] = ay < -0.3; keys['w'] = keys['w'] || keys['arrowup'];
    keys['arrowdown'] = ay > 0.3; keys['s'] = keys['s'] || keys['arrowdown'];
  }
  mobile.joystick.addEventListener('touchstart', e => {
    joyActive = true;
    joyCenter = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  });
  mobile.joystick.addEventListener('touchmove', e => {
    if (!joyActive) return;
    setStick(e.touches[0].clientX, e.touches[0].clientY);
  });
  mobile.joystick.addEventListener('touchend', () => {
    joyActive = false;
    mobile.stick.style.left = '40px';
    mobile.stick.style.top = '40px';
    keys['arrowleft']=keys['arrowright']=keys['arrowup']=keys['arrowdown']=false;
    keys['a']=keys['d']=keys['w']=keys['s']=false;
  });
  mobile.fireBtn.addEventListener('touchstart', tryFire);
  mobile.dashBtn.addEventListener('touchstart', () => dash());

  function togglePause() {
    if (state.gameOver || state.youWin) return;
    state.paused = !state.paused;
    if (state.paused) {
      showOverlay('Paused', 'Take a breath. Enemies will wait.');
    } else {
      hideOverlay();
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }
  function showOverlay(title, subtitle='') {
    overlay.title.textContent = title;
    overlay.subtitle.textContent = subtitle;
    overlay.el.classList.remove('hidden');
  }
  function hideOverlay() { overlay.el.classList.add('hidden'); }

  function updateHUD() {
    hud.healthText.textContent = Math.max(0, Math.ceil(player.health)).toString();
    hud.armorText.textContent = Math.ceil(player.armor).toString();
    hud.scoreText.textContent = state.score.toString();
    hud.waveText.textContent = (state.waveIndex + 1).toString();
  }

  // Shooting
  function tryFire() {
    if (state.paused || state.gameOver || state.youWin) return;
    if (player.fireCooldown > 0) return;
    const angle = Math.atan2(player.aimY - player.y, player.aimX - player.x);
    const speed = 7;
    bullets.push({
      x: player.x + Math.cos(angle) * (player.r+6),
      y: player.y + Math.sin(angle) * (player.r+6),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 90,
      r: 4,
    });
    player.fireCooldown = 90; // ms
    // muzzle particles
    for (let i=0;i<6;i++){
      particles.push({
        x: player.x, y: player.y,
        vx: Math.cos(angle)+rand(-1,1),
        vy: Math.sin(angle)+rand(-1,1),
        life: rand(10,20),
        r: rand(1,2.5),
        color: 'rgba(180,255,255,.8)'
      });
    }
  }

  function dash() {
    if (player.dashCooldown > 0) return;
    const dx = player.aimX - player.x;
    const dy = player.aimY - player.y;
    const len = Math.hypot(dx, dy) || 1;
    player.vx += (dx/len) * 9;
    player.vy += (dy/len) * 9;
    player.invulnTime = 300;
    player.dashCooldown = 1000;
  }

  // Spawns
  function spawnPickup(x, y) {
    const type = Math.random() < 0.6 ? 'health' : 'armor';
    const amount = type === 'health' ? 20 : 15;
    pickups.push({ x, y, r: 10, type, amount, pulse: 0 });
  }

  // Game loop
  let lastTime = performance.now();
  function loop(now) {
    if (state.paused) return;
    const dt = Math.min(40, now - lastTime); // ms
    lastTime = now;
    state.time += dt;

    update(dt / 16.6667);
    render();

    if (!state.gameOver && !state.youWin) {
      requestAnimationFrame(loop);
    }
  }

  function update(t) {
    // Input movement
    let mx = 0, my = 0;
    if (keys['a'] || keys['arrowleft']) mx -= 1;
    if (keys['d'] || keys['arrowright']) mx += 1;
    if (keys['w'] || keys['arrowup']) my -= 1;
    if (keys['s'] || keys['arrowdown']) my += 1;
    const mag = Math.hypot(mx, my) || 1;
    mx /= mag; my /= mag;

    const accel = player.speed;
    player.vx += mx * accel * t;
    player.vy += my * accel * t;

    // Damping
    player.vx *= 0.88;
    player.vy *= 0.88;

    // Movement and wall clamp
    player.x = clamp(player.x + player.vx, 20, W-20);
    player.y = clamp(player.y + player.vy, 20, H-20);

    // Cooldowns
    player.fireCooldown = Math.max(0, player.fireCooldown - 100 * t);
    player.dashCooldown = Math.max(0, player.dashCooldown - 100 * t);
    player.invulnTime = Math.max(0, player.invulnTime - 100 * t);

    // Bullets
    for (let i=bullets.length-1;i>=0;i--) {
      const b = bullets[i];
      b.x += b.vx * t;
      b.y += b.vy * t;
      b.life -= t;
      // Remove if out of bounds
      if (b.life <= 0 || b.x < -10 || b.x > W+10 || b.y < -10 || b.y > H+10) {
        bullets.splice(i,1);
        continue;
      }
      // Collide with enemies
      for (let j=enemies.length-1;j>=0;j--) {
        const e = enemies[j];
        if (dist(b.x,b.y,e.x,e.y) < e.r + b.r) {
          e.hp -= 20;
          e.knock = 6;
          bullets.splice(i,1);
          // hit particles
          for (let k=0;k<8;k++){
            particles.push({
              x: e.x, y: e.y,
              vx: rand(-2,2), vy: rand(-2,2),
              life: rand(8,16), r: rand(1,2.5),
              color: 'rgba(255,120,180,.85)'
            });
          }
          if (e.hp <= 0) {
            enemies.splice(j,1);
            state.score += 50;
            state.enemiesRemaining--;
            if (Math.random() < 0.25) spawnPickup(e.x, e.y);
            updateHUD();
            // win check
            if (state.enemiesRemaining <= 0) {
              state.waveIndex++;
              if (state.waveIndex >= state.waves.length) {
                youWin();
              } else {
                spawnWave();
              }
            }
          }
          break;
        }
      }
    }

    // Enemies move toward player
    for (const e of enemies) {
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const tx = dx/d, ty = dy/d;
      const sway = Math.sin((state.time * 0.004) + e.strafe) * 0.6;
      e.x += (tx * e.speed + -ty * sway * e.jitter) * t * 2.2;
      e.y += (ty * e.speed +  tx * sway * e.jitter) * t * 2.2;

      if (e.knock > 0) {
        e.x -= tx * e.knock * t;
        e.y -= ty * e.knock * t;
        e.knock -= 0.9 * t;
      }

      // Enemy collides with player
      const d2 = dist(e.x,e.y,player.x,player.y);
      if (d2 < e.r + player.r) {
        if (player.invulnTime <= 0) {
          let dmg = 15;
          if (player.armor > 0) {
            const absorb = Math.min(player.armor, dmg * 0.5);
            player.armor -= absorb;
            dmg -= absorb;
          }
          player.health -= dmg;
          player.invulnTime = 300;
          // hurt particles
          for (let k=0;k<10;k++){
            particles.push({
              x: player.x, y: player.y,
              vx: rand(-2,2), vy: rand(-2,2),
              life: rand(8,14), r: rand(1,2.2),
              color: 'rgba(120,220,255,.85)'
            });
          }
          updateHUD();
          if (player.health <= 0) gameOver();
        }
        // Push enemy slightly back
        const overlap = (e.r + player.r) - d2;
        e.x -= (dx/d) * overlap * 0.4;
        e.y -= (dy/d) * overlap * 0.4;
      }

      // Clamp enemies to arena bounds with bounce
      if (e.x < 12 || e.x > W-12) e.x = clamp(e.x, 12, W-12);
      if (e.y < 12 || e.y > H-12) e.y = clamp(e.y, 12, H-12);
    }

    // Pickups
    for (let i=pickups.length-1;i>=0;i--) {
      const p = pickups[i];
      p.pulse += 0.15 * t;
      if (dist(p.x,p.y,player.x,player.y) < player.r + p.r) {
        if (p.type === 'health') player.health = Math.min(100, player.health + p.amount);
        if (p.type === 'armor')  player.armor  = Math.min(100, player.armor  + p.amount);
        pickups.splice(i,1);
        updateHUD();
      }
    }

    // Particles
    for (let i=particles.length-1;i>=0;i--) {
      const p = particles[i];
      p.x += p.vx * t;
      p.y += p.vy * t;
      p.life -= t;
      if (p.life <= 0) particles.splice(i,1);
    }
  }

  function youWin() {
    state.youWin = true;
    showOverlay('You Win 🎉', `Final Score: ${state.score}`);
  }
  function gameOver() {
    state.gameOver = true;
    showOverlay('Game Over 💀', `Final Score: ${state.score}`);
  }

  function render() {
    // background grid
    ctx.clearRect(0,0,W,H);
    drawGrid();
    // pickups
    for (const p of pickups) drawPickup(p);
    // bullets
    for (const b of bullets) drawBullet(b);
    // enemies
    for (const e of enemies) drawEnemy(e);
    // player
    drawPlayer();

    // particles
    for (const p of particles) drawParticle(p);

    // HUD cooldown hints (small bars around crosshair)
    drawCooldowns();
  }

  function drawGrid() {
    // subtle neon grid
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = 'rgba(0,255,255,0.08)';
    const gap = 32;
    for (let x=0;x<W;x+=gap) {
      ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke();
    }
    for (let y=0;y<H;y+=gap) {
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke();
    }
    // vignette
    const grd = ctx.createRadialGradient(W/2,H/2,Math.min(W,H)/6,W/2,H/2,Math.max(W,H)/1.1);
    grd.addColorStop(0,'rgba(0,0,0,0)');
    grd.addColorStop(1,'rgba(0,0,0,0.55)');
    ctx.fillStyle = grd;
    ctx.fillRect(0,0,W,H);
    ctx.restore();
  }

  function drawPlayer() {
    ctx.save();
    const glow = player.invulnTime > 0 ? 0.6 : 0.35;
    ctx.shadowColor = `rgba(120,255,255,${glow})`;
    ctx.shadowBlur = 18;
    // body
    ctx.fillStyle = '#7cf9ff';
    ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI*2); ctx.fill();
    // direction triangle
    const ang = Math.atan2(player.aimY-player.y, player.aimX-player.x);
    ctx.translate(player.x, player.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#0b0f1a';
    ctx.beginPath();
    ctx.moveTo(8,0); ctx.lineTo(-8,-6); ctx.lineTo(-8,6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.shadowColor = 'rgba(255,120,180,0.6)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = e.color;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI*2); ctx.fill();
    // eye
    ctx.fillStyle = '#0b0f1a';
    ctx.beginPath(); ctx.arc(e.x+3, e.y, 3, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }

  function drawBullet(b) {
    ctx.save();
    ctx.shadowColor = 'rgba(180,255,255,.7)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#bafcff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }

  function drawPickup(p) {
    ctx.save();
    ctx.shadowColor = p.type==='health' ? 'rgba(100,255,140,.7)' : 'rgba(100,160,255,.7)';
    ctx.shadowBlur = 12;
    ctx.translate(p.x, p.y);
    const scale = 1 + Math.sin(p.pulse) * 0.08;
    ctx.scale(scale, scale);
    ctx.fillStyle = p.type==='health' ? '#6bffaa' : '#69a9ff';
    ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#0b0f1a';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.type==='health' ? '+' : '⛨', 0, 0);
    ctx.restore();
  }

  function drawParticle(p) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life/12, 0, 1);
    ctx.fillStyle = p.color || 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }

  function drawCooldowns() {
    const fireRatio = 1 - (player.fireCooldown / 90);
    const dashRatio = 1 - (player.dashCooldown / 1000);
    const cx = player.aimX, cy = player.aimY;
    // outer ring
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI*2); ctx.stroke();
    // fire arc
    ctx.strokeStyle = '#bafcff';
    ctx.beginPath(); ctx.arc(cx, cy, 22, -Math.PI/2, -Math.PI/2 + Math.PI*2*fireRatio); ctx.stroke();
    // dash arc
    ctx.strokeStyle = '#85a8ff';
    ctx.beginPath(); ctx.arc(cx, cy, 18, -Math.PI/2, -Math.PI/2 + Math.PI*2*dashRatio); ctx.stroke();
    ctx.restore();
  }

  // Start
  resetGame();
  requestAnimationFrame(loop);
})();