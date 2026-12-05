'use strict';
// Définition des circuits. Chaque circuit est une boucle fermée définie par des
// points de contrôle interpolés en Catmull-Rom. Le moteur échantillonne la piste
// en ~900 points avec une distance cumulée : la progression d'une voiture est
// mesurée en mètres de tracé réel parcourus (jamais en pixels animés).

const SAMPLES = 900;

// pts : points de contrôle (espace design 1000 x 960)
// theme : palette + décors
// mods : règles spéciales (circuits événementiels)
const TRACK_DEFS = [
  {
    id: 'desert', name: 'Dunes du Soleil', classic: true, theme: 'desert',
    pts: [[500,120],[780,150],[880,330],[860,560],[700,760],[480,850],[260,790],[140,600],[130,360],[260,180]]
  },
  {
    id: 'jungle', name: 'Temple Perdu', classic: true, theme: 'jungle',
    pts: [[500,110],[720,130],[850,280],[680,360],[830,520],[780,700],[560,720],[640,860],[380,840],[240,700],[320,560],[170,470],[200,280],[360,170]]
  },
  {
    id: 'snow', name: 'Col du Fjord', classic: true, theme: 'snow',
    pts: [[500,130],[700,150],[820,300],[650,420],[820,560],[700,780],[500,860],[300,760],[380,590],[220,520],[180,330],[330,190]]
  },
  {
    id: 'city', name: 'Boucle Métro', classic: true, theme: 'city',
    pts: [[230,150],[770,150],[860,280],[690,350],[860,490],[830,720],[640,830],[460,770],[320,850],[200,700],[280,540],[170,420],[180,260]]
  },
  {
    id: 'storm', name: 'Orage Tropical', classic: false, theme: 'jungle_storm',
    mods: { weather: 'storm', weatherMs: 999999, label: 'Tempête permanente' },
    pts: [[500,120],[760,170],[840,350],[660,430],[840,600],[720,800],[500,860],[300,780],[360,590],[210,500],[230,290],[370,170]]
  },
  {
    id: 'ice', name: 'Miroir de Glace', classic: false, theme: 'ice',
    mods: { grip: 0.72, label: 'Adhérence glace' },
    pts: [[500,140],[690,170],[840,330],[820,540],[680,700],[760,830],[520,870],[330,790],[430,640],[250,570],[200,350],[340,190]]
  },
  {
    id: 'inferno', name: 'Sprint Inferno', classic: false, theme: 'volcano',
    mods: { obstacleField: true, label: 'Obstacles permanents' },
    pts: [[500,120],[740,140],[870,320],[740,470],[880,620],[720,840],[500,880],[300,800],[340,620],[190,520],[210,300],[350,160]]
  }
];

const ROAD_HALF_WIDTH = 34;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  };
}

class Track {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.classic = def.classic;
    this.theme = def.theme;
    this.mods = def.mods || null;
    this.pts = def.pts;
    this.buildSamples();
    this.placeItemBlocks();
  }

  buildSamples() {
    const n = this.pts.length;
    const samples = [];
    const per = Math.max(2, Math.round(SAMPLES / n));
    for (let i = 0; i < n; i++) {
      const p0 = this.pts[(i - 1 + n) % n], p1 = this.pts[i], p2 = this.pts[(i + 1) % n], p3 = this.pts[(i + 2) % n];
      for (let j = 0; j < per; j++) samples.push(catmullRom(p0, p1, p2, p3, j / per));
    }
    let dist = 0;
    this.samples = samples.map((s, i) => {
      const prev = samples[(i - 1 + samples.length) % samples.length];
      const dx = s.x - prev.x, dy = s.y - prev.y;
      dist += Math.hypot(dx, dy);
      return { x: s.x, y: s.y, d: dist, h: Math.atan2(dy, dx) };
    });
    this.length = dist;
    // Accès par distance : indexation directe (échantillons quasi équirépartis)
    this.step = this.length / this.samples.length;
  }

  placeItemBlocks(count = 2) {
    this.itemBlocks = [];
    const total = this.samples.length;
    const n = Math.max(0, Math.min(count | 0, 12));
    if (n === 0) return;
    // Répartition régulière + décalage aléatoire : positions différentes à chaque course
    const step = Math.floor(total / n);
    const offset = Math.floor(Math.random() * total);
    for (let i = 0; i < n; i++) {
      const idx = (offset + i * step) % total;
      const s = this.samples[idx];
      this.itemBlocks.push({ x: s.x, y: s.y, idx, cooldown: 0 });
    }
  }

  // Pose (x, y, cap) à une distance donnée du tracé, avec décalage latéral (voie)
  poseAt(d, lateral = 0) {
    const L = this.length;
    let dd = ((d % L) + L) % L;
    let idx = Math.floor(dd / this.step) % this.samples.length;
    const a = this.samples[idx];
    const b = this.samples[(idx + 1) % this.samples.length];
    const f = (dd - a.d) / (b.d - a.d || 1);
    const x = a.x + (b.x - a.x) * f;
    const y = a.y + (b.y - a.y) * f;
    // normale locale pour le décalage en voie
    const nx = Math.cos(a.h + Math.PI / 2), ny = Math.sin(a.h + Math.PI / 2);
    return { x: x + nx * lateral, y: y + ny * lateral, h: a.h };
  }

  // Point de grille de départ (2 colonnes en arrière de la ligne)
  gridPose(slot) {
    const back = 40 + Math.floor(slot / 2) * 34;
    const lateral = (slot % 2 === 0 ? -12 : 12);
    const pose = this.poseAt(this.length - (back % this.length), lateral);
    return { x: pose.x, y: pose.y, h: pose.h, back };
  }
}

const tracks = {};
for (const def of TRACK_DEFS) tracks[def.id] = new Track(def);

const classicTracks = () => Object.values(tracks).filter(t => t.classic);
const eventTracks = () => Object.values(tracks).filter(t => !t.classic);
const getTrack = id => tracks[id] || tracks.desert;

// Vérification de géométrie : détecte les croisements du tracé (usage dev/tests)
function validateGeometry() {
  const problems = [];
  for (const t of Object.values(tracks)) {
    const segs = t.samples.length;
    for (let i = 0; i < segs; i += 4) {
      const a1 = t.samples[i], a2 = t.samples[(i + 4) % segs];
      for (let j = i + 10; j < segs; j += 4) {
        if ((i === 0) && j >= segs - 4) continue;
        const b1 = t.samples[j], b2 = t.samples[(j + 4) % segs];
        if (segmentsIntersect(a1, a2, b1, b2)) { problems.push(`${t.id}: croisement vers sample ${i}/${j}`); i = segs; break; }
      }
    }
  }
  return problems;
}

function segmentsIntersect(a1, a2, b1, b2) {
  const d = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / d;
  const u = ((b1.x - a1.x) * (a2.y - a1.y) - (b1.y - a1.y) * (a2.x - a1.x)) / d;
  return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
}

module.exports = { tracks, classicTracks, eventTracks, getTrack, validateGeometry, ROAD_HALF_WIDTH };
