'use strict';
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

let writeTimer = null;

function saveState(state) {
  ensureDirs();
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
  fs.renameSync(tmp, STATE_FILE);
}

function scheduleSave(getState, delay = 1500) {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try { saveState(getState()); } catch (e) { console.error('[store] save error', e.message); }
  }, delay);
}

function flushSave(getState) {
  if (writeTimer) { clearTimeout(writeTimer); writeTimer = null; }
  try { saveState(getState()); } catch (e) { console.error('[store] flush error', e.message); }
}

function loadState() {
  ensureDirs();
  try {
    if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch (e) { console.error('[store] state load failed, starting fresh:', e.message); }
  return null;
}

function loadConfig() {
  ensureDirs();
  try {
    if (fs.existsSync(CONFIG_FILE)) return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch (e) { console.error('[store] config load failed, using defaults:', e.message); }
  return null;
}

function saveConfig(cfg) {
  ensureDirs();
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 1));
  fs.renameSync(tmp, CONFIG_FILE);
}

module.exports = { saveState, scheduleSave, flushSave, loadState, loadConfig, saveConfig, DATA_DIR };
