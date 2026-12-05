'use strict';
// Moteur de jeu autoritaire (côté serveur). Le client ne fait que dessiner.
// Toutes les positions, tours, vitesses et classements sont calculés ici à
// partir de la distance réelle parcourue sur le tracé.

const { classicTracks, eventTracks, getTrack } = require('./tracks');
const { QUESTIONS, isCorrect } = require('./questions');
const { scheduleSave, flushSave, loadState } = require('./store');

const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const SKIN_IDS = [1, 2, 3, 4, 5, 6, 7];

const now = () => Date.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = arr => arr[Math.floor(Math.random() * arr.length)];

class Game {
  constructor(io, cfg) {
    this.io = io;
    this.cfg = cfg;
    this.players = new Map();          // id -> joueur persistant
    this.participants = new Set();     // ids inscrits pour la course courante
    this.queue = [];                   // file d'attente {id, likes, since}
    this.followers = new Set();        // abonnés certifiés (événement follow / liste admin)
    this.certifiedSource = new Map();  // username -> 'event' | 'admin'
    this.unverifiedInteractions = 0;
    this.raceCounter = 0;
    this.cycleRaceIndex = 0;
    this.lastEventTrackId = null;
    this.currentEventTrackId = null;
    this.votes = {};
    this.skinVotes = {};
    this.race = null;
    this.pause = null;
    this.podiumUntil = 0;
    this.env = { weather: 'clear', grip: 1, weatherUntil: 0, obstacleUntil: 0 };
    this.surprise = null;
    this.doubleXpUntil = 0;
    this.question = null;              // {id, text, endsAt, askedAt}
    this.usedQuestionIds = new Set();
    this.diagnostics = {
      connected: false, username: null, connectedAt: null, lastEventAt: null,
      eventCounts: { chat: 0, like: 0, gift: 0, follow: 0, member: 0 },
      errors: []
    };
    this.leaderId = null;
    this.loadPersisted();

    this.questionTimer = null;
    this.surpriseTimer = null;
    this.presenceTimer = null;
  }

  // ---------------------------------------------------------------- persistence
  loadPersisted() {
    const s = loadState();
    if (!s) return;
    if (Array.isArray(s.adminQuestions) && s.adminQuestions.length) this.adminQuestions = s.adminQuestions;
    for (const p of s.players || []) this.players.set(p.id, p);
    this.raceCounter = s.raceCounter || 0;
    this.cycleRaceIndex = s.cycleRaceIndex || 0;
    this.lastEventTrackId = s.lastEventTrackId || null;
    this.dailyDate = s.dailyDate || this.parisDate();
    this.diagnostics = Object.assign(this.diagnostics, s.diagnostics || {});
    this.rotateDailyIfNeeded();
  }

  snapshotState() {
    return {
      players: [...this.players.values()],
      adminQuestions: this.adminQuestions || null,
      raceCounter: this.raceCounter,
      cycleRaceIndex: this.cycleRaceIndex,
      lastEventTrackId: this.lastEventTrackId,
      dailyDate: this.dailyDate,
      diagnostics: this.diagnostics
    };
  }

  save() { scheduleSave(() => this.snapshotState()); }
  saveNow() { flushSave(() => this.snapshotState()); }

  parisDate() {
    return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }

  rotateDailyIfNeeded() {
    const today = this.parisDate();
    if (this.dailyDate === today) return;
    // Archive avant remise à zéro : l'historique n'est jamais détruit
    try {
      const fs = require('fs');
      const path = require('path');
      const line = JSON.stringify({ date: this.dailyDate, top: this.dailyBoard(50) }) + '\n';
      fs.appendFileSync(path.join(__dirname, '..', 'data', 'history.jsonl'), line);
    } catch (e) { /* archivage best-effort */ }
    this.dailyDate = today;
    for (const p of this.players.values()) p.dailyScore = 0;
  }

  // ------------------------------------------------------------------- joueurs
  getPlayer(u) {
    const id = String(u.userId || u.uniqueId || u.nickname).toLowerCase();
    let p = this.players.get(id);
    if (!p) {
      const starters = SKIN_IDS.filter(id2 => this.cfg.progression.skins.find(s => s.id === id2 && s.unlockLevel <= 1));
      p = {
        id, nickname: u.nickname || u.uniqueId || id,
        uniqueId: u.uniqueId || id,
        level: 1, xp: 0,
        skin: rand(starters),
        unlockedSkins: [...starters],
        giftsCoins: 0, protection: 0,
        races: 0, wins: 0,
        cycleScore: 0, dailyScore: 0,
        secondCar: false, freeTapUntil: 0,
        teamId: null,
        lastSeen: now(), firstSeen: now()
      };
      this.players.set(id, p);
      this.assignTeam(p);
    }
    if (u.nickname && p.nickname !== u.nickname) p.nickname = u.nickname;
    p.lastSeen = now();
    return p;
  }

  maxLevel(p) {
    return p.giftsCoins >= this.cfg.race.donorCoinThreshold ? this.cfg.race.levelCapDonor : this.cfg.race.levelCapNormal;
  }

  xpNeeded(level) {
    const c = this.cfg.progression;
    return c.xpBase + level * c.xpStep;
  }

  addXp(p, amount) {
    let leveled = false;
    p.xp += this.doubleXpUntil > now() ? amount * 2 : amount;
    while (p.xp >= this.xpNeeded(p.level) && p.level < this.maxLevel(p)) {
      p.xp -= this.xpNeeded(p.level);
      p.level++;
      leveled = true;
      for (const s of this.cfg.progression.skins) {
        if (p.level >= s.unlockLevel && !p.unlockedSkins.includes(s.id)) p.unlockedSkins.push(s.id);
      }
    }
    if (p.level >= this.maxLevel(p)) p.xp = Math.min(p.xp, this.xpNeeded(p.level) - 1);
    return leveled;
  }

  titleOf(p) {
    const list = this.cfg.progression.titles;
    let best = null;
    for (const t of list) {
      if (p.level >= t.minLevel && p.races >= t.minRaces) best = t;
    }
    return best || list[0];
  }

  assignTeam(p) {
    if (!this.cfg.teams.enabled) { p.teamId = null; return; }
    const counts = {};
    for (const t of this.cfg.teams.list) counts[t.id] = 0;
    for (const q of this.players.values()) if (q.teamId) counts[q.teamId] = (counts[q.teamId] || 0) + 1;
    p.teamId = this.cfg.teams.list.slice().sort((a, b) => counts[a.id] - counts[b.id])[0].id;
  }

