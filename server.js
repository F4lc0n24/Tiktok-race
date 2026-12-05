'use strict';
// Point d'entrée : serveur HTTP + WebSocket + boucle de jeu.
//   - Vue jeu (OBS, 1080x1920) : http://localhost:3000/
//   - Panneau administrateur    : http://localhost:3000/admin
//   - Simulateur de test inclus dans /admin (mode sans TikTok).

const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const { buildConfig } = require('./src/config');
const { loadConfig, saveConfig } = require('./src/store');
const { Game } = require('./src/game');
const { TikTokSource } = require('./src/tiktok');
const { QUESTIONS } = require('./src/questions');
const { validateGeometry } = require('./src/tracks');

const cfg = buildConfig(loadConfig());
const PORT = process.env.PORT || cfg.serverPort || 3000;

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });

const game = new Game(io, cfg);
const tiktok = new TikTokSource(game);

// ---------------------------------------------------------------- boucle de jeu
let lastTick = Date.now();
const TICK_MS = 50; // 20 ticks/s, cadence fixe côté serveur
setInterval(() => {
  const t = Date.now();
  const dt = Math.min(250, t - lastTick);
  lastTick = t;
  try { game.tick(dt); } catch (e) { console.error('[game] tick error', e); }
}, TICK_MS);

