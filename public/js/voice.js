'use strict';
/* Commentateur vocal : voix de synthèse locale (Web Speech API), phrases
 * préparées côté serveur. Aucune IA générative. File d'attente avec
 * priorités, anti-répétition, volume et bouton muet (touche V). */

const Voice = (() => {
  const queue = [];            // {priority, key, text}
  const lastSpoken = new Map(); // dedupeKey -> timestamp
  let speaking = false;
  let muted = true;            // coupé par défaut : activation en un clic (politique navigateurs)
  let volume = 1.0;
  let frVoice = null;

  function pickVoice() {
    const voices = speechSynthesis.getVoices();
    frVoice =
      voices.find(v => /fr[-_]FR/i.test(v.lang) && /google/i.test(v.name)) ||
      voices.find(v => /^fr/i.test(v.lang)) || null;
  }
  speechSynthesis.onvoiceschanged = pickVoice;
  pickVoice();

  const MIN_GAP = {
    1: 0,        // prioritaire : jamais retardé
    2: 800,
    3: 2500
  };
  let lastAnySpokenAt = 0;

  function enqueue(priority, key, text) {
    if (muted || !('speechSynthesis' in window) || !text) return;
    const now = Date.now();
    // anti-répétition : même clé parlée une seule fois toutes les 20 s
    const last = lastSpoken.get(key) || 0;
    if (key && now - last < 20000) return;
    // délais minimum entre annonces de même priorité
    if (now - lastAnySpokenAt < (MIN_GAP[priority] || 800) && priority > 1) return;
    if (queue.length > 8) {
      // on sacrifie les annonces de faible priorité pour éviter l'engorgement
      const idx = queue.findIndex(q => q.priority >= 3);
      if (idx === -1) return;
      queue.splice(idx, 1);
    }
    lastSpoken.set(key, now);
    queue.push({ priority, key, text });
    queue.sort((a, b) => a.priority - b.priority);
    if (!speaking) processQueue();
  }

  function processQueue() {
    const next = queue.shift();
    if (!next) { speaking = false; if (window.Music) Music.duck(false); return; }
    speaking = true;
    if (window.Music) Music.duck(true); // la musique baisse pendant l'annonce
    const u = new SpeechSynthesisUtterance(next.text);
    if (frVoice) u.voice = frVoice;
    u.lang = 'fr-FR';
    u.volume = volume;
    u.rate = 1.05;
    u.pitch = 1.0;
    u.onend = u.onerror = () => {
      lastAnySpokenAt = Date.now();
      setTimeout(processQueue, 150);
    };
    speechSynthesis.speak(u);
  }

  function bindControls() {
    const btn = document.getElementById('voiceMute');
    const vol = document.getElementById('voiceVolume');
    if (!btn) return;
    const toggle = () => {
      muted = !muted;
      btn.textContent = muted ? '🔇 Voix coupée (V)' : '🔊 Voix active (V)';
      if (muted) {
        speechSynthesis.cancel();
        if (window.Music) Music.stop();
      } else {
        if (window.Music) Music.start();
        enqueue(1, 'voice_hello', 'Commentateur vocal activé. Bonne course à tous !');
      }
    };
    btn.addEventListener('click', toggle);
    document.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'v') toggle(); });
    vol.addEventListener('input', () => { volume = vol.value / 100; });
  }
  document.addEventListener('DOMContentLoaded', bindControls);
  bindControls();

  return { say: enqueue, twitchConnected: false };
})();

window.Voice = Voice;