  // ------------------------------------------------------- règles d'éligibilité
  // Le statut "suit le compte" ne peut être certifié que via l'événement follow
  // reçu pendant le live ou via la liste manuelle de l'administrateur. Pour les
  // autres spectateurs, la politique configurée décide (voir README).
  isCertifiedFollower(username) {
    return this.followers.has(String(username || '').toLowerCase());
  }

  canInteract(u) {
    const name = String(u.uniqueId || u.nickname || '').toLowerCase();
    if (this.isCertifiedFollower(name)) return true;
    if ((this.cfg.tiktok.manualFollowers || []).some(f => String(f).toLowerCase() === name)) {
      this.followers.add(name);
      return true;
    }
    if (this.cfg.tiktok.unverifiedFollowPolicy === 'allow') {
      this.unverifiedInteractions++;
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------- event: chat
  onChat(u, message) {
    const d = this.diagnostics;
    d.lastEventAt = now();
    d.eventCounts.chat++;
    const p = this.getPlayer(u);
    const msg = String(message || '').trim();
    const low = msg.toLowerCase();
    const meta = { uniqueId: u.uniqueId || p.uniqueId, nickname: p.nickname, userId: u.userId || p.id };

    if (low === this.cfg.joinCommand) { this.tryJoin(meta); return; }
    if (low === 'go') { this.onGo(meta, p); return; }
    if (this.pause && this.handlePauseInput(meta, p, low)) return;
    if (this.question && this.cfg.questions.enabled && this.canInteract(u)) {
      this.tryAnswer(meta, p, msg);
    }
  }

  onGo(meta, p) {
    const r = this.cfg.race;
    const t = now();
    p.lastGo = p.lastGo || [];
    p.lastGo = p.lastGo.filter(ts => t - ts < 60000);
    if (p.lastGo.length >= r.goMaxPerMinute) return;
    p.lastGo.push(t);
    if (!this.canInteract({ uniqueId: meta.uniqueId, nickname: p.nickname })) {
      this.io.emit('toast', { text: `${p.nickname} : statut abonné non vérifié (GO ignoré)` });
      return;
    }
    this.noteActivity(p.id);
    // GO limité : goPerRace par joueur et par course
    if (p.lastGoRace === this.raceCounter) {
      p.goRaceUses = (p.goRaceUses || 0) + 1;
    } else {
      p.lastGoRace = this.raceCounter;
      p.goRaceUses = 1;
    }
    if (p.goRaceUses > (r.goPerRace || 1)) {
      this.io.emit('toast', { text: `${p.nickname} : GO déjà utilisé pour cette course (${r.goPerRace || 1} par course)`, carId: null });
      return;
    }
    const car = this.carOfPlayer(p.id);
    if (car && this.race && this.race.phase === 'racing' && !car.eliminated && !car.finished) {
      car.boostUntil = Math.max(car.boostUntil, t) + r.goBoostMs;
      car.boostMul = Math.max(car.boostMul, r.goBoostMultiplier);
      this.fx('boost', car);
      this.say('go', 3, 'go', { name: p.nickname });
      this.io.emit('toast', { text: `GO ! ${p.nickname} reçoit un boost`, carId: car.uid });
    } else {
      p.pendingBoosts = (p.pendingBoosts || 0) + 1;
      this.io.emit('toast', { text: `GO de ${p.nickname} enregistré (boost à la prochaine course)`, carId: null });
    }
  }

  // -------------------------------------------------------------- event: likes
  onLike(u, likeCount) {
    const d = this.diagnostics;
    d.lastEventAt = now();
    d.eventCounts.like++;
    if (!this.cfg.tiktok.processGroupedLikes) likeCount = Math.max(1, likeCount ? 1 : 0);
    const p = this.getPlayer(u);
    p.likes = (p.likes || 0) + (likeCount || 0);
    p.likesTotal = (p.likesTotal || 0) + (likeCount || 0);
    this.noteActivity(p.id);

    // File d'attente : les tapotements font remonter dans la file
    const q = this.queue.find(e => e.id === p.id);
    if (q) {
      q.likes = p.likesTotal;
      this.sortQueue();
    }

    // Boost des 200 tapotements (les excédents sont conservés)
    while ((p.likes || 0) >= 200) {
      p.likes -= 200;
      const car = this.carOfPlayer(p.id);
      if (car && this.race && this.race.phase === 'racing' && !car.eliminated && !car.finished) {
        car.boostUntil = Math.max(car.boostUntil, now()) + 3000;
        car.boostMul = Math.max(car.boostMul, 1.6);
        this.fx('boost', car);
        this.io.emit('toast', { text: `200 tapotements ! Boost pour ${p.nickname}`, carId: car.uid });
      } else {
        p.pendingBoosts = (p.pendingBoosts || 0) + 1;
      }
    }
    this.io.emit('queueUpdate', this.queueView());
  }

  // -------------------------------------------------------------- event: gift
  onGift(u, giftName, repeatCount, diamondCount, coinsPer) {
    const d = this.diagnostics;
    d.lastEventAt = now();
    d.eventCounts.gift++;
    const p = this.getPlayer(u);
    const count = Math.max(1, repeatCount || 1);
    const coins = (coinsPer || diamondCount || 0) * count;
    // Cumul PERMANENT de pièces offertes (jamais réinitialisé)
    p.giftsCoins += coins;
    p.dailyScore += Math.min(50, coins);
    p.cycleScore += Math.min(50, coins);
    this.say('gift', 2, `gift:${p.id}`, { name: p.nickname });
    this.io.emit('giftBanner', { nickname: p.nickname, gift: giftName, coins });

    const g = this.findGift(giftName);
    if (!g) { this.io.emit('toast', { text: `Cadeau de ${p.nickname} : merci !` }); this.save(); return; }
    for (let i = 0; i < count; i++) this.applyGift(p, g);
    this.save();
  }

  findGift(name) {
    const n = String(name || '').toLowerCase().replace(/\s+/g, '_');
    for (const cat of ['self', 'enemy', 'environment']) {
      const hit = this.cfg.gifts[cat].find(g => String(g.gift).toLowerCase().replace(/\s+/g, '_') === n);
      if (hit) return { ...hit, category: cat };
    }
    return null;
  }

  applyGift(p, g) {
    const dur = this.cfg.gifts.effectsDurationMs[g.effect] || 0;
    this.io.emit('toast', { text: `${g.label} — offert par ${p.nickname}` });
    switch (g.effect) {
      case 'level_up': {
        if (this.addXp(p, this.xpNeeded(p.level) - p.xp + 1)) {
          this.io.emit('toast', { text: `${p.nickname} passe niveau ${p.level} !` });
        }
        break;
      }
      case 'big_boost': case 'slow_others': case 'freeze_others': {
        const cars = this.activeCars();
        for (const car of cars) {
          if (car.playerId === p.id && g.effect !== 'big_boost') continue;
          if (g.effect === 'big_boost' && car.playerId !== p.id) continue;
          if (g.effect === 'big_boost') { car.boostUntil = Math.max(car.boostUntil, now()) + dur; car.boostMul = 1.8; this.fx('boost', car); }
          if (g.effect === 'slow_others') { car.slowUntil = Math.max(car.slowUntil, now()) + dur; car.slowMul = 0.55; this.fx('hit', car); }
          if (g.effect === 'freeze_others') { car.freezeUntil = Math.max(car.freezeUntil, now()) + dur; this.fx('freeze', car); }
        }
        break;
      }
      case 'level_down': {
        for (const car of this.activeCars()) {
          if (car.playerId === p.id) continue;
          const owner = this.players.get(car.playerId);
          if (owner && owner.level > 1) { owner.level--; this.fx('hit', car); }
        }
        break;
      }
      case 'add_laps_1': case 'add_laps_2': case 'add_laps_5': {
        if (!this.race || this.race.phase !== 'racing') break;
        const extra = g.effect === 'add_laps_1' ? 1 : g.effect === 'add_laps_2' ? 2 : 5;
        this.race.laps += extra;
        this.io.emit('raceMeta', this.raceMeta());
        break;
      }
      case 'weather_clear': this.env.weather = 'clear'; this.env.grip = this.trackGrip(); this.env.weatherUntil = 0; break;
      case 'weather_rain': this.env.weather = 'rain'; this.env.weatherUntil = now() + dur; this.env.grip = this.trackGrip(); break;
      case 'weather_storm': this.env.weather = 'storm'; this.env.weatherUntil = now() + dur; this.env.grip = this.trackGrip(); break;
      case 'grip_high': this.env.weather = 'gripmax'; this.env.weatherUntil = now() + dur; this.env.grip = 1.12; break;
      case 'obstacle_field': this.env.obstacleUntil = now() + dur; break;
      case 'shield': {
        const car = this.carOfPlayer(p.id);
        if (car) { car.shieldUntil = now() + dur; this.fx('shield', car); }
        break;
      }
      case 'free_tap': p.freeTapUntil = now() + (this.race ? (this.race.laps * 20 * 1000) : 3600000); break;
      case 'second_car': {
        p.secondCar = true;
        this.spawnSecondCar(p);
        break;
      }
      case 'queue_priority': {
        // Non cumulable : un seul saut de file actif à la fois
        const idx = this.queue.findIndex(e => e.id === p.id);
        if (idx > 0) {
          const jump = idx - 1; // par défaut : gagne une place
          this.queue.splice(idx, 1);
          this.queue.splice(jump, 0, { id: p.id, likes: p.likesTotal || 0, since: now() });
        } else if (idx === -1) {
          this.queue.unshift({ id: p.id, likes: p.likesTotal || 0, since: now() });
        }
        this.io.emit('queueUpdate', this.queueView());
        break;
      }
      case 'protection_50': p.protection += 50; break;
      case 'protection_100': p.protection += 100; break;
      case 'protection_500': p.protection += 500; break;
      case 'protection_1000': p.protection += 1000; break;
    }
    this.io.emit('boards', this.computeBoards());
  }

  trackGrip() {
    const t = getTrack(this.race ? this.race.trackId : this.cfgDefaultTrack());
    let grip = 1;
    if (this.race && this.race.mods && this.race.mods.grip) grip = this.race.mods.grip;
    if (this.env.weather === 'rain') grip *= 0.9;
    if (this.env.weather === 'storm') grip *= 0.82;
    if (this.env.weather === 'gripmax') grip = Math.max(grip, 1.12);
    return grip;
  }

  cfgDefaultTrack() { return 'desert'; }

  // ------------------------------------------------------------ event: follow
  onFollow(u) {
    const d = this.diagnostics;
    d.lastEventAt = now();
    d.eventCounts.follow++;
    const name = String(u.uniqueId || u.nickname || '').toLowerCase();
    this.followers.add(name);
    this.certifiedSource.set(name, 'event');
    this.io.emit('toast', { text: `${u.nickname || name} suit maintenant la chaîne !` });
  }

  noteActivity(playerId) {
    const cars = this.race ? this.race.cars.filter(c => c.playerId === playerId) : [];
    for (const c of cars) c.lastActivity = now();
  }

  // ------------------------------------------------------------------ inscription
  tryJoin(meta) {
    const p = this.players.get(String(meta.userId || meta.uniqueId).toLowerCase()) ||
              this.getPlayer({ userId: meta.userId, uniqueId: meta.uniqueId, nickname: meta.nickname });
    if (this.participants.has(p.id)) return;
    const maxCars = this.cfg.race.maxCars;
    const raceOpen = this.race && (this.race.phase === 'racing' || this.race.phase === 'waiting');
    if (raceOpen && this.race.cars.length < maxCars) {
      this.addCarToRace(p, true);
      this.say('new_player', 2, `join:${p.id}`, { name: p.nickname });
    } else if (this.race && this.race.cars.length >= maxCars) {
      if (!this.queue.find(e => e.id === p.id)) this.queue.push({ id: p.id, likes: p.likesTotal || 0, since: now() });
      this.io.emit('toast', { text: `${p.nickname} rejoint la file d'attente` });
      this.io.emit('queueUpdate', this.queueView());
    } else {
      this.participants.add(p.id);
      this.io.emit('toast', { text: `${p.nickname} est inscrit pour la prochaine course` });
      this.say('new_player', 2, `join:${p.id}`, { name: p.nickname });
    }
    this.io.emit('boards', this.computeBoards());
    this.save();
  }

  // ------------------------------------------------------------------- courses
  startPause() {
    this.podiumUntil = 0;
    if (this.question) this.closeQuestion(); // pas de question pendant la pause
    // Tirage de la carte événementielle : jamais deux fois la même de suite
    let evts = eventTracks();
    if (this.cfg.vote.eventMapRepeatAvoid && evts.length > 1 && this.lastEventTrackId) {
      evts = evts.filter(t => t.id !== this.lastEventTrackId);
    }
    const ev = rand(evts);
    this.currentEventTrackId = ev.id;
    this.pause = {
      startedAt: now(),
      votes: { A: 0, B: 0, C: 0, D: 0, E: 0 },
      endsAt: now() + this.cfg.race.pauseDurationMs,
      skinEndsAt: now() + this.cfg.race.skinChoiceWindowMs,
      eventTrackId: ev.id,
      eventTrackName: ev.name,
      eventLabel: ev.mods ? ev.mods.label : '',
      closed: false
    };
    this.io.emit('pause', this.pauseView());
    this.say('race_end_generic', 3, 'pause', {});
    this.save();
  }

  handlePauseInput(meta, p, low) {
    const pz = this.pause;
    if (!pz || pz.closed) return false;
    const t = now();
    // 10 premières secondes : choix du skin (chiffres 1-7, si débloqué)
    if (t < pz.skinEndsAt && /^[1-7]$/.test(low)) {
      const id = parseInt(low, 10);
      const def = this.cfg.progression.skins.find(s => s.id === id);
      if (def && p.unlockedSkins.includes(id)) { p.skin = id; this.skinVotes[p.id] = id; }
      else this.io.emit('toast', { text: `${p.nickname} : skin ${id} verrouillé (niveau ${def ? def.unlockLevel : '?'} requis)` });
      return true;
    }
    // 10 dernières secondes : vote de circuit A-E (abonnés certifiés uniquement)
    if (t >= pz.skinEndsAt && /^[a-e]$/.test(low)) {
      if (!this.canInteract({ uniqueId: meta.uniqueId, nickname: p.nickname })) return true;
      if (!pz.votesSeen) pz.votesSeen = new Set();
      if (!pz.votesSeen.has(p.id)) { pz.votesSeen.add(p.id); pz.votes[low.toUpperCase()] = (pz.votes[low.toUpperCase()] || 0) + 1; }
      this.io.emit('pause', this.pauseView());
      return true;
    }
    return false;
  }

  pauseView() {
    const pz = this.pause;
    const classic = classicTracks();
    return {
      endsAt: pz.endsAt, skinEndsAt: pz.skinEndsAt,
      tracks: {
        A: classic[0] ? { id: classic[0].id, name: classic[0].name } : null,
        B: classic[1] ? { id: classic[1].id, name: classic[1].name } : null,
        C: classic[2] ? { id: classic[2].id, name: classic[2].name } : null,
        D: classic[3] ? { id: classic[3].id, name: classic[3].name } : null,
        E: { id: pz.eventTrackId, name: pz.eventTrackName, label: pz.eventLabel }
      },
      votes: pz.votes,
      participants: this.participants.size
    };
  }

  closePauseAndStartRace() {
    const pz = this.pause;
    pz.closed = true;
    this.pause = null;
    let trackId = 'desert';
    if (this.cfg.vote.enabled) {
      const entries = Object.entries(pz.votes || {});
      const maxV = Math.max(0, ...entries.map(e => e[1]));
      const tied = entries.filter(e => e[1] === maxV && maxV > 0).map(e => e[0]);
      const winnerLetter = tied.length > 1 ? rand(tied) : (tied[0] || null);
      if (winnerLetter && pz.tracks) { /* tracks reconstruites côté vue */ }
      const classic = classicTracks();
      const map = { A: classic[0], B: classic[1], C: classic[2], D: classic[3], E: getTrack(pz.eventTrackId) };
      const chosen = map[winnerLetter];
      if (chosen) trackId = chosen.id;
      if (winnerLetter === 'E') { this.lastEventTrackId = pz.eventTrackId; }
    }
    this.startRace(trackId);
  }

  startRace(trackId) {
    const track = getTrack(trackId);
    track.placeItemBlocks(this.cfg.items.blocksPerTrack);
    const maxCars = this.cfg.race.maxCars;
    const cars = [];
    let slot = 0;
    // Remplissage : participants inscrits, puis file d'attente triée par tapotements
    const candidates = [...this.participants];
    const queueSorted = this.queue.slice().sort((a, b) => b.likes - a.likes || a.since - b.since);
    for (const q of queueSorted) {
      if (cars.length >= maxCars) break;
      candidates.push(q.id);
    }
    this.queue = [];
    for (const pid of candidates) {
      if (cars.length >= maxCars) {
        const p = this.players.get(pid);
        if (p) this.queue.push({ id: pid, likes: p.likesTotal || 0, since: now() });
        continue;
      }
      const p = this.players.get(pid);
      if (!p) continue;
      this.participants.add(pid);
      cars.push(this.makeCar(p, track, slot++, false));
      if (p.secondCar && cars.length < maxCars) cars.push(this.makeCar(p, track, slot++, true));
    }
    this.race = {
      trackId: track.id, trackName: track.name, mods: track.mods,
      laps: this.cfg.race.laps,
      // Sans pilote : la course passe en attente et demarre des qu'on rejoint
      phase: cars.length === 0 ? 'waiting' : 'countdown',
      countdownEndsAt: cars.length === 0 ? null : now() + this.cfg.race.countdownMs,
      startedAt: null, cars, nextSlot: slot,
      finishedOrder: [], maxDurationMs: 8 * 60 * 1000
    };
    this.env = { weather: 'clear', grip: this.trackGrip(), weatherUntil: 0, obstacleUntil: track.mods && track.mods.obstacleField ? Number.MAX_SAFE_INTEGER : 0 };
    this.leaderId = null;
    this.io.emit('race', this.raceView());
    this.say('race_start', 1, `start:${this.raceCounter}`, { track: track.name });
    this.io.emit('raceMeta', this.raceMeta());
    this.io.emit('queueUpdate', this.queueView());
    this.save();
  }

  makeCar(p, track, slot, isSecond) {
    const pose = track.gridPose(slot);
    const level = isSecond ? Math.max(1, Math.floor(p.level / this.cfg.race.secondCarLevelDivisor)) : p.level;
    return {
      uid: `${p.id}${isSecond ? ':2' : ''}`,
      playerId: p.id, nickname: p.nickname, isSecond,
      title: this.titleOf(p), skin: p.skin, level,
      lap: 0, dist: 0, lateral: ((slot % 9) - 4) * 7,
      slot, x: pose.x, y: pose.y, h: pose.h,
      boostUntil: 0, boostMul: 1, slowUntil: 0, slowMul: 1, freezeUntil: 0,
      shieldUntil: 0, guardUntil: 0,
      pendingBoosts: p.pendingBoosts || 0,
      lastActivity: now(), graceUntil: 0,
      eliminated: false, finished: false, finishTime: null, finishOrder: null,
      lapsMs: [], lapStart: null
    };
  }

  addCarToRace(p, midRace) {
    const r = this.race, track = getTrack(r.trackId);
    const car = this.makeCar(p, track, r.nextSlot++, false);
    if (midRace) {
      // Reprend au stade de progression de la course (même nombre de tours)
      const ref = this.rankCars()[0];
      car.lap = ref ? ref.lap : 0;
      car.dist = 0;
      car.lapStart = now();
      car.graceUntil = now() + this.cfg.race.newcomerGraceMs;
    }
    r.cars.push(car);
    if (p.secondCar && r.cars.length < this.cfg.race.maxCars) r.cars.push(this.makeCar2Mid(p, track));
    this.io.emit('race', this.raceView());
  }

  makeCar2Mid(p, track) {
    const car = this.makeCar(p, track, this.race.nextSlot++, true);
    const ref = this.rankCars()[0];
    car.lap = ref ? ref.lap : 0;
    car.graceUntil = now() + this.cfg.race.newcomerGraceMs;
    return car;
  }

  spawnSecondCar(p) {
    if (!this.race || this.race.phase !== 'racing') return;
    if (this.race.cars.some(c => c.playerId === p.id && c.isSecond)) return;
    if (this.race.cars.length >= this.cfg.race.maxCars) return;
    if (this.race.cars.some(c => c.playerId === p.id && !c.isSecond)) {
      this.race.cars.push(this.makeCar2Mid(p, getTrack(this.race.trackId)));
      this.io.emit('race', this.raceView());
    }
  }

  carOfPlayer(playerId) {
    return this.race ? this.race.cars.find(c => c.playerId === playerId && !c.isSecond) : null;
  }

  activeCars() { return this.race ? this.race.cars.filter(c => !c.eliminated && !c.finished) : []; }

  lapTimeForLevel(level) {
    const r = this.cfg.race;
    const k = clamp(level, 1, 100) / 100;
    return r.minLapTimeLevel1 + (r.minLapTimeLevel100 - r.minLapTimeLevel1) * k;
  }

  baseSpeed(car) {
    const track = getTrack(this.race.trackId);
    return track.length / this.lapTimeForLevel(car.level);
  }

  // -------------------------------------------------------------------- tick
  tick(dtMs) {
    const t = now();
    this.rotateDailyIfNeeded();

    if (this.pause && !this.pause.closed && t >= this.pause.endsAt) {
      this.closePauseAndStartRace();
      return;
    }
    const r = this.race;
    if (!r) {
      if (this.podiumUntil) {
        if (t < this.podiumUntil) return;
        this.podiumUntil = 0;
      }
      if (!this.pause) this.startPause();
      return;
    }

    if (r.phase === 'waiting') {
      if (r.cars.length > 0) {
        r.phase = 'countdown';
        r.countdownEndsAt = t + this.cfg.race.countdownMs;
        this.io.emit('race', this.raceView());
        this.io.emit('raceMeta', this.raceMeta());
      }
      return;
    }
    if (r.phase === 'countdown') {
      if (t >= r.countdownEndsAt) {
        r.phase = 'racing';
        r.startedAt = t;
        for (const c of r.cars) {
          c.lapStart = t;
          c.graceUntil = t + this.cfg.race.startGraceMs;
          const p2 = this.players.get(c.playerId);
          if (p2 && p2.pendingBoosts > 0) {
            c.boostUntil = t + p2.pendingBoosts * 3000;
            c.boostMul = 1.6;
            p2.pendingBoosts = 0;
          }
        }
        this.io.emit('raceMeta', this.raceMeta());
      }
      return;
    }
    if (r.phase !== 'racing') return;

    const dt = dtMs / 1000;
    const track = getTrack(r.trackId);
    const grip = this.trackGrip();
    if (this.env.weatherUntil && t > this.env.weatherUntil) { this.env.weather = 'clear'; this.env.grip = 1; }

    for (const car of r.cars) {
      if (car.eliminated || car.finished) continue;
      // inactivité : 12 s sans tapotement -> élimination
      if (!car.graceUntil || t > car.graceUntil) {
        const owner = this.players.get(car.playerId);
        const freeTap = owner && owner.freeTapUntil > t;
        if (!freeTap && t - car.lastActivity > this.cfg.race.tapTimeoutMs) {
          car.eliminated = true;
          this.fx('eliminated', car);
          this.say('eliminated', 3, `elim:${car.uid}`, { name: car.nickname });
          this.io.emit('toast', { text: `${car.nickname} est éliminé (plus de tapotement)`, carId: car.uid });
          continue;
        }
      }
      // vitesse effective (plafonnée : jamais plus rapide que minLapTimeBoost)
      let mul = 1;
      if (car.boostUntil > t) mul *= car.boostMul;
      if (car.slowUntil > t) mul *= car.slowMul;
      if (car.freezeUntil > t) mul = 0;
      if (car.guardUntil > t) mul *= 1.1;
      if (this.surprise === 'comeback') {
        const rank = this.rankCars().indexOf(car);
        if (rank >= Math.max(0, this.rankCars().length - 3)) mul *= 1.25;
      }
      mul *= 0.85 + 0.15 * grip;
      const maxMul = this.lapTimeForLevel(car.level) / (this.cfg.race.minLapTimeBoost || 7);
      mul = Math.min(mul, maxMul);
      const speed = this.baseSpeed(car) * mul;
      car.dist += speed * dt;

      if (car.dist >= track.length) {
        car.dist -= track.length;
        car.lap++;
        const lapMs = t - car.lapStart;
        car.lapStart = t;
        car.lapsMs.push(lapMs);
        this.io.emit('lap', { carId: car.uid, lap: car.lap, ms: Math.round(lapMs) });
        this.io.emit('fx', { type: 'lap', carId: car.uid });
        if (car.lap >= r.laps) {
          car.finished = true;
          car.finishTime = t;
          car.finishOrder = r.finishedOrder.length + 1;
          r.finishedOrder.push(car.uid);
          const p = this.players.get(car.playerId);
          if (p) { this.io.emit('toast', { text: `${p.nickname} termine ${car.finishOrder}${car.finishOrder === 1 ? 'er' : 'e'} !`, carId: car.uid }); }
        }
      }

      // objets mystère
      if (this.cfg.items.enabled) this.checkItems(car, track, t);
      // pièges (bananes) + obstacles environnementaux
      this.checkHazards(car, t);
    }

    // protection : décrément par course terminée (voir finishRace)
    this.updateLeader();
    this.io.emit('tick', this.tickView());

    const unfinished = r.cars.filter(c => !c.finished && !c.eliminated);
    if (r.cars.length === 0 || (unfinished.length === 0 && r.cars.length > 0) || (r.startedAt && t - r.startedAt > r.maxDurationMs)) {
      this.finishRace();
    }
  }

  checkItems(car, track, t) {
    for (const b of track.itemBlocks) {
      if (b.cooldown > t) continue;
      if (Math.hypot(car.x - b.x, car.y - b.y) < 26 || this.nearTrackPoint(car, track, b.idx, 30)) {
        b.cooldown = t + (this.cfg.items.blockCooldownMs || 12000);
        this.grantItem(car, t);
        return;
      }
    }
  }

  nearTrackPoint(car, track, idx, px) {
    const s = track.samples[idx];
    return Math.hypot(car.x - s.x, car.y - s.y) < px;
  }

  grantItem(car, t) {
    const types = this.cfg.items.types;
    const ranked = this.rankCars();
    const isLast = ranked.length > 2 && ranked[ranked.length - 1].uid === car.uid;
    const pool = [];
    for (const it of types) {
      let w = it.weight;
      if (isLast && ['turbo', 'super_boost', 'shield', 'guard'].includes(it.id)) w *= (1 + this.cfg.items.lastPlaceLuckBonus);
      pool.push({ it, w });
    }
    const total = pool.reduce((a, b) => a + b.w, 0);
    let roll = Math.random() * total;
    let chosen = pool[0].it;
    for (const e of pool) { roll -= e.w; if (roll <= 0) { chosen = e.it; break; } }
    this.fx('item', car);
    this.say('item', 3, `item:${car.uid}:${Math.floor(t / 5000)}`, { name: car.nickname });
    switch (chosen.id) {
      case 'turbo': case 'super_boost':
        car.boostUntil = Math.max(car.boostUntil, t) + chosen.durationMs;
        car.boostMul = chosen.multiplier;
        break;
      case 'shield': car.shieldUntil = t + chosen.durationMs; break;
      case 'guard': car.guardUntil = t + chosen.durationMs; break;
      case 'lightning': {
        let n = 0;
        for (const c of this.activeCars()) {
          if (c.uid === car.uid || n >= 3) continue;
          c.slowUntil = t + chosen.durationMs; c.slowMul = chosen.multiplier; this.fx('hit', c); n++;
        }
        break;
      }
      case 'missile': {
        const ranked2 = this.rankCars();
        const myIdx = ranked2.indexOf(car);
        const targets = ranked2.slice(0, myIdx === -1 ? 1 : myIdx);
        const target = targets.length ? rand(targets) : null;
        if (target) {
          if (target.shieldUntil > t || target.guardUntil > t) { this.fx('shield', target); }
          else { target.slowUntil = t + 3500; target.slowMul = 0.4; this.fx('explosion', target); }
        }
        break;
      }
      case 'banana': {
        this.race.hazards = this.race.hazards || [];
        const pose = getTrack(this.race.trackId).poseAt(car.lap * 0 + car.dist + 220, car.lateral);
        this.race.hazards.push({ x: pose.x, y: pose.y, until: t + 25000, owner: car.uid });
        break;
      }
    }
    this.io.emit('itemGet', { carId: car.uid, item: chosen.id, label: chosen.label });
  }

  checkHazards(car, t) {
    const hz = this.race.hazards;
    if (!hz || !hz.length) return;
    for (const h of hz) {
      if (h.until < t) continue;
      if (h.owner === car.uid) continue;
      if (Math.hypot(car.x - h.x, car.y - h.y) < 22) {
        if (car.shieldUntil > t || car.guardUntil > t) { this.fx('shield', car); }
        else { car.slowUntil = t + 2500; car.slowMul = 0.45; this.fx('spin', car); }
        h.until = 0;
      }
    }
    this.race.hazards = hz.filter(h => h.until > t);
  }

  updateLeader() {
    const ranked = this.rankCars();
    const leader = ranked[0];
    if (leader && leader.uid !== this.leaderId && this.race.phase === 'racing' && this.race.startedAt) {
      const first = this.leaderId === null;
      this.leaderId = leader.uid;
      if (!first) {
        this.say('leader_change', 2, `leader:${leader.uid}:${Math.floor(now() / 20000)}`, { name: leader.nickname });
        this.io.emit('fx', { type: 'leader', carId: leader.uid });
      }
    }
  }

  rankCars() {
    if (!this.race) return [];
    const track = getTrack(this.race.trackId);
    return this.race.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      return (b.lap * track.length + b.dist) - (a.lap * track.length + a.dist);
    });
  }

