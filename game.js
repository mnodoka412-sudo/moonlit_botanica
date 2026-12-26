(() => {
  const canvas = document.getElementById('sceneCanvas');
  const ctx = canvas.getContext('2d');
  const toastEl = document.getElementById('toast');
  const petBubble = document.getElementById('petBubble');
  const drawerTitle = document.getElementById('drawerTitle');
  const drawerSub = document.getElementById('drawerSub');
  const drawerBody = document.getElementById('drawerBody');

  const SAVE_KEY = 'moonlit_botanica_v1';

  // --- マスターデータ（収集要素たっぷり） ---
  const PLANTS = [
    { id: 'moon_mint',   name: '月光ミント',   ico: '🌿', rarity: 'B', cost: 20, grow: 10, sell: 45 },
    { id: 'star_berry',  name: '星苺',         ico: '🍓', rarity: 'B', cost: 35, grow: 14, sell: 75 },
    { id: 'dew_tulip',   name: '露チューリップ', ico: '🌷', rarity: 'A', cost: 60, grow: 18, sell: 130 },
    { id: 'aurora_herb', name: 'オーロラ草',   ico: '🪻', rarity: 'A', cost: 90, grow: 22, sell: 190 },
    { id: 'cloud_lotus', name: '雲の睡蓮',     ico: '🪷', rarity: 'S', cost: 140, grow: 26, sell: 310 },
    { id: 'luna_rose',   name: 'ルナローズ',   ico: '🌹', rarity: 'S', cost: 200, grow: 30, sell: 440 },
  ];

  const FISHES = [
    { id: 'silver_minnow', name: '銀メダカ',     ico: '🐟', rarity: 'B', sell: 40 },
    { id: 'glass_jelly',   name: 'ガラスクラゲ', ico: '🪼', rarity: 'A', sell: 110 },
    { id: 'comet_koi',     name: '彗星コイ',     ico: '🐠', rarity: 'A', sell: 145 },
    { id: 'moon_dolphin',  name: '月影イルカ',   ico: '🐬', rarity: 'S', sell: 320 },
  ];

  const RECIPES = [
    { id: 'mint_tea',     name: '月光ハーブティー', ico: '🍵', need: { moon_mint: 2 },             sell: 135, desc: '心を静める夜のお茶' },
    { id: 'berry_jam',    name: '星苺のコンフィチュール', ico: '🫙', need: { star_berry: 2 },      sell: 210, desc: 'きらめく朝市の人気品' },
    { id: 'jelly_lamp',   name: 'クラゲの硝子灯',   ico: '🏮', need: { glass_jelly: 1, dew_tulip: 1 }, sell: 340, desc: '淡く揺れる魔法のランプ' },
    { id: 'aurora_perfume', name: 'オーロラ香水',   ico: '🧴', need: { aurora_herb: 1, luna_rose: 1 }, sell: 780, desc: '温室の記憶を閉じ込めた香り' },
  ];

  const DECORS = [
    { id: 'lanterns', name: '吊りランタン',   ico: '🏮', cost: 120, desc: '天井に温かい灯りがともる' },
    { id: 'fountain', name: '星光の噴水',     ico: '⛲', cost: 240, desc: '水のきらめきが温室に広がる' },
    { id: 'bookshelf', name: '植物図鑑の本棚', ico: '📚', cost: 180, desc: '研究家の雰囲気を演出' },
    { id: 'windchime', name: '銀の風鈴',      ico: '🎐', cost: 150, desc: '澄んだ音色が響く装飾' },
  ];

  const defaultState = () => ({
    day: 1,
    gold: 180,
    dew: 24,
    timeMode: 0, // 0: 夜, 1: 夕暮れ, 2: 朝霧
    selectedSeed: 'moon_mint',
    tab: 'garden',
    plots: Array.from({ length: 6 }, () => ({ plantId: null, progress: 0, ready: false })),
    inv: { moon_mint: 1, star_berry: 0, dew_tulip: 0, aurora_herb: 0, cloud_lotus: 0, luna_rose: 0, glass_jelly: 0 },
    crafted: {},
    decors: ['lanterns'],
    dex: { moon_mint: true },
    petAffinity: 0,
  });

  let state = defaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) state = { ...defaultState(), ...JSON.parse(raw) };
  } catch {}
  const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {} };

  // Audio
  let audioCtx = null;
  let muted = false;
  const tone = (freq = 523, dur = 0.14, type = 'sine', vol = 0.06) => {
    if (muted) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  };

  let toastTimer = 0;
  const showToast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    toastTimer = 2.2;
  };

  // --- Fishing Minigame State ---
  const fishGame = { active: false, pos: 0.1, dir: 1, zoneStart: 0.35, zoneWidth: 0.24, speed: 0.85 };

  // --- Canvas High-DPI Graphics ---
  let w = window.innerWidth, h = window.innerHeight;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  window.addEventListener('resize', resize);
  resize();

  // 星・蛍パーティクル
  const fireflies = Array.from({ length: 28 }, () => ({
    x: Math.random() * 1, y: Math.random() * 0.72,
    r: 1.4 + Math.random() * 2.2,
    vx: (Math.random() - 0.5) * 0.015,
    vy: (Math.random() - 0.5) * 0.012,
    phase: Math.random() * Math.PI * 2,
  }));
  const sparkles = [];
  const spawnSparkles = (x, y, color = '#ffe39e', n = 12) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      sparkles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: 0.7, color });
    }
  };

  // キャンバス上の猫をタップしてなでる
  const getPetPos = () => ({ x: w * (w >= 900 ? 0.34 : 0.5), y: h * (w >= 900 ? 0.76 : 0.43) });
  canvas.addEventListener('pointerdown', (e) => {
    const pet = getPetPos();
    if (Math.hypot(e.clientX - pet.x, e.clientY - pet.y) < 52) {
      state.petAffinity++;
      state.dew += 1;
      spawnSparkles(pet.x, pet.y - 16, '#ffb6c1', 10);
      tone(660, 0.12, 'triangle', 0.06);
      petBubble.textContent = state.petAffinity % 3 === 0 ? 'なでなで大好き♪ (+💧1)' : 'ごろごろ… (+💧1)';
      petBubble.classList.remove('hidden');
      setTimeout(() => petBubble.classList.add('hidden'), 1400);
      save();
      updateHeader();
    } else {
      spawnSparkles(e.clientX, e.clientY, '#9de8dc', 6);
    }
  });

  const drawScene = (t, dt) => {
    // 1. 空グラデーション（時間帯で変化）
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (state.timeMode === 0) {
      sky.addColorStop(0, '#0a1020'); sky.addColorStop(0.55, '#192a46'); sky.addColorStop(1, '#12222b');
    } else if (state.timeMode === 1) {
      sky.addColorStop(0, '#2a1d3d'); sky.addColorStop(0.52, '#7c4559'); sky.addColorStop(1, '#2a2232');
    } else {
      sky.addColorStop(0, '#264459'); sky.addColorStop(0.55, '#599499'); sky.addColorStop(1, '#243c3a');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const cx = w >= 900 ? w * 0.34 : w * 0.5;
    const baseY = w >= 900 ? h * 0.8 : h * 0.46;

    // 2. 月とハロー
    const moonX = cx + 95, moonY = h * 0.18;
    const mg = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 120);
    mg.addColorStop(0, 'rgba(255, 242, 196, 0.85)');
    mg.addColorStop(0.35, 'rgba(255, 232, 168, 0.22)');
    mg.addColorStop(1, 'rgba(255, 232, 168, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(moonX, moonY, 120, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#fff3cc';
    ctx.beginPath(); ctx.arc(moonX, moonY, 26, 0, Math.PI * 2); ctx.fill();

    // 3. 遠景の山並み
    ctx.fillStyle = state.timeMode === 2 ? 'rgba(30, 62, 68, 0.65)' : 'rgba(14, 24, 40, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.quadraticCurveTo(w * 0.25, baseY - 120, w * 0.55, baseY - 30);
    ctx.quadraticCurveTo(w * 0.8, baseY - 95, w, baseY - 10);
    ctx.lineTo(w, h);
    ctx.fill();

    // 4. ガラス温室のドーム
    const domeR = Math.min(w * 0.42, 230);
    const domeG = ctx.createRadialGradient(cx, baseY - domeR * 0.6, 20, cx, baseY - domeR * 0.3, domeR);
    domeG.addColorStop(0, 'rgba(162, 238, 224, 0.16)');
    domeG.addColorStop(1, 'rgba(20, 38, 52, 0.48)');
    ctx.fillStyle = domeG;
    ctx.beginPath();
    ctx.arc(cx, baseY, domeR, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    // ドームのアイアンアーチ
    ctx.strokeStyle = 'rgba(232, 200, 134, 0.58)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, baseY, domeR, Math.PI, 0);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(232, 200, 134, 0.32)';
    for (const frac of [-0.55, 0, 0.55]) {
      ctx.beginPath();
      ctx.ellipse(cx, baseY, Math.abs(domeR * frac) + 18, domeR, 0, Math.PI, 0);
      ctx.stroke();
    }

    // 床テラス
    const floorG = ctx.createLinearGradient(0, baseY - 10, 0, baseY + 60);
    floorG.addColorStop(0, '#2a3946');
    floorG.addColorStop(1, '#141c28');
    ctx.fillStyle = floorG;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, domeR + 28, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. 模様替えデコレーション
    if (state.decors.includes('lanterns')) {
      for (const ox of [-domeR * 0.48, 0, domeR * 0.48]) {
        const lx = cx + ox;
        const ly = baseY - domeR * 0.72 + Math.sin(t * 2 + ox) * 3;
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36);
        lg.addColorStop(0, 'rgba(255, 224, 140, 0.9)');
        lg.addColorStop(1, 'rgba(255, 190, 90, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, 36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff0b8';
        ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (state.decors.includes('fountain')) {
      ctx.fillStyle = 'rgba(130, 232, 245, 0.55)';
      ctx.beginPath(); ctx.ellipse(cx - 88, baseY - 6, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c8f8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 88, baseY - 12);
      ctx.lineTo(cx - 88, baseY - 34 + Math.sin(t * 6) * 4);
      ctx.stroke();
    }
    if (state.decors.includes('bookshelf')) {
      ctx.fillStyle = '#5a3d2b';
      ctx.fillRect(cx + 76, baseY - 58, 36, 52);
      ctx.fillStyle = '#d4b46a';
      ctx.fillRect(cx + 80, baseY - 46, 28, 6);
      ctx.fillStyle = '#74d6c6';
      ctx.fillRect(cx + 80, baseY - 30, 28, 6);
    }

    // 6. 温室内のプランター（成長に合わせて表示）
    state.plots.forEach((p, idx) => {
      const px = cx - 95 + idx * 38;
      const py = baseY - 18 + (idx % 2) * 8;
      ctx.fillStyle = '#6c4834';
      ctx.beginPath(); ctx.roundRect(px - 13, py, 26, 14, 4); ctx.fill();
      if (p.plantId) {
        const plant = PLANTS.find(x => x.id === p.plantId);
        const scale = p.ready ? 1.15 : (0.55 + 0.55 * (p.progress / plant.grow));
        ctx.save();
        ctx.translate(px, py - 2);
        ctx.scale(scale, scale);
        ctx.font = '20px serif';
        ctx.textAlign = 'center';
        ctx.fillText(plant.ico, 0, 0);
        ctx.restore();
      }
    });

    // 7. 相棒の白猫（タップで喜ぶ）
    const pet = getPetPos();
    const bob = Math.sin(t * 3.2) * 2.5;
    ctx.fillStyle = '#f8f4ee';
    ctx.beginPath(); ctx.ellipse(pet.x, pet.y + bob, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(pet.x + 6, pet.y - 11 + bob, 10, 0, Math.PI * 2); ctx.fill();
    // 耳
    ctx.beginPath();
    ctx.moveTo(pet.x - 1, pet.y - 18 + bob); ctx.lineTo(pet.x + 2, pet.y - 28 + bob); ctx.lineTo(pet.x + 6, pet.y - 19 + bob);
    ctx.moveTo(pet.x + 7, pet.y - 19 + bob); ctx.lineTo(pet.x + 12, pet.y - 28 + bob); ctx.lineTo(pet.x + 14, pet.y - 18 + bob);
    ctx.fill();
    // 目
    ctx.fillStyle = '#2d3a4b';
    ctx.beginPath(); ctx.arc(pet.x + 3, pet.y - 11 + bob, 1.8, 0, Math.PI * 2); ctx.arc(pet.x + 10, pet.y - 11 + bob, 1.8, 0, Math.PI * 2); ctx.fill();

    // 8. 蛍＆パーティクル
    for (const f of fireflies) {
      f.x = (f.x + f.vx * dt + 1) % 1;
      f.y = (f.y + f.vy * dt + 0.72) % 0.72;
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + f.phase));
      ctx.fillStyle = `rgba(255, 238, 165, ${a})`;
      ctx.beginPath(); ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0) { sparkles.splice(i, 1); continue; }
      ctx.fillStyle = s.color;
      ctx.globalAlpha = s.life / 0.7;
      ctx.beginPath(); ctx.arc(s.x, s.y, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  // --- UI Render ---
  const updateHeader = () => {
    document.getElementById('dayVal').textContent = state.day;
    document.getElementById('goldVal').textContent = state.gold;
    document.getElementById('dewVal').textContent = state.dew;
    document.getElementById('weatherIcon').textContent = ['🌙', '🌆', '🌤️'][state.timeMode];
  };

  const renderGarden = () => {
    drawerTitle.textContent = '温室のプランター';
    drawerSub.textContent = '種を選んで空き鉢をタップ / 光ったら収穫';
    const seeds = PLANTS.map(p => `
      <button class="chip-btn ${state.selectedSeed === p.id ? 'active' : ''}" data-seed="${p.id}">
        ${p.ico} ${p.name} (${p.cost}G)
      </button>
    `).join('');
    const plots = state.plots.map((pl, idx) => {
      if (!pl.plantId) {
        return `<div class="plot-card" data-plot="${idx}">
          <div class="plot-emoji">🪴</div>
          <div class="plot-name">空き鉢</div>
          <div class="plot-meta">タップで植える</div>
        </div>`;
      }
      const plant = PLANTS.find(x => x.id === pl.plantId);
      const pct = Math.min(100, Math.round((pl.progress / plant.grow) * 100));
      return `<div class="plot-card ${pl.ready ? 'ready' : ''}" data-plot="${idx}">
        <div class="plot-emoji">${plant.ico}</div>
        <div class="plot-name">${plant.name}</div>
        <div class="plot-meta">${pl.ready ? '✨ 収穫する！' : `${pct}% (💧で加速)`}</div>
      </div>`;
    }).join('');
    drawerBody.innerHTML = `<div class="seed-row">${seeds}</div><div class="plot-grid">${plots}</div>`;

    drawerBody.querySelectorAll('[data-seed]').forEach(b => b.addEventListener('click', () => {
      state.selectedSeed = b.dataset.seed;
      renderDrawer();
    }));
    drawerBody.querySelectorAll('[data-plot]').forEach(card => card.addEventListener('click', () => {
      const idx = Number(card.dataset.plot);
      const pl = state.plots[idx];
      if (!pl.plantId) {
        const plant = PLANTS.find(x => x.id === state.selectedSeed);
        if (state.gold < plant.cost) return showToast('ゴールドが足りません');
        state.gold -= plant.cost;
        pl.plantId = plant.id; pl.progress = 0; pl.ready = false;
        tone(440, 0.08);
        showToast(`${plant.name}を植えました`);
      } else if (pl.ready) {
        const plant = PLANTS.find(x => x.id === pl.plantId);
        state.inv[plant.id] = (state.inv[plant.id] || 0) + 1;
        state.gold += Math.round(plant.sell * 0.4); // 収穫ボーナス
        state.dex[plant.id] = true;
        pl.plantId = null; pl.progress = 0; pl.ready = false;
        tone(784, 0.16);
        showToast(`${plant.ico} ${plant.name}を収穫！図鑑に登録`);
      } else if (state.dew >= 2) {
        const plant = PLANTS.find(x => x.id === pl.plantId);
        state.dew -= 2;
        pl.progress = Math.min(plant.grow, pl.progress + 7);
        if (pl.progress >= plant.grow) pl.ready = true;
        tone(587, 0.1);
        showToast('星露をあげて成長を早めました！');
      } else {
        showToast('星露が不足中（猫をなでると増えます）');
      }
      save(); updateHeader(); renderDrawer();
    }));
  };

  const renderFish = () => {
    drawerTitle.textContent = '星屑釣り';
    drawerSub.textContent = '緑のゾーンで「引き上げる」をタップ！';
    drawerBody.innerHTML = `
      <div class="fish-box">
        <div style="font-size:13px;font-weight:700;">水面のきらめきに合わせよう</div>
        <div class="fish-meter">
          <div class="fish-zone" style="left:${fishGame.zoneStart * 100}%;width:${fishGame.zoneWidth * 100}%"></div>
          <div id="fishCursor" class="fish-cursor" style="left:${fishGame.pos * 100}%"></div>
        </div>
        <button id="fishBtn" class="action-btn gold" style="width:100%;padding:12px;">
          ${fishGame.active ? '引き上げる！' : '釣りをはじめる'}
        </button>
      </div>
    `;
    document.getElementById('fishBtn').addEventListener('click', () => {
      if (!fishGame.active) {
        fishGame.active = true;
        fishGame.zoneStart = 0.2 + Math.random() * 0.5;
        renderFish();
      } else {
        fishGame.active = false;
        const ok = fishGame.pos >= fishGame.zoneStart && fishGame.pos <= fishGame.zoneStart + fishGame.zoneWidth;
        if (ok) {
          const r = Math.random();
          const fish = r < 0.18 ? FISHES[3] : (r < 0.55 ? FISHES[1 + Math.floor(Math.random() * 2)] : FISHES[0]);
          state.gold += fish.sell;
          state.dew += 3;
          state.dex[fish.id] = true;
          state.inv[fish.id] = (state.inv[fish.id] || 0) + 1;
          tone(880, 0.2);
          showToast(`✨ ${fish.ico} ${fish.name} を釣り上げた！(+${fish.sell}G / +💧3)`);
        } else {
          tone(220, 0.14, 'triangle');
          showToast('おしい！逃げられてしまった…');
        }
        save(); updateHeader(); renderFish();
      }
    });
  };

  const renderAlchemy = () => {
    drawerTitle.textContent = '星夜の調合';
    drawerSub.textContent = '素材を組み合わせて高値で売却';
    drawerBody.innerHTML = RECIPES.map(r => {
      const needText = Object.entries(r.need).map(([k, v]) => {
        const obj = [...PLANTS, ...FISHES].find(x => x.id === k);
        return `${obj.ico}${obj.name}×${v}(${state.inv[k] || 0})`;
      }).join(' ');
      const can = Object.entries(r.need).every(([k, v]) => (state.inv[k] || 0) >= v);
      return `<div class="list-card">
        <div>
          <h4>${r.ico} ${r.name}</h4>
          <p>${needText}<br>${r.desc}</p>
        </div>
        <button class="action-btn gold" data-rec="${r.id}" ${can ? '' : 'disabled'}>調合<br>+${r.sell}G</button>
      </div>`;
    }).join('');
    drawerBody.querySelectorAll('[data-rec]').forEach(b => b.addEventListener('click', () => {
      const r = RECIPES.find(x => x.id === b.dataset.rec);
      Object.entries(r.need).forEach(([k, v]) => state.inv[k] -= v);
      state.gold += r.sell;
      state.dex[r.id] = true;
      tone(740, 0.22);
      showToast(`${r.ico} ${r.name} を調合して納品！ +${r.sell}G`);
      save(); updateHeader(); renderAlchemy();
    }));
  };

  const renderDecor = () => {
    drawerTitle.textContent = '温室の模様替え';
    drawerSub.textContent = '飾りを増やすと画面が華やかに変化';
    drawerBody.innerHTML = DECORS.map(d => {
      const owned = state.decors.includes(d.id);
      return `<div class="list-card">
        <div>
          <h4>${d.ico} ${d.name}</h4>
          <p>${d.desc}</p>
        </div>
        <button class="action-btn ${owned ? '' : 'gold'}" data-dec="${d.id}" ${owned || state.gold < d.cost ? 'disabled' : ''}>
          ${owned ? '設置済み' : `${d.cost}G`}
        </button>
      </div>`;
    }).join('');
    drawerBody.querySelectorAll('[data-dec]').forEach(b => b.addEventListener('click', () => {
      const d = DECORS.find(x => x.id === b.dataset.dec);
      if (state.gold < d.cost) return;
      state.gold -= d.cost;
      state.decors.push(d.id);
      tone(660, 0.2);
      showToast(`${d.ico} ${d.name} を温室に設置しました！`);
      save(); updateHeader(); renderDecor();
    }));
  };

  const renderDex = () => {
    const all = [...PLANTS, ...FISHES, ...RECIPES];
    const found = all.filter(x => state.dex[x.id]).length;
    drawerTitle.textContent = `収集図鑑 (${found} / ${all.length})`;
    drawerSub.textContent = '植物・魚・調合品をコンプリートしよう';
    drawerBody.innerHTML = `<div class="dex-grid">${all.map(x => {
      const ok = !!state.dex[x.id];
      return `<div class="dex-item ${ok ? '' : 'locked'}">
        <span class="ico">${ok ? x.ico : '❔'}</span>
        <div class="${x.rarity ? 'rarity-' + x.rarity : ''}">${ok ? x.name : '未発見'}</div>
      </div>`;
    }).join('')}</div>`;
  };

  const renderDrawer = () => {
    if (state.tab === 'garden') renderGarden();
    else if (state.tab === 'fish') renderFish();
    else if (state.tab === 'alchemy') renderAlchemy();
    else if (state.tab === 'decor') renderDecor();
    else renderDex();
  };

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b === btn));
      tone(494, 0.05, 'sine', 0.03);
      renderDrawer();
    });
  });

  document.getElementById('timeBtn').addEventListener('click', () => {
    state.timeMode = (state.timeMode + 1) % 3;
    updateHeader();
    save();
  });

  document.getElementById('muteBtn').addEventListener('click', (e) => {
    muted = !muted;
    e.currentTarget.textContent = muted ? '🔇' : '🔊';
  });

  // Main Loop
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastEl.classList.add('hidden');
    }

    // 植物の自動成長
    let changed = false;
    state.plots.forEach(p => {
      if (p.plantId && !p.ready) {
        const plant = PLANTS.find(x => x.id === p.plantId);
        p.progress += dt;
        if (p.progress >= plant.grow) {
          p.progress = plant.grow;
          p.ready = true;
          changed = true;
        }
      }
    });
    if (changed && state.tab === 'garden') renderGarden();

    // 釣りカーソル
    if (fishGame.active) {
      fishGame.pos += fishGame.dir * fishGame.speed * dt;
      if (fishGame.pos >= 1) { fishGame.pos = 1; fishGame.dir = -1; }
      if (fishGame.pos <= 0) { fishGame.pos = 0; fishGame.dir = 1; }
      const c = document.getElementById('fishCursor');
      if (c) c.style.left = `${fishGame.pos * 100}%`;
    }

    drawScene(now / 1000, dt);
    requestAnimationFrame(loop);
  };

  updateHeader();
  renderDrawer();
  requestAnimationFrame(loop);
})();
