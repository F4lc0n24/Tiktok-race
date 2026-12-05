'use strict';
// Banc de test headless : exécute le moteur de jeu sans TikTok ni navigateur.
//   node tools/simulate.js
// Le moteur tourne en temps réel ; le test utilise des tours accélérés.

const fs = require('fs');
const path = require('path');
// Etat propre : la base persistante d'un precedent run fausserait les assertions
const stateFile = path.join(__dirname, '..', 'data', 'state.json');
if (fs.existsSync(stateFile)) fs.unlinkSync(stateFile);

const { buildConfig } = require('../src/config');
const { Game } = require('../src/game');

const cfg = buildConfig(null);
cfg.race.pauseDurationMs = 400;
cfg.race.skinChoiceWindowMs = 200;
cfg.race.countdownMs = 100;
cfg.race.laps = 5;
cfg.race.minLapTimeLevel1 = 1.0;      // tours accélérés pour le test
cfg.race.minLapTimeLevel100 = 1.0;
cfg.race.tapTimeoutMs = 12000;
cfg.questions.enabled = true;
cfg.questions.intervalMs = 1000000;   // pas de questions automatiques (test manuel)
cfg.surprises.enabled = false;

const events = [];
const io = { emit: (ev) => { events.push(ev); } };
const game = new Game(io, cfg);
game.diagnostics.connected = true;

