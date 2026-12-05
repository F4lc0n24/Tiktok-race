'use strict';
/* Client d'affichage : dessine le circuit (caméra fixe, vue de dessus) et
 * l'interface 1080x1920. Toute la logique reste côté serveur. */

const socket = io();
const $ = sel => document.querySelector(sel);

/* ---------------- mise à l'échelle du stage 1080x1920 ---------------- */
function fitStage() {
  const s = Math.min(window.innerWidth / 1080, window.innerHeight / 1920);
  $('#stage').style.transform = `scale(${s})`;
}
window.addEventListener('resize', fitStage);
fitStage();

/* ---------------- état local ---------------- */
const S = {
  config: null, race: null, raceMeta: null, pause: null,
  tick: null, boards: null, queue: [],
  skins: {}, giftCategories: { self: [], enemy: [], environment: [] },
  giftCatOrder: ['self', 'enemy', 'environment'], giftCatIndex: 0, giftCatAt: 0,
  bannerOrder: ['taps', 'go'], bannerIndex: 0, bannerAt: 0,
  question: null, surprise: null,
  fx: [], hazards: [], itemPulse: []
};

const SKINS = {
  1: { body: '#e53935', accent: '#ffb300', name: 'Flamme' },
  2: { body: '#1e88e5', accent: '#b3e5fc', name: 'Océan' },
  3: { body: '#43a047', accent: '#dcedc8', name: 'Forêt' },
  4: { body: '#fdd835', accent: '#212121', name: 'Foudre' },
  5: { body: '#8e24aa', accent: '#ffd1ff', name: 'Aurore' },
  6: { body: '#00bcd4', accent: '#ffffff', name: 'Prisme' },
  7: { body: '#212121', accent: '#ffd700', name: 'Légende' }
};

const THEMES = {
  desert:        { bg: '#e8c37a', bg2: '#d9a952', road: '#8d7449', border: '#fff', deco: 'cactus', decoColor: '#4e7a3a', label: 'Désert' },
  jungle:        { bg: '#1e4d2b', bg2: '#163a20', road: '#6b5b3e', border: '#d7e8c0', deco: 'tree', decoColor: '#0f2c17', label: 'Jungle' },
  jungle_storm:  { bg: '#173322', bg2: '#0e2418', road: '#5c503a', border: '#9fb8a0', deco: 'tree', decoColor: '#0a1c10', label: 'Jungle' },
  snow:          { bg: '#dbe9f5', bg2: '#bcd4e8', road: '#9fb3c4', border: '#5a7d99', deco: 'snowtree', decoColor: '#2f5d4f', label: 'Neige' },
  ice:           { bg: '#cfe8f7', bg2: '#a8cfee', road: '#7fa8c9', border: '#ffffff', deco: 'ice', decoColor: '#7fd4f0', label: 'Glace' },
  city:          { bg: '#3a3f52', bg2: '#2c3142', road: '#555b70', border: '#f2d049', deco: 'building', decoColor: '#1d2233', label: 'Ville' },
  volcano:       { bg: '#3a1f1f', bg2: '#2a1414', road: '#6e4438', border: '#ff7043', deco: 'rock', decoColor: '#1a0d0d', label: 'Volcan' }
};

/* ---------------- socket ---------------- */
socket.on('init', (snap) => {
  S.config = snap.config;
  S.skins = {};
  snap.config.skins.forEach(s => S.skins[s.id] = s);
  buildGiftLists();
  S.giftCatAt = Date.now();
  if (snap.race) applyRace(snap.race);
  if (snap.raceMeta) S.raceMeta = snap.raceMeta;
  if (snap.pause) showPause(snap.pause);
  if (snap.boards) renderBoards(snap.boards);
  if (snap.tick) S.tick = snap.tick;
  updateBannerMessages();
});

socket.on('config', (cfgPatch) => { if (S.config) Object.assign(S.config, cfgPatch); buildGiftLists(); updateBannerMessages(); });