  // ---------------------------------------------------------------- fin de course
  finishRace() {
    const r = this.race;
    if (!r) return;
    r.phase = 'finished';
    const ranked = this.rankCars();
    const podium = [];
    const results = [];
    const processed = new Set();
    ranked.forEach((car, i) => {
      const p = this.players.get(car.playerId);
      if (!p) return;
      if (processed.has(p.id)) return; // voiture 2 : le joueur n'est compté qu'une fois
      processed.add(p.id);
      const pos = i + 1;
      const pts = RACE_POINTS[Math.min(RACE_POINTS.length - 1, i)];
      let xp = this.cfg.progression.raceXp[Math.min(this.cfg.progression.raceXp.length - 1, i)] || this.cfg.progression.participationXp;
      if (pos > 5) xp = this.cfg.progression.participationXp;
      p.races++;
      p.cycleScore += pts;
      p.dailyScore += pts;
      if (pos === 1) p.wins++;
      const before = p.level;
      this.addXp(p, xp);
      results.push({ pos, nickname: p.nickname, uid: car.uid, pts, xp, leveled: p.level > before, teamId: p.teamId, lapMs: car.lapsMs });
      if (pos <= 3) podium.push({ pos, nickname: p.nickname, skin: car.skin, title: this.titleOf(p), xp });
      // protection : une course terminée = -1 course de protection restante
      if (p.protection > 0) p.protection--;
    });
    this.raceCounter++;
    this.cycleRaceIndex++;
    this.say('podium', 1, `podium:${this.raceCounter}`, {
      p1: podium[0] ? podium[0].nickname : '?', p2: podium[1] ? podium[1].nickname : '?', p3: podium[2] ? podium[2].nickname : '?'
    });
    this.io.emit('podium', { podium, results, raceCounter: this.raceCounter });
    this.io.emit('boards', this.computeBoards());
    this.race = null;
    this.podiumUntil = now() + this.cfg.race.podiumMs;
    this.saveNow();

    if (this.cycleRaceIndex >= this.cfg.progression.cycleRaces) {
      this.resetCycle();
    }
  }

