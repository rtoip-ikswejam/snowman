(() => {
  const screen = document.getElementById('screen');
  const sctx = screen.getContext('2d'); sctx.imageSmoothingEnabled = false;

  const BASE_W = 400, BASE_H = 120;
  const FIXED_SCALE = 2; // zmień na 1/2/3

  const off = document.createElement('canvas'); off.width = BASE_W; off.height = BASE_H;
  const ctx = off.getContext('2d'); ctx.imageSmoothingEnabled = false;

  const btnMain = document.getElementById('btnMain');
  const scoreText = document.getElementById('scoreText');
  const diag = document.getElementById('diag');
  const overlay = document.getElementById('overlay');
  const I = Math.round;

  const show = (el,msg)=>{ el.style.display='block'; el.textContent=msg; };

  function resizeScreen(){ const N = Math.max(1, Math.floor(FIXED_SCALE)); screen.width = BASE_W*N; screen.height = BASE_H*N; }
  window.addEventListener('resize', resizeScreen); resizeScreen();

  const snowImg = document.getElementById('snowSprite');
  const grinchImg = document.getElementById('grinchSprite');

  let ASSETS = { snowman: null, grinch: null }, assetsReady = false;

  async function ensureAssets(){
    try{
      if('decode' in snowImg) await snowImg.decode();
      if('decode' in grinchImg) await grinchImg.decode();
    }catch(e){ /* ignore */ }
    const ok = !!(snowImg.naturalWidth && grinchImg.naturalWidth);
    if (ok){
      ASSETS.snowman = snowImg; ASSETS.grinch = grinchImg; assetsReady = true;
      show(diag, `Sprite'y: OK (balwanek ${snowImg.naturalWidth}x${snowImg.naturalHeight}, grinch ${grinchImg.naturalWidth}x${grinchImg.naturalHeight})`);
    } else {
      show(diag, 'Ładowanie PNG… (sprawdź nazwy/położenie)');
      snowImg.onload = ()=>{ ensureAssets(); };
      grinchImg.onload = ()=>{ ensureAssets(); };
      snowImg.onerror = ()=> show(overlay,'Błąd wczytania: balwanek.png');
      grinchImg.onerror = ()=> show(overlay,'Błąd wczytania: grinch.png');
    }
  }
  ensureAssets();

  const GROUND_Y = 100; const BASE_SPEED = 95;
  // Tuning (z v13): wyższy skok, mniejszy grinch
  const TARGET_H_SNOWMAN = 80;        // bałwan
  const TARGET_H_GRINCH  = 68;        // grinch ~ −25% vs 90
  const physics = { GRAVITY: 840, JUMP: 520 }; // wyższy skok

  let running=false, score=0, obstacles=[]; let lastTime=0, elapsed=0, spawnTimer=0;
  const player={ x:42, y:GROUND_Y, w:24, h:24, vy:0 };

  // Przyspieszanie: +10% co 15 min (900 s)
  const speedMultiplier = () => Math.pow(1.10, Math.floor(elapsed / 900));
  const rnd = Math.random; const expRand = m => -Math.log(1-rnd()) * m;

  function fmtScore(n){ return String(Math.max(0,n)).padStart(4,'0').slice(-4); }
  function renderScore(){ scoreText.textContent = fmtScore(score); }

  function reset(){ running=false; score=0; obstacles=[]; player.y=GROUND_Y; player.vy=0; elapsed=0; spawnTimer=0; lastTime=performance.now(); renderScore(); drawScene(); btnMain.textContent='START'; btnMain.disabled=false; }
  function start(){ if(running) return; reset(); running=true; lastTime=performance.now(); btnMain.textContent='PRZEGRANA? KLIKNIJ, ABY ZAGRAĆ PONOWNIE'; requestAnimationFrame(loop); }
  function gameOver(){ running=false; renderScore(); btnMain.textContent='PRZEGRANA — ZAGRAJ PONOWNIE'; }
  function jump(){ if(!running) return; if(player.y >= GROUND_Y) player.vy = -physics.JUMP; }

  btnMain.addEventListener('click', ()=>{ if(!running) start(); else reset(); });
  window.addEventListener('keydown', e=>{ if(e.code==='Space'){ if(!running) start(); else jump(); e.preventDefault(); }});
  screen.addEventListener('mousedown', e=>{ if(e.button===0){ if(!running) start(); else jump(); }});

  function loop(now){ if(!running) return; const dt=Math.min(0.033,(now-lastTime)/1000); lastTime=now; elapsed+=dt; update(dt); drawScene(); requestAnimationFrame(loop); }

  function update(dt){
    player.vy += physics.GRAVITY * dt; player.y += player.vy * dt; if(player.y > GROUND_Y){ player.y = GROUND_Y; player.vy = 0; }
    spawnTimer -= dt;
    if (spawnTimer <= 0){
      const o = spawnObstacle();
      const airTime = (2*physics.JUMP)/physics.GRAVITY; // ~1.24s
      const landingBuffer = 0.12 + rnd()*0.25;
      const speed = BASE_SPEED * speedMultiplier();
      const minGapPx = speed * (airTime + landingBuffer) + o.w + player.w*0.2;
      const minGapTime = minGapPx / speed;
      const baseMean = 0.6; const mean = Math.max(0.20, baseMean * (BASE_SPEED / speed));
      spawnTimer = minGapTime + expRand(mean);
    }
    const speed = BASE_SPEED * speedMultiplier();
    for(let i=obstacles.length-1;i>=0;i--){
      const o=obstacles[i]; o.x -= speed*dt;
      if(o.x + o.w < 0){ obstacles.splice(i,1); score++; renderScore(); continue; }
      // --- ELIPTYCZNY HITBOX BAŁWANA kontra prostokątny hitbox grincha ---
      const rO = obstacleHitboxRect(o);
      const hit = ellipseIntersectsRect(playerEllipseHB(), rO);
      if(hit){ gameOver(); return; }
    }
  }

  function optimalDownscaleDen(naturalH, maxH){ return Math.max(1, Math.ceil(naturalH / maxH)); }

  function spawnObstacle(){
    let w = 22, h = 22, den = 1;
    const g = ASSETS.grinch;
    if (assetsReady && g && g.naturalWidth){
      den = optimalDownscaleDen(g.naturalHeight, TARGET_H_GRINCH);
      h = Math.floor(g.naturalHeight/den);
      w = Math.floor(g.naturalWidth/den);
      if (Math.random()<0.5){ den = Math.max(1, Math.min(den + (Math.random()<0.5?-1:1), 64)); h = Math.floor(g.naturalHeight/den); w = Math.floor(g.naturalWidth/den); }
      if (h > TARGET_H_GRINCH){ den = optimalDownscaleDen(g.naturalHeight, TARGET_H_GRINCH); h = Math.floor(g.naturalHeight/den); w = Math.floor(g.naturalWidth/den); }
    }
    const o = { x: BASE_W + 6, y: GROUND_Y - h, w, h, den };
    obstacles.push(o); return o;
  }

  // --- HITBOXY ---
  // 1) Elipsa dla bałwana: centrum i promienie zależne od aktualnego w/h
  function playerEllipseHB(){
    // Po narysowaniu player.w/h odpowiadają rozmiarowi sprite'a.
    const w = player.w, h = player.h;
    const left = player.x - w/2, top = player.y - h;
    // Ustalmy środek trochę poniżej połowy (większy dolny korpus):
    const cx = player.x;
    const cy = top + h * 0.58;    // 58% wysokości od góry
    const rx = w * 0.36;          // ~72% szerokości (połowa po bokach)
    const ry = h * 0.42;          // ~84% wysokości (zapas pionowy)
    return { cx, cy, rx, ry };
  }

  // 2) Prostokątny hitbox grincha z ułamkami (czubek głowy i brzegi pominięte)
  function obstacleHitboxRect(o){
    const frac = { left: 0.10, right: 0.10, top: 0.15, bottom: 0.00 };
    const hbW = Math.round(o.w * (1 - frac.left - frac.right));
    const hbH = Math.round(o.h * (1 - frac.top  - frac.bottom));
    const hbX = Math.round(o.x + o.w * frac.left);
    const hbY = Math.round(o.y + o.h * frac.top);
    return { x: hbX, y: hbY, w: hbW, h: hbH };
  }

  // 3) Test: elipsa kontra prostokąt — transformacja do przestrzeni koła jednostkowego
  function ellipseIntersectsRect(ell, r){
    const { cx, cy, rx, ry } = ell;
    // Skaluje współrzędne prostokąta względem elipsy (powstaje prostokąt w przestrzeni koła o promieniu 1)
    const left   = (r.x - cx)        / rx;
    const right  = (r.x + r.w - cx)  / rx;
    const top    = (r.y - cy)        / ry;
    const bottom = (r.y + r.h - cy)  / ry;
    // Najbliższy punkt prostokąta względem (0,0)
    let nx = 0; if (0 < left) nx = left; else if (0 > right) nx = right;
    let ny = 0; if (0 < top)  ny = top;  else if (0 > bottom) ny = bottom;
    return (nx*nx + ny*ny) <= 1; // kolizja jeśli odległość <= promień koła (1)
  }

  function rectsOverlap(a, b){
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function drawScene(){
    ctx.clearRect(0,0,BASE_W,BASE_H);
    ctx.strokeStyle='#000'; ctx.beginPath(); ctx.moveTo(0, I(100)+0.5); ctx.lineTo(BASE_W, I(100)+0.5); ctx.stroke();

    if (assetsReady && ASSETS.snowman && ASSETS.snowman.naturalWidth){
      const s = ASSETS.snowman; const den = optimalDownscaleDen(s.naturalHeight, TARGET_H_SNOWMAN);
      const w = Math.floor(s.naturalWidth/den), h = Math.floor(s.naturalHeight/den);
      player.w = w; player.h = h; const x = I(player.x - w/2), y = I(player.y - h);
      ctx.drawImage(s, 0,0,s.naturalWidth,s.naturalHeight, x,y, w,h);
    }

    for(const o of obstacles){
      if (assetsReady && ASSETS.grinch && ASSETS.grinch.naturalWidth){
        const g = ASSETS.grinch; const w = Math.floor(g.naturalWidth/o.den), h = Math.floor(g.naturalHeight/o.den);
        o.w = w; o.h = h; o.y = 100 - h;
        ctx.drawImage(g, 0,0,g.naturalWidth,g.naturalHeight, I(o.x), I(o.y), w, h);
      } else {
        ctx.fillStyle='#000'; ctx.fillRect(I(o.x), I(o.y), o.w, o.h);
      }
    }

    sctx.imageSmoothingEnabled=false; sctx.clearRect(0,0,screen.width,screen.height); sctx.drawImage(off, 0, 0, screen.width, screen.height);
  }

  reset();
})();