socket.on('race', (r) => applyRace(r));
socket.on('raceMeta', (m) => { S.raceMeta = m; });
socket.on('tick', (t) => { S.tick = t; S.hazards = t.hazards || S.hazards; });
socket.on('pause', (p) => showPause(p));
socket.on('boards', (b) => renderBoards(b));
socket.on('queueUpdate', (q) => { S.queue = q; renderQueue(); });
socket.on('question', (q) => { S.question = { ...q, receivedAt: Date.now() }; $('#questionBanner').classList.remove('hidden'); $('#questionText').textContent = q.text; Voice.say(1, 'question:' + q.id, 'Nouvelle question ! ' + q.text); });
socket.on('questionResult', (r) => { addToast(`✔ ${r.winner} — bonne réponse ! ${r.reward}`); S.question.winner = r.winner; });
socket.on('questionClosed', () => { S.question = null; $('#questionBanner').classList.add('hidden'); });
socket.on('surprise', (s) => { S.surprise = s; addToast('✨ ' + s.label); });
socket.on('giftBanner', (g) => { addToast(`🎁 ${g.nickname} offre ${g.gift} (+${g.coins} pièces)`); });
socket.on('toast', (t) => addToast(t.text));
socket.on('lap', (l) => { S.fx.push({ type: 'lap', carId: l.carId, until: performance.now() + 1200 }); });
socket.on('fx', (f) => { S.fx.push({ ...f, until: performance.now() + (f.type === 'explosion' ? 900 : 700) }); });
socket.on('itemGet', (i) => { addToast(`${i.label} récupéré !`); S.fx.push({ type: 'item', carId: i.carId, until: performance.now() + 900 }); });
socket.on('podium', (p) => showPodium(p));
socket.on('commentary', (c) => Voice.say(c.priority, c.dedupeKey || c.key, c.text));
socket.on('tiktokStatus', (st) => { Voice.twitchConnected = st.connected; });

function applyRace(r) {
  S.race = r;
  S.raceMeta = S.raceMeta && S.raceMeta.trackId === r.trackId ? S.raceMeta : null;
  $('#hudTrack').textContent = r.trackName;
  $('#podiumOverlay').classList.add('hidden');
  if (r.phase === 'waiting') {
    // Personne n'a rejoint : on garde l'ecran de vote et on attend les pilotes
    $('#pauseOverlay').classList.remove('hidden');
    $('#pauseTitle').textContent = 'En attente de pilotes — \u00e9crivez "join" dans le chat !';
  } else {
    $('#pauseOverlay').classList.add('hidden');
  }
  if (r.path) S.currentPath = r.path;
}

/* ---------------- carrousel des cadeaux (5 s par catégorie) ---------------- */
function buildGiftLists() {
  if (!S.config || !S.config.gifts) return;
  for (const cat of S.giftCatOrder) {
    S.giftCategories[cat] = S.config.gifts[cat] || [];
  }
}

function updateGiftCarousel() {
  if (!S.config) return;
  const t = Date.now();
  if (t - S.giftCatAt >= 5000) {
    S.giftCatAt = t;
    S.giftCatIndex = (S.giftCatIndex + 1) % 3;
  }
  const cat = S.giftCatOrder[S.giftCatIndex];
  document.querySelectorAll('.gtab').forEach(el => el.classList.toggle('active', el.dataset.cat === cat));
  const list = $('#giftList');
  list.innerHTML = '';
  for (const g of S.giftCategories[cat]) {
    const chip = document.createElement('div');
    chip.className = 'gift-chip';
    chip.innerHTML = `${escapeHtml(g.label)}<b>${escapeHtml(g.gift)} · ${g.coins} 🪙</b>`;
    list.appendChild(chip);
  }
}

/* ---------------- bandeau bas (taps / GO, question prioritaire) ---------------- */
function updateBannerMessages() {
  if (S.config && S.config.banner) {
    S.bannerOrder = S.config.banner.bottomRotation || ['taps', 'go'];
    S.bannerMessages = S.config.banner.messages;
  }
}

function updateBottomBanner() {
  const qb = $('#questionBanner');
  if (S.question && !S.question.winner) {
    $('#bottomBanner').style.opacity = '0.35';
    const remain = Math.max(0, S.question.endsAt - Date.now());
    $('#questionTimerBar').style.width = (100 * remain / 10000) + '%';
    return;
  }
  $('#bottomBanner').style.opacity = '1';
  if (Date.now() - S.bannerAt >= 5000) { S.bannerAt = Date.now(); S.bannerIndex = (S.bannerIndex + 1) % S.bannerOrder.length; }
  const key = S.bannerOrder[S.bannerIndex];
  $('#bottomBanner').textContent = (S.bannerMessages && S.bannerMessages[key]) || key.toUpperCase();
}