  resetCycle() {
    this.cycleRaceIndex = 0;
    for (const p of this.players.values()) {
      if (p.protection > 0) continue; // protégé : configuration conservée
      p.level = 1;
      p.xp = 0;
      p.secondCar = false;
      p.freeTapUntil = 0;
      p.unlockedSkins = this.cfg.progression.skins.filter(s => s.unlockLevel <= 1).map(s => s.id);
    }
    for (const p of this.players.values()) p.cycleScore = 0;
    this.io.emit('toast', { text: 'Reset de cycle effectué (protections appliquées)' });
    this.saveNow();
  }

  // ------------------------------------------------------------------- questions
  startQuestionLoop() {
    clearInterval(this.questionTimer);
    if (!this.cfg.questions.enabled) return;
    this.questionTimer = setInterval(() => this.maybeAskQuestion(), this.cfg.questions.intervalMs);
    clearInterval(this.surpriseTimer);
    if (this.cfg.surprises.enabled) {
      this.surpriseTimer = setInterval(() => this.maybeSurprise(), this.cfg.surprises.checkEveryMs);
    }
    clearInterval(this.presenceTimer);
    this.presenceTimer = setInterval(() => this.cleanupPresence(), 60000);
  }

  maybeAskQuestion() {
    if (this.question) return;
    // Pas de questions pendant le podium ni la pause (skins/vote)
    if (this.pause || (this.podiumUntil && now() < this.podiumUntil)) return;
    this.rotateDailyIfNeeded();
    const bank = (this.adminQuestions && this.adminQuestions.length ? this.adminQuestions : QUESTIONS).filter(q => !q.disabled);
    if (!bank.length) return;
    let fresh = bank.filter(q => !this.usedQuestionIds.has(q.id));
    if (!fresh.length) { this.usedQuestionIds.clear(); fresh = bank; }
    const q = rand(fresh);
    this.usedQuestionIds.add(q.id);
    this.question = {
      id: q.id, text: q.q, speech: q.speech || q.q,
      endsAt: now() + this.cfg.questions.answerWindowMs,
      reward: q.reward || { type: 'boost' }
    };
    this.io.emit('question', { id: q.id, text: q.text, endsAt: this.question.endsAt });
    this.say('question', 1, `q:${q.id}:${Math.floor(now() / 30000)}`, { question: this.question.speech });
    setTimeout(() => this.closeQuestion(), this.cfg.questions.answerWindowMs + 100);
  }