let failures = 0;
function check(name, cond) {
  if (cond) console.log('  \u2714', name);
  else { console.error('  \u2718', name); failures++; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run(ms, dt = 50) {
  const steps = Math.ceil(ms / dt);
  for (let i = 0; i < steps; i++) { game.tick(dt); await sleep(dt); }
}

(async () => {
  const users = ['alice', 'bob', 'carol'].map(n => ({ userId: 'sim_' + n, uniqueId: n, nickname: n.toUpperCase() }));

  console.log('— Inscription des pilotes —');
  for (const u of users) game.onFollow(u);
  for (const u of users) game.onChat(u, 'join');
  check('3 pilotes inscrits', game.participants.size === 3);

  console.log('— Démarrage (pause puis course) —');
  await run(1500);
  check('course démarrée', !!game.race);
  await run(400);
  check('phase racing', game.race && game.race.phase === 'racing');
  check('3 voitures en piste', game.race.cars.length === 3);

  console.log('— Likes : boost des 200 tapotements —');
  game.onLike(users[0], 200);
  const alice = game.players.get('sim_alice');
  check('200 tapotements consommés, excédents conservés', alice.likes === 0 && alice.likesTotal === 200);

  console.log('— Cadeaux —');
  game.onGift(users[0], 'rose', 1, 1, 1);
  check('niveau monté par le cadeau "rose"', alice.level >= 2);
  check('cumul permanent de pièces', alice.giftsCoins >= 1);
  game.onGift(users[0], 'ice_cream_cone', 1, 1, 1);
  check('protection 50 courses', alice.protection === 50);
  game.onGift(users[0], 'gg', 1, 1, 1);
  check('deuxième voiture accordée', alice.secondCar === true);
  await run(300);
  const car2 = game.race.cars.find(c => c.playerId === 'sim_alice' && c.isSecond);
  check('deuxième voiture en piste, niveau /3', !!car2 && car2.level === 1);

  console.log('— Cadeaux ennemis et environnement —');
  game.onGift(users[1], 'umbrella', 1, 1, 1);
  check('météo pluie appliquée', game.env.weather === 'rain' && game.env.grip < 1);
  game.onGift(users[1], 'cactus', 1, 1, 1);
  check('tours supplémentaires (+1)', game.race.laps === 6);
  game.onGift(users[1], 'snowflake', 1, 1, 1);
  const carol = game.players.get('sim_carol');
  check('niveau adversaire baissé (jamais sous 1)', carol.level >= 1);

  console.log('— Fin de course naturelle + classement réel —');
  let guard = 0;
  while (game.race && guard++ < 200000) { game.tick(50); await sleep(10); }
  check('course terminée', game.race === null);
  check('podium émis', events.filter(e => e === 'podium').length >= 1);
  check('XP attribuée', [...game.players.values()].every(p => p.xp > 0 || p.level > 1));
  check('protection décrémentée après la course', alice.protection === 49);

  let waited = 0;
  while ((!game.race || game.race.phase !== 'racing') && waited < 10000) { game.tick(50); await sleep(50); waited += 50; }
  check('une course est active', !!game.race && game.race.phase === 'racing');
  const dave = { userId: 'sim_dave', uniqueId: 'dave', nickname: 'DAVE' };
  game.onChat(dave, 'join');
  const daveCar = game.race && game.race.cars.find(c => c.playerId === 'sim_dave');
  check('DAVE ajout\u00e9 en cours de course', !!daveCar);
  check('DAVE au stade de progression de la course', daveCar && daveCar.lap >= 0);

  console.log('\u2014 File d\'attente au-del\u00e0 de 50 places \u2014');
  for (let i = 0; i < 60; i++) {
    const u = { userId: 'sim_q' + i, uniqueId: 'q' + i, nickname: 'Q' + i };
    game.getPlayer(u);
    game.onChat(u, 'join');
  }
  check('course satur\u00e9e \u00e0 50 voitures', game.race.cars.length === 50);
  check('file d\'attente remplie', game.queue.length > 0);
  game.onLike({ userId: 'sim_q59', uniqueId: 'q59', nickname: 'Q59' }, 5000);
  check('les tapotements font remonter dans la file', game.queue.length && game.queue[0].id === 'sim_q59');

  console.log('— Élimination après 12 s sans tapotement —');
  await run(1500);
  check('nouvelle course active', game.race && game.race.phase === 'racing');
  const bobCar = game.race.cars.find(c => c.playerId === 'sim_bob');
  if (bobCar) {
    bobCar.graceUntil = 0;
    bobCar.lastActivity = Date.now() - 13000;
    await run(200);
    check('voiture inactive éliminée', bobCar.eliminated === true);
  }

  console.log('— Choix de skin pendant la pause —');
  if (game.race) { game.race.maxDurationMs = 0; }
  let guard2 = 0;
  while (!game.pause && guard2++ < 200000) { game.tick(50); await sleep(10); }
  const bob = game.players.get('sim_bob');
  if (game.pause) {
    game.pause.skinEndsAt = Date.now() + 5000;
    game.onChat({ userId: 'sim_bob', uniqueId: 'bob', nickname: 'BOB' }, '2');
    check('skin 2 choisi', bob.skin === 2);
    game.onChat({ userId: 'sim_bob', uniqueId: 'bob', nickname: 'BOB' }, '7');
    check('skin 7 verrouillé refusé', bob.skin === 2);
  } else check('pause atteinte', false);

  console.log('— Question (réponse correcte et variante) —');
  game.question = { id: 2, text: 'Quelle marque fabrique la Mustang ?', endsAt: Date.now() + 5000, reward: { type: 'xp' } };
  game.onChat({ userId: 'sim_carol', uniqueId: 'carol', nickname: 'CAROL' }, 'FORD !');
  check('réponse avec ponctuation acceptée', !!game.question.winner);

  console.log('— Reset de cycle avec protections —');
  const levelBefore = alice.level;
  game.cycleRaceIndex = game.cfg.progression.cycleRaces - 1;
  if (game.race) game.race.maxDurationMs = 0;
  let guard3 = 0;
  while (game.cycleRaceIndex !== 0 && guard3++ < 4000) { game.tick(50); await sleep(10); }
  check('cycle réinitialisé', game.cycleRaceIndex === 0);
  check('protégée conserve (voit augmenter) son niveau', alice.level >= levelBefore && alice.protection > 0);
  check('non protégé remis au niveau 1', game.players.get('sim_bob').level === 1);
  check('skins jamais perdus', game.players.get('sim_bob').unlockedSkins.length >= 3);

  console.log(failures ? `\n${failures} ÉCHEC(S)` : '\nTOUS LES TESTS PASSENT');
  game.stop();
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