/* ---------------- pause : skins puis vote ---------------- */
let pauseData = null;
function showPause(p) {
  if (!p || !p.tracks) return;
  pauseData = p;
  S.race = null;
  $('#podiumOverlay').classList.add('hidden');
  $('#pauseOverlay').classList.remove('hidden');
  const skinPhase = Date.now() < p.skinEndsAt;
  $('#skinPhase').classList.toggle('hidden', !skinPhase);
  $('#votePhase').classList.toggle('hidden', skinPhase);
  if (!p._skinDrawn) {
    p._skinDrawn = true;
    const grid = $('#skinGrid');
    grid.innerHTML = '';
    for (let i = 1; i <= 7; i++) {
      const unlocked = !S.config || !S.config.skins || (S.skins[i] && 1);
      const def = S.skins[i] || { unlockLevel: 1 };
      const card = document.createElement('div');
      card.className = 'skin-card';
      card.innerHTML = `<canvas width="60" height="44"></canvas><div>${i}. ${SKINS[i] ? SKINS[i].name : ''}</div><small>Niv. ${def.unlockLevel}</small>`;
      grid.appendChild(card);
      drawCarIcon(card.querySelector('canvas'), i);
    }
  }
  renderVotes();
}

function renderVotes() {
  if (!pauseData) return;
  const grid = $('#voteGrid');
  grid.innerHTML = '';
  for (const letter of ['A', 'B', 'C', 'D', 'E']) {
    const t = pauseData.tracks[letter];
    if (!t) continue;
    const card = document.createElement('div');
    card.className = 'vote-card';
    card.innerHTML = `<b>${letter}</b> — ${escapeHtml(t.name)}${t.label ? ` <small>${escapeHtml(t.label)}</small>` : ''} <small>${(pauseData.votes[letter] || 0)} vote(s)</small>`;
    grid.appendChild(card);
  }
}

/* ---------------- podium ---------------- */
function showPodium(p) {
  const ov = $('#podiumOverlay');
  ov.classList.remove('hidden');
  const steps = ov.querySelectorAll('.pstep');
  steps.forEach(st => {
    const pos = st.classList.contains('p1') ? 1 : st.classList.contains('p2') ? 2 : 3;
    const entry = p.podium.find(x => x.pos === pos);
    st.querySelector('.pname').textContent = entry ? entry.nickname : '—';
    st.querySelector('.preward').textContent = entry ? `+${entry.xp} XP` : '';
    st.querySelector('.pcar').innerHTML = entry ? `<canvas width="70" height="46" data-skin="${entry.skin}"></canvas>` : '';
    const cv = st.querySelector('canvas');
    if (cv) drawCarIcon(cv, entry.skin);
  });
  setTimeout(() => ov.classList.add('hidden'), 11000);
}

/* ---------------- classements ---------------- */
function titleHtml(t) {
  if (!t) return '';
  const prefix = (t.prefix || '').replace(/</g, '');
  return `<span style="color:${t.color || '#fff'}">${escapeHtml(prefix)}</span>`;
}

function renderBoards(b) {
  S.boards = b;
  $('#cycleProgress').textContent = `course ${b.cycleRaceIndex + 1}/${b.cycleRaces}`;
  fillTable('#boardCycle tbody', b.cycle, r =>
    `<td class="pos">${r.pos}</td><td>${titleHtml(r.title)}${escapeHtml(r.nickname)}</td><td class="lvl">N${r.level}</td><td class="lvl">${r.score}</td>`);
  fillTable('#boardCurrent tbody', b.current, r =>
    `<td class="pos">${r.pos}</td><td>${titleHtml(r.title)}${escapeHtml(r.nickname)}${r.eliminated ? ' ⛔' : ''}</td><td class="lvl">N${r.level}</td><td class="lvl">T${r.lap}</td>`);
  if (!b.current.length) $('#boardCurrent tbody').innerHTML = '<tr><td colspan="4" style="opacity:.5">En attente…</td></tr>';
  fillTable('#boardDaily tbody', b.daily, r =>
    `<td class="pos">${r.pos}</td><td>${titleHtml(r.title)}${escapeHtml(r.nickname)}</td><td class="lvl">N${r.level}</td><td class="lvl">${r.score}</td>`);
  const tb = $('#teamBox');
  if (b.teams && b.teams.length) {
    tb.classList.remove('hidden');
    $('#teamList').innerHTML = b.teams.map(t =>
      `<div><span style="color:${t.color}">■</span> ${escapeHtml(t.name)} — ${t.score} pts <small>(${t.members})</small></div>`).join('');
  }
}