  tryAnswer(meta, p, message) {
    const bank = this.adminQuestions && this.adminQuestions.length ? this.adminQuestions : QUESTIONS;
    const q = bank.find(x => x.id === this.question.id);
    if (!q || !isCorrect(q, message)) return;
    if (this.question.winner) return;
    this.question.winner = p.nickname;
    const isXp = this.question.reward.type === 'xp';
    let leveled = false;
    if (isXp) leveled = this.addXp(p, this.cfg.progression.questionXpReward);
    else {
      const car = this.carOfPlayer(p.id);
      if (car) { car.boostUntil = Math.max(car.boostUntil, now()) + 4000; car.boostMul = 1.7; this.fx('boost', car); }
      else p.pendingBoosts = (p.pendingBoosts || 0) + 1;
    }
    this.io.emit('questionResult', {
      questionId: q.id, winner: p.nickname, correct: q.a,
      reward: isXp ? `+${this.cfg.progression.questionXpReward} XP` : 'Boost', leveled
    });
    this.say('question_win', 1, `qw:${q.id}`, { name: p.nickname });
    this.io.emit('boards', this.computeBoards());
  }

  closeQuestion() {
    if (!this.question) return;
    const hadWinner = !!this.question.winner;
    const qid = this.question.id;
    this.question = null;
    this.io.emit('questionClosed', { questionId: qid, hadWinner });
  }

