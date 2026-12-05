'use strict';
// Connexion réelle aux événements TikTok LIVE via tiktok-live-connector.
// Événements traités : chat, like (normalisés, y compris groupés), gift
// (avec gestion des streaks / repeat_end), follow, member (arrivée dans le live).
//
// Aucune clé API n'est nécessaire : la bibliothèque se connecte en WebSocket au
// live TikTok du compte indiqué dans la configuration (panneau /admin).

let WebcastPushConnection;
try {
  const mod = require('tiktok-live-connector');
  WebcastPushConnection = mod.TikTokLiveConnection || mod.WebcastPushConnection || mod.default;
} catch (e) {
  WebcastPushConnection = null;
}

class TikTokSource {
  constructor(game) {
    this.game = game;
    this.connection = null;
    this.username = null;
    this.connected = false;
    this.backoff = 2000;
  }

  connect(username) {
    this.disconnect();
    if (!username) return;
    if (!WebcastPushConnection) {
      this.game.diagnostics.errors.push('tiktok-live-connector non installé (npm install)');
      return;
    }
    this.username = username;
    const conn = new WebcastPushConnection(username, {
      processInitialData: false,
      enableExtendedGiftInfo: true,
      requestPollingIntervalMs: 1000
    });
    this.connection = conn;

    conn.on('connected', (state) => {
      this.connected = true;
      this.backoff = 2000;
      const d = this.game.diagnostics;
      d.connected = true;
      d.username = username;
      d.connectedAt = Date.now();
      console.log(`[tiktok] connecté au LIVE de @${username}`);
      this.game.io.emit('tiktokStatus', { connected: true, username });
    });

    conn.on('disconnected', () => {
      this.connected = false;
      this.game.diagnostics.connected = false;
      console.log('[tiktok] déconnecté');
      this.game.io.emit('tiktokStatus', { connected: false, username: this.username });
      if (this.game.cfg.tiktok.autoReconnect) this.scheduleReconnect();
    });

    conn.on('error', (err) => {
      const d = this.game.diagnostics;
      d.errors.push(String(err && err.message || err).slice(0, 200));
      if (d.errors.length > 50) d.errors.splice(0, d.errors.length - 50);
      console.error('[tiktok] erreur :', err && err.message || err);
    });

    conn.on('chat', (data) => {
      this.game.onChat({
        userId: data.userId, uniqueId: data.uniqueId, nickname: data.nickname
      }, data.message);
    });

    // Likes : les événements groupés (likeCount > 1) sont normalisés ici.
    conn.on('like', (data) => {
      const count = data.likeCount || (data.totals ? 1 : 1);
      this.game.onLike({ userId: data.userId, uniqueId: data.uniqueId, nickname: data.nickname }, count);
    });

    // Cadeaux : pour les cadeaux à streak (giftType === 1), on attend repeat_end
    // pour compter le total réel ; sinon on traite immédiatement.
    conn.on('gift', (data) => {
      const streakable = data.giftType === 1;
      if (streakable && !data.repeatEnd) return;
      const count = streakable ? (data.repeatCount || 1) : 1;
      this.game.onGift(
        { userId: data.userId, uniqueId: data.uniqueId, nickname: data.nickname },
        data.giftName || (data.giftDetails && data.giftDetails.giftName) || 'cadeau',
        count,
        data.diamondCount || 0,
        data.giftDetails ? data.giftDetails.diamond_count : 0
      );
    });

    conn.on('follow', (data) => {
      this.game.onFollow({ userId: data.userId, uniqueId: data.uniqueId, nickname: data.nickname });
    });

    conn.on('member', (data) => {
      this.game.diagnostics.eventCounts.member++;
    });

    conn.connect().catch(err => {
      console.error('[tiktok] connexion impossible :', err && err.message || err);
      this.game.diagnostics.errors.push('connexion TikTok : ' + String(err && err.message || err).slice(0, 180));
      if (this.game.cfg.tiktok.autoReconnect) this.scheduleReconnect();
    });
  }

  scheduleReconnect() {
    setTimeout(() => {
      if (this.username && !this.connected) {
        console.log('[tiktok] nouvelle tentative de connexion…');
        this.connect(this.username);
      }
    }, this.backoff = Math.min(this.backoff * 2, 60000));
  }

  disconnect() {
    if (this.connection) {
      try { this.connection.removeAllListeners(); this.connection.disconnect(); } catch (e) { /* ignore */ }
    }
    this.connection = null;
    this.connected = false;
  }
}

module.exports = { TikTokSource };