function fillTable(sel, rows, fn) {
  $(sel).innerHTML = (rows || []).map(fn).join('') || '<tr><td colspan="4" style="opacity:.5">—</td></tr>';
}

function renderQueue() {
  const box = $('#queueBox');
  if (!S.queue.length) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  $('#queueList').innerHTML = S.queue.map((q, i) => `${i + 1}. ${escapeHtml(q.nickname)} <small>(${q.likes} ❤)</small>`).join('<br>');
}

/* ---------------- toasts ---------------- */
function addToast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('#toasts').appendChild(el);
  while ($('#toasts').children.length > 5) $('#toasts').firstChild.remove();
  setTimeout(() => el.remove(), 4500);
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ============================ RENDU CANVAS ============================ */
const cv = $('#track');
const ctx = cv.getContext('2d');
const carPos = {};   // uid -> {x,y,h} interpolé

function drawCarIcon(canvas, skin) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  const sk = SKINS[skin] || SKINS[1];
  c.save(); c.translate(canvas.width / 2, canvas.height / 2);
  drawCarBody(c, sk, 1);
  c.restore();
}

function drawCarBody(c, sk, scale) {
  c.scale(scale, scale);
  c.fillStyle = '#111'; roundRect(c, -13, -8, 26, 16, 4); c.fill();      // pneus
  c.fillStyle = sk.body; roundRect(c, -11, -7, 22, 14, 5); c.fill();     // carrosserie
  c.fillStyle = sk.accent; roundRect(c, -4, -5, 9, 10, 2); c.fill();     // cockpit
  c.fillStyle = 'rgba(255,255,255,.25)'; roundRect(c, -9, -6, 5, 12, 2); c.fill();
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/* décor procédural, déterministe (seed par thème) */
let decoCache = null;
function buildDecor(theme) {
  if (decoCache && decoCache.theme === theme) return decoCache.items;
  const rng = mulberry(theme.split('').reduce((a, ch) => a + ch.charCodeAt(0), 7));
  const items = [];
  for (let i = 0; i < 46; i++) {
    items.push({ x: rng() * 1080, y: 40 + rng() * 960, s: 0.7 + rng() * 0.9 });
  }
  decoCache = { theme, items };
  return items;
}

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function drawTrack() {
  const path = S.currentPath;
  const themeId = (S.race && S.race.trackId) || (S.raceMeta && S.raceMeta.trackId) || 'desert';
  const th = THEMES[themeId] || THEMES.desert;
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, 1080, 1000);
  ctx.fillStyle = th.bg2;
  for (let i = 0; i < 8; i++) ctx.fillRect(0, i * 130 + 60, 1080, 8);

  if (!path || !path.xs.length) {
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.font = 'bold 30px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Chargement du circuit…', 540, 500);
  }
  if (path && path.xs.length) {
    // bordure
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = th.border; ctx.lineWidth = 78;
    ctx.beginPath();
    path.xs.forEach((x, i) => i ? ctx.lineTo(x, path.ys[i]) : ctx.moveTo(x, path.ys[i]));
    ctx.closePath(); ctx.stroke();
    // route
    ctx.strokeStyle = th.road; ctx.lineWidth = 68;
    ctx.stroke();
    // ligne médiane
    ctx.setLineDash([16, 22]);
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    // ligne de départ
    const x0 = path.xs[0], y0 = path.ys[0];
    ctx.save();
    ctx.translate(x0, y0);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff' : '#222';
      ctx.fillRect(-34 + i * 8.5, -8, 8.5, 16);
    }
    ctx.restore();
    // compteur de tours sur la ligne d'arrivée (+1 à chaque passage d'une voiture)
    drawLapBoard(x0, y0);
  }

  // décors
  for (const d of buildDecor(themeId)) {
    ctx.fillStyle = th.decoColor;
    if (th.deco === 'cactus') { ctx.fillRect(d.x, d.y, 8 * d.s, 22 * d.s); ctx.fillRect(d.x - 6 * d.s, d.y + 6 * d.s, 6 * d.s, 4 * d.s); }
    else if (th.deco === 'tree' || th.deco === 'snowtree') { ctx.beginPath(); ctx.arc(d.x, d.y, 12 * d.s, 0, 7); ctx.fill(); }
    else if (th.deco === 'building') { ctx.fillRect(d.x, d.y, 26 * d.s, 26 * d.s); ctx.fillStyle = '#f2d049'; ctx.fillRect(d.x + 4, d.y + 4, 6 * d.s, 6 * d.s); }
    else { ctx.beginPath(); ctx.arc(d.x, d.y, 9 * d.s, 0, 7); ctx.fill(); }
  }

  // blocs mystère
  if (path && path.items) {
    const t = performance.now() / 300;
    for (const it of path.items) {
      const s = 1 + 0.08 * Math.sin(t + it.x);
      ctx.fillStyle = '#ffd54f';
      roundRect(ctx, it.x - 12 * s, it.y - 12 * s, 24 * s, 24 * s, 4); ctx.fill();
      ctx.fillStyle = '#6d4c00'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', it.x, it.y + 1);
    }
  }

  // météo
  const env = (S.tick && S.tick.env) || {};
  if (env.weather === 'rain') drawRain(0.35);
  if (env.weather === 'storm') { drawRain(0.8); if (Math.random() < 0.03) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, 0, 1080, 1000); } }
}