  // ------------------------------------------------------------ événements surprise
  maybeSurprise() {
    if (this.surprise || Math.random() > this.cfg.surprises.probability) return;
    if (!this.race || this.race.phase !== 'racing') return;
    const pool = this.cfg.surprises.list;
    const total = pool.reduce((a, b) => a + (b.weight || 1), 0);
    let roll = Math.random() * total;
    let chosen = pool[0];
    for (const s of pool) { roll -= (s.weight || 1); if (roll <= 0) { chosen = s; break; } }
    this.applySurprise(chosen);
  }

  applySurprise(s) {
    this.surprise = s.id;
    if (s.id === 'double_xp') this.doubleXpUntil = now() + (s.durationMs || 60000);
    if (s.id === 'boost_rain') for (const c of this.activeCars()) { c.boostUntil = now() + 5000; c.boostMul = 1.7; this.fx('boost', c); }
    if (s.id === 'storm') { this.env.weather = 'storm'; this.env.weatherUntil = now() + (s.durationMs || 15000); this.env.grip = this.trackGrip(); }
    if (s.id === 'team_bonus' && this.cfg.teams.enabled) {
      for (const c of this.activeCars()) {
        const p = this.players.get(c.playerId);
        if (p) p.cycleScore += 2;
      }
    }
    this.io.emit('surprise', { id: s.id, label: s.label, endsAt: s.durationMs ? now() + s.durationMs : null });
    this.say('surprise', 1, `sur:${s.id}:${Math.floor(now() / 60000)}`, { label: s.label });
    setTimeout(() => { this.surprise = null; }, Math.max(5000, s.durationMs || 10000));
    this.io.emit('boards', this.computeBoards());
  }

