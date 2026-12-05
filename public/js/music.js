'use strict';
/* Musique de fond rétro (chiptune) générée localement en Web Audio API :
 * boucle originale composée pour le jeu (mélodie carrée + basse triangle +
 * charley bruit blanc). Aucun fichier audio, aucune musique sous copyright.
 * Se lance avec la voix (touche V ou bouton), volume réglable, touche M. */

const Music = (() => {
  const STEP = 60 / 132 / 2;          // durée d'un pas (double-croche à 132 BPM)
  const LEAD = [                      // mélodie originale en La mineur, 32 pas
    440.00, 0, 523.25, 0, 659.25, 0, 587.33, 523.25,
    440.00, 0, 392.00, 0, 329.63, 0, 392.00, 440.00,
    349.23, 0, 440.00, 0, 523.25, 0, 440.00, 523.25,
    659.25, 587.33, 523.25, 0, 392.00, 0, 440.00, 0
  ];
  const BASS = [                      // une basse tous les 2 pas
    110.00, 110.00, 87.31, 87.31,
    130.81, 130.81, 98.00, 98.00,
    110.00, 110.00, 87.31, 87.31,
    130.81, 130.81, 98.00, 98.00
  ];

  let ctx = null, master = null, noiseBuf = null;
  let timer = null, step = 0;
  let running = false, ducked = false;
  let volume = 0.16;                  // discret : la voix passe au-dessus

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume * (ducked ? 0.3 : 1);
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function tone(type, freq, dur, vol, when) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    o.connect(g); g.connect(master);
    o.start(when); o.stop(when + dur + 0.02);
  }

  function hat(when) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = noiseBuf;
    g.gain.setValueAtTime(0.12, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
    s.connect(g); g.connect(master);
    s.start(when); s.stop(when + 0.05);
  }

  function playStep() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    const lead = LEAD[step % LEAD.length];
    if (lead) tone('square', lead, STEP * 0.9, 0.5, t);
    if (step % 2 === 0) {
      const bass = BASS[(step / 2) % BASS.length];
      if (bass) tone('triangle', bass, STEP * 1.8, 0.7, t);
    } else {
      hat(t);
    }
    step++;
  }

  function applyGain() {
    if (master) master.gain.value = volume * (ducked ? 0.3 : 1);
  }

  function start() {
    init();
    if (!ctx || running) return;
    if (ctx.state === 'suspended') ctx.resume();
    running = true;
    playStep();
    timer = setInterval(playStep, STEP * 1000);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    running = false;
  }

  function bindControls() {
    const btn = document.getElementById('musicMute');
    const vol = document.getElementById('musicVolume');
    if (btn) {
      btn.addEventListener('click', toggle);
    }
    if (vol) {
      vol.addEventListener('input', () => { volume = vol.value / 100; applyGain(); });
    }
    document.addEventListener('keydown', e => {
      if (e.key.toLowerCase() === 'm' && e.target.tagName !== 'INPUT') toggle();
    });
  }

  function toggle() {
    const btn = document.getElementById('musicMute');
    if (running) {
      stop();
      if (btn) btn.textContent = '🎵 Musique coupée (M)';
    } else {
      start();
      if (btn) btn.textContent = '🎵 Musique active (M)';
    }
  }

  document.addEventListener('DOMContentLoaded', bindControls);
  bindControls();

  return { start, stop, duck(on) { ducked = !!on; applyGain(); } };
})();

window.Music = Music;