// Panneau "Tour X/N" posé sur la ligne d'arrivée : s'incrémente quand la voiture
// de tête franchit la ligne (lap +1 côté serveur = distance réelle parcourue).
function drawLapBoard(x, y) {
  const laps = (S.raceMeta && S.raceMeta.laps) || (S.tick && S.tick.laps) || 5;
  let lead = 0;
  if (S.tick && S.tick.cars && S.tick.cars.length) lead = Math.max(...S.tick.cars.map(c => c.lap || 0));
  const shown = Math.min(lead + 1, laps);
  const txt = '🏁 Tour ' + shown + '/' + laps;
  ctx.font = 'bold 26px Arial';
  ctx.textAlign = 'center';
  const w = ctx.measureText(txt).width + 26;
  const by = Math.max(34, y - 46);
  ctx.fillStyle = 'rgba(8,10,26,.85)';
  roundRect(ctx, x - w / 2, by - 24, w, 34, 8); ctx.fill();
  ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; roundRect(ctx, x - w / 2, by - 24, w, 34, 8); ctx.stroke();
  ctx.fillStyle = '#ffd54f';
  ctx.fillText(txt, x, by);
  ctx.textAlign = 'left';
}

function drawRain(alpha) {
  ctx.strokeStyle = `rgba(150,190,255,${alpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const t = performance.now() / 3;
  for (let i = 0; i < 60; i++) {
    const x = (i * 173 + t) % 1080, y = (i * 97 + t * 1.7) % 1000;
    ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 18);
  }
  ctx.stroke();
}

function carLabel(car, info) {
  const title = car.title || {};
  const prefix = title.prefix || '';
  const name = (car.isSecond ? car.nickname + ' •2' : car.nickname) + ' N' + car.level;
  ctx.font = 'bold 17px Arial';
  ctx.textAlign = 'center';
  const w = ctx.measureText(prefix + name).width + 12;
  ctx.fillStyle = 'rgba(8,10,26,.72)';
  roundRect(ctx, info.x - w / 2, info.y - 44, w, 22, 6); ctx.fill();
  ctx.fillStyle = title.color || '#fff';
  ctx.fillText(prefix, info.x - w / 2 + 6, info.y - 28);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.fillText(name, info.x - w / 2 + 6 + ctx.measureText(prefix).width, info.y - 28);
  ctx.textAlign = 'center';
}

function drawCars() {
  if (!S.race || !S.tick) return;
  const now2 = performance.now();
  const byUid = {};
  for (const c of S.tick.cars) byUid[c.uid] = c;
  for (const car of S.race.cars) {
    const t = byUid[car.uid];
    if (!t) continue;
    const prev = carPos[car.uid] || t;
    carPos[car.uid] = { x: prev.x + (t.x - prev.x) * 0.55, y: prev.y + (t.y - prev.y) * 0.55, h: t.h };
    const p = carPos[car.uid];

    ctx.save();
    ctx.translate(p.x, p.y);
    if (t.eliminated) ctx.globalAlpha = 0.15;
    if (t.frozen) ctx.globalAlpha = 0.8;
    ctx.rotate(p.h);
    const sk = SKINS[car.skin] || SKINS[1];
    if (t.boost) { ctx.fillStyle = 'rgba(255,160,0,.8)'; ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-26 - Math.random() * 10, 0); ctx.lineTo(-14, 5); ctx.fill(); }
    drawCarBody(ctx, sk, 1.15);
    ctx.restore();

    if (t.shield) { ctx.strokeStyle = '#7de3f2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, 7); ctx.stroke(); }
    if (t.slow) { ctx.fillStyle = '#90caf9'; ctx.font = '16px Arial'; ctx.fillText('❄', p.x + 18, p.y - 14); }
    if (t.finished && !t.eliminated) { ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 18px Arial'; ctx.fillText('✔', p.x + 20, p.y - 10); }

    // effets ponctuels
    for (const fx of S.fx) {
      if (fx.carId !== car.uid || fx.until < now2) continue;
      if (fx.type === 'explosion') { ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.arc(p.x, p.y, 22 + Math.random() * 10, 0, 7); ctx.fill(); }
      if (fx.type === 'hit') { ctx.fillStyle = '#ef5350'; ctx.font = 'bold 22px Arial'; ctx.fillText('✸', p.x, p.y - 20); }
      if (fx.type === 'spin') { ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 18, 0, 4); ctx.stroke(); }
      if (fx.type === 'lap') { ctx.fillStyle = '#7de3f2'; ctx.font = 'bold 18px Arial'; ctx.fillText('TOUR !', p.x, p.y - 34); }
      if (fx.type === 'item') { ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 20px Arial'; ctx.fillText('★', p.x, p.y - 30); }
      if (fx.type === 'boost') { ctx.fillStyle = '#ffb300'; ctx.font = 'bold 18px Arial'; ctx.fillText('»', p.x - 28, p.y + 4); }
    }
    if (!t.eliminated) {
      carLabel(car, p);
      // badge du tour courant de la voiture
      const laps = (S.raceMeta && S.raceMeta.laps) || (S.tick && S.tick.laps) || 5;
      const shown = Math.min(t.lap + 1, laps);
      const txt = 'T' + shown + '/' + laps;
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      const bw = ctx.measureText(txt).width + 12;
      ctx.fillStyle = 'rgba(8,10,26,.72)';
      roundRect(ctx, p.x - bw / 2, p.y + 14, bw, 18, 5); ctx.fill();
      ctx.fillStyle = '#7de3f2';
      ctx.fillText(txt, p.x, p.y + 27);
      ctx.textAlign = 'left';
    }
  }
  S.fx = S.fx.filter(f => f.until >= now2);
}

function drawHud() {
  const m = S.raceMeta;
  if (!m) { $('#hudLaps').textContent = ''; $('#hudWeather').textContent = ''; return; }
  const leadLap = S.tick ? Math.max(...S.tick.cars.map(c => c.lap), -1) : 0;
  $('#hudLaps').textContent = `Tours : ${Math.max(0, Math.min(leadLap, m.laps))}/${m.laps}`;
  const w = m.env && m.env.weather;
  $('#hudWeather').textContent = w === 'rain' ? '🌧 Pluie' : w === 'storm' ? '⛈ Tempête' : w === 'gripmax' ? '⚡ Adhérence max' : '';
  $('#hudRaceCount').textContent = S.boards ? `Course #${S.boards.raceCounter + 1}` : '';
  if (S.surprise) $('#hudWeather').textContent += `  ✨ ${S.surprise.label}`;
}