  cleanupPresence() {
    const timeout = 30 * 60 * 1000;
    let changed = false;
    for (const [id, p] of this.players) {
      if (now() - p.lastSeen > timeout && this.participants.has(id)) {
        this.participants.delete(id);
        changed = true;
      }
    }
    // Historique conservé : on ne supprime jamais un joueur de la base
    if (changed) this.io.emit('boards', this.computeBoards());
  }

  // ------------------------------------------------------------------ vues réseau
  raceView() {
    const r = this.race;
    const track = getTrack(r.trackId);
    return {
      trackId: r.trackId, trackName: r.trackName, mods: r.mods,
      // géométrie du tracé pour le rendu client (une seule fois par course)
      path: {
        xs: track.samples.map(s => +s.x.toFixed(1)),
        ys: track.samples.map(s => +s.y.toFixed(1)),
        length: +track.length.toFixed(1),
        items: track.itemBlocks.map(b => ({ x: +b.x.toFixed(1), y: +b.y.toFixed(1) }))
      },
      laps: r.laps, phase: r.phase, countdownEndsAt: r.countdownEndsAt,
      cars: r.cars.map(c => ({
        uid: c.uid, playerId: c.playerId, nickname: c.nickname, isSecond: c.isSecond,
        title: { prefix: c.title.prefix, color: c.title.color, label: c.title.label },
        skin: c.skin, level: c.level, slot: c.slot
      }))
    };
  }

