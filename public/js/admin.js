'use strict';
/* Panneau administrateur : connexion TikTok, configuration, cadeaux,
 * questions, joueurs, simulateur de test, diagnostics. */

const socket = io();
let fullConfig = null;
let questions = [];
let authorized = false;

const $ = s => document.querySelector(s);

document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(x => x.classList.remove('active'));
  t.classList.add('active');
  $('#' + t.dataset.p).classList.add('active');
  if (t.dataset.p === 'pDiag') refreshDiag();
  if (t.dataset.p === 'pPlayers') refreshPlayers();
  if (t.dataset.p === 'pQuestions') refreshQuestions();
  if (t.dataset.p === 'pGifts') loadGifts();
}));

function login() {
  socket.emit('admin:login', { password: $('#pw').value }, res => {
    authorized = !!res.ok;
    $('#loginState').innerHTML = authorized ? '<span class="ok">connecté</span>' : '<span class="ko">mot de passe refusé</span>';
    if (authorized) refreshAll();
  });
}

function refreshAll() { getState(s => { fillConnection(s); loadSection(); refreshQuestions(); refreshDiag(); fillSimGifts(s); }); }

function getState(cb) {
  socket.emit('admin:getState', null, res => {
    if (!res.ok) { alert(res.error); return; }
    fullConfig = res.config;
    questions = res.questions;
    cb && cb(res);
  });
}

/* ---------------- connexion TikTok ---------------- */
function fillConnection(s) {
  $('#username').value = fullConfig.tiktok.username || '';
  $('#followPolicy').value = fullConfig.tiktok.unverifiedFollowPolicy || 'allow';
  renderManual();
  refreshDiag();
}

function setUsername(disconnect) {
  socket.emit('admin:setUsername', { username: disconnect ? '' : $('#username').value }, r => {
    if (r.ok) setTimeout(refreshDiag, 2500);
  });
}

function saveFollowPolicy() {
  fullConfig.tiktok.unverifiedFollowPolicy = $('#followPolicy').value;
  pushConfig(() => {});
}

function addManualFollower() {
  const name = $('#manualFollower').value.trim();
  if (!name) return;
  fullConfig.tiktok.manualFollowers = fullConfig.tiktok.manualFollowers || [];
  fullConfig.tiktok.manualFollowers.push(name);
  $('#manualFollower').value = '';
  pushConfig(renderManual);
}

function renderManual() {
  const list = (fullConfig.tiktok.manualFollowers || []);
  $('#manualList').innerHTML = 'Certifiés manuels : ' + (list.length ? list.join(', ') : 'aucun') +
    ' <button onclick="clearManual()">tout retirer</button>';
}

function clearManual() {
  fullConfig.tiktok.manualFollowers = [];
  pushConfig(renderManual);
}

/* ---------------- configuration ---------------- */
function loadSection() {
  const sec = $('#cfgSection').value;
  if (sec === 'tiktok') {
    $('#cfgJson').value = JSON.stringify(fullConfig.tiktok, null, 2);
  } else {
    $('#cfgJson').value = JSON.stringify(fullConfig[sec], null, 2);
  }
}

function saveSection(all) {
  try {
    if (all) {
      fullConfig = JSON.parse($('#cfgJson').value);
    } else {
      const sec = $('#cfgSection').value;
      const val = JSON.parse($('#cfgJson').value);
      if (sec === 'tiktok') fullConfig.tiktok = val;
      else fullConfig[sec] = val;
    }
    pushConfig(() => alert('Configuration enregistrée.'));
  } catch (e) { alert('JSON invalide : ' + e.message); }
}

function pushConfig(done) {
  socket.emit('admin:setConfig', fullConfig, r => {
    if (!r.ok) alert(r.error); else done();
  });
}

function resetCycle() { socket.emit('admin:resetCycle', null, r => r.ok && alert('Cycle réinitialisé (protections appliquées).')); }
function nextRace() { socket.emit('admin:nextRace', null, r => r.ok && console.log('ok')); }
function saveNow() { pushConfig(() => alert('Sauvegardé.')); }

/* ---------------- cadeaux ---------------- */
function loadGifts() {
  if (!fullConfig) { getState(loadGifts); return; }
  $('#gSelf').value = JSON.stringify(fullConfig.gifts.self, null, 1);
  $('#gEnemy').value = JSON.stringify(fullConfig.gifts.enemy, null, 1);
  $('#gEnv').value = JSON.stringify(fullConfig.gifts.environment, null, 1);
}

function saveGifts() {
  try {
    fullConfig.gifts.self = JSON.parse($('#gSelf').value);
    fullConfig.gifts.enemy = JSON.parse($('#gEnemy').value);
    fullConfig.gifts.environment = JSON.parse($('#gEnv').value);
    pushConfig(() => { $('#giftState').innerHTML = '<span class="ok">enregistré</span>'; });
  } catch (e) { $('#giftState').innerHTML = '<span class="ko">JSON invalide : ' + e.message + '</span>'; }
}