io.on('connection', (socket) => {
  socket.emit('init', game.initSnapshot());
  socket.emit('tiktokStatus', { connected: tiktok.connected, username: tiktok.username });

  let isAdmin = false;
  const adminOk = () => !cfg.adminPassword || isAdmin;

  socket.on('admin:login', ({ password }, ack) => {
    isAdmin = !cfg.adminPassword || password === cfg.adminPassword;
    if (typeof ack === 'function') ack({ ok: isAdmin });
  });

  socket.on('admin:getState', (_, ack) => {
    if (!adminOk()) return ack && ack({ ok: false, error: 'non autorisé' });
    const players = [...game.players.values()].map(p => ({
      id: p.id, nickname: p.nickname, level: p.level, xp: p.xp, skin: p.skin,
      unlockedSkins: p.unlockedSkins, giftsCoins: p.giftsCoins, protection: p.protection,
      races: p.races, wins: p.wins, cycleScore: p.cycleScore, dailyScore: p.dailyScore,
      teamId: p.teamId, lastSeen: p.lastSeen
    }));
    ack && ack({
      ok: true,
      config: cfg,
      questions: game.adminQuestions || QUESTIONS,
      customQuestions: !!game.adminQuestions,
      players,
      diagnostics: {
        ...game.diagnostics,
        followPolicy: cfg.tiktok.unverifiedFollowPolicy,
        certifiedFollowers: [...game.followers],
        manualFollowers: cfg.tiktok.manualFollowers,
        unverifiedInteractions: game.unverifiedInteractions,
        geometry: validateGeometry()
      },
      queue: game.queueView(),
      raceCounter: game.raceCounter,
      cycleRaceIndex: game.cycleRaceIndex
    });
  });

  socket.on('admin:setConfig', (newCfg, ack) => {
    if (!adminOk()) return ack && ack({ ok: false, error: 'non autorisé' });
    try {
      const merged = buildConfig(newCfg);
      Object.assign(cfg, merged);
      saveConfig(cfg);
      game.startQuestionLoop();
      ack && ack({ ok: true });
      io.emit('config', { race: cfg.race, skins: cfg.progression.skins, banner: cfg.banner, gifts: cfg.gifts, teams: cfg.teams, commentary: { enabled: cfg.commentary.enabled, muted: cfg.commentary.muted, volume: cfg.commentary.volume } });
    } catch (e) { ack && ack({ ok: false, error: e.message }); }
  });

  socket.on('admin:setUsername', ({ username }, ack) => {
    if (!adminOk()) return ack && ack({ ok: false, error: 'non autorisé' });
    cfg.tiktok.username = (username || '').replace(/^@/, '').trim();
    saveConfig(cfg);
    if (cfg.tiktok.username) tiktok.connect(cfg.tiktok.username);
    else tiktok.disconnect();
    ack && ack({ ok: true });
  });

  socket.on('admin:questions', ({ action, question, list }, ack) => {
    if (!adminOk()) return ack && ack({ ok: false, error: 'non autorisé' });
    if (!game.adminQuestions) game.adminQuestions = QUESTIONS.map(q => ({ ...q }));
    if (action === 'add') {
      const id = Math.max(0, ...game.adminQuestions.map(q => q.id)) + 1;
      game.adminQuestions.push({ id, reward: { type: 'boost' }, alt: [], diff: 'facile', ...question });
    } else if (action === 'update') {
      const i = game.adminQuestions.findIndex(q => q.id === question.id);
      if (i >= 0) game.adminQuestions[i] = { ...game.adminQuestions[i], ...question };
    } else if (action === 'delete') {
      game.adminQuestions = game.adminQuestions.filter(q => q.id !== question.id);
    } else if (action === 'import') {
      // Import d'une liste : [{q,a,alt,diff,reward}] — les doublons d'énoncé sont ignorés
      const existing = new Set(game.adminQuestions.map(q => q.q.trim().toLowerCase()));
      let added = 0;
      for (const item of (list || [])) {
        if (!item || !item.q || !item.a) continue;
        if (existing.has(String(item.q).trim().toLowerCase())) continue;
        existing.add(String(item.q).trim().toLowerCase());
        const id = Math.max(0, ...game.adminQuestions.map(q => q.id)) + 1;
        game.adminQuestions.push({
          id, q: item.q, a: item.a, alt: item.alt || [], diff: item.diff || 'facile',
          reward: item.reward || { type: 'boost' }, speech: item.speech || item.q
        });
        added++;
      }
      ack && ack({ ok: true, added });
      return;
    }
    game.saveNow(); // les questions éditées survivent au redémarrage
    ack && ack({ ok: true, count: game.adminQuestions.length });
  });

  socket.on('admin:resetCycle', (_, ack) => {
    if (!adminOk()) return ack && ack({ ok: false });
    game.cycleRaceIndex = game.cfg.progression.cycleRaces; // force le reset au prochain terme
    game.resetCycle();
    game.cycleRaceIndex = 0;
    ack && ack({ ok: true });
  });

  socket.on('admin:nextRace', (_, ack) => {
    if (!adminOk()) return ack && ack({ ok: false });
    if (game.race) game.finishRace();
    else game.startPause();
    ack && ack({ ok: true });
  });

  // --- Simulateur : injection d'événements de test locaux, clairement séparés
  // des événements TikTok réels (jamais mélangés dans les diagnostics).
  socket.on('sim:chat', ({ user, message }) => {
    game.onChat({ userId: 'sim_' + user, uniqueId: user, nickname: user }, message);
  });
  socket.on('sim:like', ({ user, count }) => {
    game.onLike({ userId: 'sim_' + user, uniqueId: user, nickname: user }, count || 1);
  });
  socket.on('sim:gift', ({ user, gift }) => {
    const g = game.findGift(gift);
    game.onGift({ userId: 'sim_' + user, uniqueId: user, nickname: user }, gift, 1, g ? g.coins : 1, g ? g.coins : 1);
  });
  socket.on('sim:follow', ({ user }) => {
    game.onFollow({ userId: 'sim_' + user, uniqueId: user, nickname: user });
  });
});

app.get('/health', (req, res) => {
  res.json({ ok: true, tiktok: { connected: tiktok.connected, username: tiktok.username }, raceCounter: game.raceCounter });
});

server.listen(PORT, () => {
  console.log('----------------------------------------------------------');
  console.log('  TikTok Race Live — moteur de course 2D pour TikTok LIVE');
  console.log(`  Vue jeu (OBS)  : http://localhost:${PORT}/`);
  console.log(`  Administration : http://localhost:${PORT}/admin`);
  console.log('----------------------------------------------------------');
  if (cfg.tiktok.username) tiktok.connect(cfg.tiktok.username);
  else console.log('[tiktok] aucun compte configuré — définissez-le dans /admin (onglet Connexion).');
});

function shutdown() {
  console.log('\n[server] arrêt, sauvegarde…');
  game.stop();
  tiktok.disconnect();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