  raceMeta() {
    const r = this.race;
    return {
      trackId: r.trackId, trackName: r.trackName, laps: r.laps, phase: r.phase,
      mods: r.mods, countdownEndsAt: r.countdownEndsAt,
      env: { weather: this.env.weather, grip: this.env.grip },
      surprise: this.surprise
    };
  }

  tickView() {
    const r = this.race;
    const ranked = this.rankCars();
    const track = getTrack(r.trackId);
    const cars = r.cars.map(c => {
      const pose = (r.phase === 'racing' && !c.eliminated) ? track.poseAt(c.lap * track.length + c.dist, c.lateral) : { x: c.x, y: c.y, h: c.h };
      c.x = pose.x; c.y = pose.y; c.h = pose.h;
      return {
        uid: c.uid, x: +pose.x.toFixed(1), y: +pose.y.toFixed(1), h: +pose.h.toFixed(3),
        lap: c.lap, pos: ranked.indexOf(c) + 1,
        boost: c.boostUntil > now(), slow: c.slowUntil > now(), frozen: c.freezeUntil > now(),
        shield: c.shieldUntil > now(), eliminated: c.eliminated, finished: c.finished
      };
    });
    return {
      phase: r.phase, cars,
      env: { weather: this.env.weather, grip: this.env.grip },
      startedAt: r.startedAt, laps: r.laps
    };
  }

  sortQueue() {
    // Plus de tapotements = plus haut dans la file ; égalité : premier arrivé
    this.queue.sort((a, b) => (b.likes || 0) - (a.likes || 0) || a.since - b.since);
  }

  queueView() {
    return this.queue.slice(0, 10).map(e => {
      const p = this.players.get(e.id);
      return { nickname: p ? p.nickname : e.id, likes: e.likes || 0 };
    });
  }

  computeBoards() {
    const players = [...this.players.values()];
    const cycle = players.slice().sort((a, b) => b.cycleScore - a.cycleScore || b.level - a.level).slice(0, 8)
      .map((p, i) => ({ pos: i + 1, nickname: p.nickname, level: p.level, score: p.cycleScore, title: this.titleOf(p) }));
    const current = this.race && this.race.phase !== 'finished'
      ? this.rankCars().slice(0, 4).map((c, i) => {
          const p = this.players.get(c.playerId);
          return {
            pos: i + 1, nickname: c.nickname, lap: c.lap + 1,
            level: c.level, uid: c.uid, eliminated: c.eliminated,
            title: this.titleOf(p || { level: 1, races: 0 })
          };
        })
      : [];
    return {
      cycle, current,
      daily: this.dailyBoard(5),
      teams: this.teamBoard(),
      raceCounter: this.raceCounter,
      cycleRaceIndex: this.cycleRaceIndex,
      cycleRaces: this.cfg.progression.cycleRaces
    };
  }

  dailyBoard(n) {
    return [...this.players.values()].slice()
      .sort((a, b) => (b.dailyScore || 0) - (a.dailyScore || 0) || b.level - a.level)
      .slice(0, n)
      .map((p, i) => ({ pos: i + 1, nickname: p.nickname, score: p.dailyScore || 0, level: p.level, title: this.titleOf(p) }));
  }

  teamBoard() {
    if (!this.cfg.teams.enabled) return null;
    return this.cfg.teams.list.map(t => {
      const members = [...this.players.values()].filter(p => p.teamId === t.id);
      return { id: t.id, name: t.name, color: t.color, score: members.reduce((a, p) => a + (p.cycleScore || 0), 0), members: members.length };
    }).sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------- narration
  say(key, priority, dedupeKey, vars) {
    if (!this.cfg.commentary.enabled) return;
    const tpl = this.cfg.commentary.templates[key];
    if (!tpl) return;
    let text = tpl;
    for (const [k, v] of Object.entries(vars || {})) text = text.split(`{${k}}`).join(v == null ? '?' : v);
    this.io.emit('commentary', { key, text, priority, dedupeKey });
  }

  fx(type, car) {
    this.io.emit('fx', { type, carId: car ? car.uid : null, x: car ? car.x : null, y: car ? car.y : null });
  }

  initSnapshot() {
    return {
      config: {
        race: this.cfg.race, skins: this.cfg.progression.skins,
        banner: this.cfg.banner, teams: this.cfg.teams,
        gifts: this.cfg.gifts, commentary: { enabled: this.cfg.commentary.enabled, muted: this.cfg.commentary.muted, volume: this.cfg.commentary.volume },
        questions: this.cfg.questions, joinCommand: this.cfg.joinCommand
      },
      tracks: [...classicTracks().map(t => ({ id: t.id, name: t.name })), ...eventTracks().map(t => ({ id: t.id, name: t.name }))],
      race: this.race ? this.raceView() : null,
      raceMeta: this.race ? this.raceMeta() : null,
      pause: this.pause ? this.pauseView() : null,
      boards: this.computeBoards(),
      queue: this.queueView(),
      tick: this.race && this.race.phase === 'racing' ? this.tickView() : null
    };
  }

  stop() {
    clearInterval(this.questionTimer);
    clearInterval(this.surpriseTimer);
    clearInterval(this.presenceTimer);
    this.saveNow();
  }
}

module.exports = { Game };