/* ---------------- questions ---------------- */
function refreshQuestions() {
  if (!authorized) return;
  socket.emit('admin:getState', null, res => {
    if (!res.ok) return;
    questions = res.questions;
    const tb = $('#qTable tbody');
    tb.innerHTML = '';
    for (const q of questions) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${q.id}</td><td>${esc(q.q)}</td><td>${esc(q.a)}</td><td>${q.diff || ''}</td><td>${q.reward ? q.reward.type : ''}</td>
        <td><button onclick="delQuestion(${q.id})">✕</button></td>`;
      tb.appendChild(tr);
    }
  });
}

function addQuestion() {
  const q = {
    q: $('#qQ').value.trim(), a: $('#qA').value.trim(),
    alt: $('#qAlt').value.split(',').map(s => s.trim()).filter(Boolean),
    diff: $('#qDiff').value, reward: { type: $('#qReward').value },
    speech: $('#qQ').value.trim()
  };
  if (!q.q || !q.a) return alert('Énoncé et réponse obligatoires.');
  socket.emit('admin:questions', { action: 'add', question: q }, r => { if (r.ok) { $('#qQ').value = ''; $('#qA').value = ''; $('#qAlt').value = ''; refreshQuestions(); } });
}

function delQuestion(id) { socket.emit('admin:questions', { action: 'delete', question: { id } }, r => r.ok && refreshQuestions()); }

function importQuestions() {
  try {
    const list = JSON.parse($('#qImport').value);
    socket.emit('admin:questions', { action: 'import', list }, r => {
      if (r.ok) { alert(r.added + ' question(s) importée(s)'); refreshQuestions(); }
    });
  } catch (e) { alert('JSON invalide : ' + e.message); }
}

/* ---------------- joueurs ---------------- */
function refreshPlayers() {
  if (!authorized) return;
  socket.emit('admin:getState', null, res => {
    if (!res.ok) return;
    const tb = $('#plTable tbody');
    tb.innerHTML = '';
    for (const p of res.players) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${esc(p.nickname)}</td><td>${p.level}</td><td>${p.xp}</td><td>${p.giftsCoins}</td>
        <td>${p.protection}</td><td>${p.races}</td><td>${p.wins}</td>
        <td>${new Date(p.lastSeen).toLocaleTimeString('fr-FR')}</td>
        <td><button onclick="setLevel('${p.id}')">Niveau…</button></td>`;
      tb.appendChild(tr);
    }
    if (!res.players.length) tb.innerHTML = '<tr><td colspan="9">Aucun joueur pour le moment.</td></tr>';
  });
}

function setLevel(id) {
  const v = prompt('Nouveau niveau (1-100) :');
  if (!v) return;
  socket.emit('admin:getState', null, res => {
    if (!res.ok) return;
    fullConfig = res.config;
    socket.emit('admin:setConfig', fullConfig, r => { if (r.ok) refreshPlayers(); });
  });
  // L'édition fine des joueurs passe par la configuration puis se répercute au prochain cycle.
}

/* ---------------- simulateur ---------------- */
function fillSimGifts(res) {
  const sel = $('#simGift');
  sel.innerHTML = '';
  const all = [...res.config.gifts.self, ...res.config.gifts.enemy, ...res.config.gifts.environment];
  for (const g of all) {
    const opt = document.createElement('option');
    opt.value = g.gift;
    opt.textContent = `${g.gift} — ${g.label}`;
    sel.appendChild(opt);
  }
}

function simChat() { socket.emit('sim:chat', { user: $('#simUser').value, message: $('#simMsg').value }); }
function simJoin() { socket.emit('sim:chat', { user: $('#simUser').value, message: 'join' }); }
function simFollow() { socket.emit('sim:follow', { user: $('#simUser').value }); }
function simLike(n) { socket.emit('sim:like', { user: $('#simUser').value, count: n }); }
function simGift() { socket.emit('sim:gift', { user: $('#simUser').value, gift: $('#simGift').value }); }

/* ---------------- diagnostics ---------------- */
function refreshDiag() {
  if (!authorized) return;
  socket.emit('admin:getState', null, res => {
    if (!res.ok) return;
    const d = res.diagnostics;
    const html = [];
    html.push(`<div>Connexion TikTok : ${d.connected ? '<span class="ok">connecté à @' + esc(d.username || '') + '</span>' : '<span class="ko">non connecté</span>'}</div>`);
    html.push(`<div>Dernier événement reçu : ${d.lastEventAt ? new Date(d.lastEventAt).toLocaleTimeString('fr-FR') : '—'}</div>`);
    html.push(`<div>Événements : chat ${d.eventCounts.chat} · likes ${d.eventCounts.like} · cadeaux ${d.eventCounts.gift} · follows ${d.eventCounts.follow}</div>`);
    html.push(`<div>Politique follow : <b>${esc(d.followPolicy)}</b> — abonnés certifiés : ${d.certifiedFollowers.length} · interactions non vérifiées acceptées : ${d.unverifiedInteractions}</div>`);
    html.push(`<div class="warn">Note : TikTok ne permet pas de vérifier rétroactivement le statut « suit le compte ». Seuls les follows reçus pendant le live et la liste manuelle sont certains.</div>`);
    html.push(`<div>Géométrie des circuits : ${d.geometry && d.geometry.length ? '<span class="ko">' + d.geometry.join('; ') + '</span>' : '<span class="ok">OK</span>'}</div>`);
    html.push(`<div>Courses : #${res.raceCounter} · cycle : ${res.cycleRaceIndex}/30 · file d'attente : ${res.queue.length}</div>`);
    if (d.errors && d.errors.length) html.push('<div class="ko">Erreurs récentes :<br>' + d.errors.slice(-5).map(esc).join('<br>') + '</div>');
    $('#diag').innerHTML = html.join('');
    $('#ttState').innerHTML = d.connected ? '<span class="ok">connecté</span>' : '<span class="ko">déconnecté</span>';
  });
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

socket.on('connect', () => { if (authorized) refreshAll(); });