function drawPauseTimer() {
  if (!pauseData) return;
  const remain = Math.max(0, pauseData.endsAt - Date.now());
  $('#pauseTimer').textContent = `Démarrage dans ${Math.ceil(remain / 1000)} s`;
  const skinPhase = Date.now() < pauseData.skinEndsAt;
  $('#skinPhase').classList.toggle('hidden', !skinPhase);
  $('#votePhase').classList.toggle('hidden', skinPhase);
  if (!skinPhase) renderVotes();
}

/* ---------------- boucle de rendu ---------------- */
function frame() {
  drawTrack();
  drawCars();
  drawHud();
  updateGiftCarousel();
  updateBottomBanner();
  if (pauseData && $('#pauseOverlay').classList.contains('hidden') === false) drawPauseTimer();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* Affichage des erreurs JS à l'écran (diagnostic en direct) */
window.addEventListener('error', (e) => {
  let b = document.getElementById('errBanner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'errBanner';
    b.style.cssText = 'position:fixed;bottom:6px;left:6px;right:6px;background:#7f1d1d;color:#fff;font:14px monospace;padding:6px;border-radius:6px;z-index:999;max-height:80px;overflow:hidden';
    document.body.appendChild(b);
  }
  b.textContent = 'Erreur: ' + e.message;
});
