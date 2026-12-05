'use strict';
// Configuration par défaut. Toute cette configuration est modifiable depuis /admin
// et persistée dans data/config.json.

const DEFAULT_CONFIG = {
  tiktok: {
    username: '',                  // nom d'utilisateur du compte qui streame (sans @)
    autoReconnect: true,
    // Statut "suit le compte" : l'API TikTok ne permet pas de vérifier rétroactivement
    // qu'un spectateur suit le compte. On connaît avec certitude uniquement les
    // personnes qui s'abonnent PENDANT le live (événement "follow") et la liste
    // manuelle de l'administrateur. Pour les autres, la règle est configurable :
    //   "allow"  -> on accepte (et on l'indique clairement dans les diagnostics)
    //   "reject" -> on refuse tant que le statut n'est pas certifié
    unverifiedFollowPolicy: 'allow',
    manualFollowers: [],           // pseudos TikTok validés manuellement par l'admin
    processGroupedLikes: true
  },

  race: {
    laps: 5,
    maxCars: 50,
    podiumMs: 10000,               // durée du podium AVANT la pause skins/vote
    pauseDurationMs: 20000,        // 20 s entre les courses
    skinChoiceWindowMs: 10000,     // 10 premières secondes : choix du skin
    countdownMs: 3000,
    tapTimeoutMs: 12000,           // sans tapotement pendant 12 s -> voiture éliminée
    startGraceMs: 20000,           // pas d'élimination pendant les 20 premières secondes de course
    newcomerGraceMs: 5000,         // délai de grâce pour un arrivant en cours de course
    secondCarLevelDivisor: 3,      // voiture 2 = niveau principal / 3 (arrondi sup., min 1)
    levelCapNormal: 50,
    levelCapDonor: 100,
    donorCoinThreshold: 50,        // cumul de pièces offertes pour dépasser le niveau 50
    minLapTimeLevel1: 15.0,        // secondes par tour au niveau 1
    minLapTimeLevel100: 10.0,      // secondes par tour au niveau 100
    minLapTimeBoost: 7.0,          // jamais plus vite que ça, même full boost
    goBoostMs: 1500,
    goBoostMultiplier: 1.35,
    goCooldownMs: 1000,            // anti-spam GO par joueur
    goMaxPerMinute: 20,
    goPerRace: 1                   // nombre de GO utilisables par joueur et par course
  },

  progression: {
    // XP nécessaire pour passer du niveau n au niveau n+1 : base + n * step
    xpBase: 40,
    xpStep: 12,
    raceXp: [500, 300, 180, 120, 80],   // places 1..5, puis participationXp
    participationXp: 40,
    questionXpReward: 150,
    cycleRaces: 30,                     // réinitialisation toutes les 30 courses
    skins: [
      { id: 1, name: 'Flamme',   unlockLevel: 1 },
      { id: 2, name: 'Océan',    unlockLevel: 1 },
      { id: 3, name: 'Forêt',    unlockLevel: 1 },
      { id: 4, name: 'Foudre',   unlockLevel: 5 },
      { id: 5, name: 'Aurore',   unlockLevel: 10 },
      { id: 6, name: 'Prisme',   unlockLevel: 50 },
      { id: 7, name: 'Légende',  unlockLevel: 100 }
    ],
    titles: [
      // Titres permanents : préfixe affiché devant le pseudo + couleur
      { id: 'boue',     label: 'BOU', prefix: 'BOU | ', color: '#8d6e63', minLevel: 1,  minRaces: 1 },
      { id: 'pierre',   label: 'PIERRE', prefix: 'PIERRE | ', color: '#9e9e9e', minLevel: 10, minRaces: 5 },
      { id: 'or',       label: 'OR', prefix: 'OR | ', color: '#ffca28', minLevel: 25, minRaces: 15 },
      { id: 'platine',  label: 'PA', prefix: 'PA | ', color: '#7de3f2', minLevel: 40, minRaces: 30 },
      { id: 'diamant',  label: 'DIA', prefix: 'DIA | ', color: '#b388ff', minLevel: 50, minRaces: 50 }
    ]
  },

  gifts: {
    // Chaque entrée : nom du cadeau TikTok (insensible à la casse) -> effet.
    // Modifiable et extensible depuis /admin. "coins" = valeur en pièces du cadeau,
    // utilisée pour le cumul permanent de dons du joueur.
    self: [
      { gift: 'rose',            coins: 1,   effect: 'level_up',        label: 'Monter d\'un niveau' },
      { gift: 'finger_heart',    coins: 5,   effect: 'big_boost',       label: 'Gros boost (10 s)' },
      { gift: 'gg',              coins: 1,   effect: 'second_car',      label: 'Deuxième voiture' },
      { gift: 'ice_cream_cone',  coins: 1,   effect: 'protection_50',   label: 'Protection 50 courses' },
      { gift: 'heart_me',        coins: 10,  effect: 'protection_100',  label: 'Protection 100 courses' },
      { gift: 'donut',           coins: 30,  effect: 'protection_500',  label: 'Protection 500 courses' },
      { gift: 'money_gun',       coins: 100, effect: 'protection_1000', label: 'Protection 1000 courses' },
      { gift: 'bird_in_the_air', coins: 5,   effect: 'shield',          label: 'Protection anti-attaque' },
      { gift: 'cap',             coins: 1,   effect: 'free_tap',        label: 'Course sans tapoter' },
      { gift: 'perfume',         coins: 1,   effect: 'queue_priority',  label: 'Priorité file d\'attente' }
    ],
    enemy: [
      { gift: 'soccer_ball',     coins: 1,  effect: 'slow_others',   label: 'Ralentir les autres (6 s)' },
      { gift: 'snowflake',       coins: 1,  effect: 'level_down',    label: 'Faire perdre un niveau' },
      { gift: 'hand_wave',       coins: 1,  effect: 'freeze_others', label: 'Immobiles 1 seconde' },
      { gift: 'cactus',          coins: 10, effect: 'add_laps_1',    label: '+1 tour pour tous' },
      { gift: 'chain',           coins: 50, effect: 'add_laps_2',    label: '+2 tours pour tous' },
      { gift: 'coral',           coins: 99, effect: 'add_laps_5',    label: '+5 tours pour tous' }
    ],
    environment: [
      { gift: 'small_sun',       coins: 1,  effect: 'weather_clear',   label: 'Ciel dégagé' },
      { gift: 'umbrella',        coins: 1,  effect: 'weather_rain',    label: 'Pluie (adhérence -)' },
      { gift: 'tornado',         coins: 50, effect: 'weather_storm',   label: 'Tempête' },
      { gift: 'sparkling_heart', coins: 1,  effect: 'grip_high',       label: 'Adhérence maximum' },
      { gift: 'bomb',            coins: 5,  effect: 'obstacle_field',  label: 'Champ d\'obstacles' }
    ],
    // Cadeau "priorité file d'attente" : équivalent d'un cadeau réel d'environ 200 likes
    queuePriorityEquivalentCoins: 5,
    effectsDurationMs: {
      big_boost: 10000, slow_others: 6000, freeze_others: 1000,
      weather_rain: 30000, weather_storm: 20000, grip_high: 30000,
      obstacle_field: 20000, shield: 30000, free_tap: 0, level_up: 0, level_down: 0,
      protection_50: 0, protection_100: 0, protection_500: 0, protection_1000: 0,
      second_car: 0, queue_priority: 0, weather_clear: 0, add_laps_1: 0, add_laps_2: 0, add_laps_5: 0
    }
  },

  items: {
    enabled: true,
    blocksPerTrack: 2,            // boîtes mystère par circuit (placées aléatoirement à chaque course)
    blockCooldownMs: 12000,       // délai minimal avant qu'une boîte redonne un objet
    lastPlaceLuckBonus: 0.25,     // chance supplémentaire de bon objet pour le dernier
    types: [
      { id: 'turbo',       label: 'Turbo',       weight: 20, durationMs: 4000, multiplier: 1.6 },
      { id: 'super_boost', label: 'Super boost', weight: 8,  durationMs: 5000, multiplier: 2.1 },
      { id: 'shield',      label: 'Bouclier',    weight: 15, durationMs: 20000 },
      { id: 'missile',     label: 'Missile',     weight: 18, durationMs: 0 },
      { id: 'banana',      label: 'Banane',      weight: 14, durationMs: 0 },
      { id: 'lightning',   label: 'Éclair',      weight: 12, durationMs: 4000, multiplier: 0.55 },
      { id: 'guard',       label: 'Protection',  weight: 13, durationMs: 15000 }
    ]
  },

  questions: {
    enabled: true,
    intervalMs: 10000,             // une question toutes les 10 s
    answerWindowMs: 10000,         // fenêtre de réponse de 10 s
    followerOnly: true
  },

  vote: {
    enabled: true,
    followerOnly: true,
    eventMapRepeatAvoid: true      // ne pas proposer deux fois de suite la même carte E
  },

  teams: {
    enabled: true,
    list: [
      { id: 'red',   name: 'Rouge',  color: '#ef5350' },
      { id: 'blue',  name: 'Bleue',  color: '#42a5f5' },
      { id: 'green', name: 'Verte',  color: '#66bb6a' }
    ]
  },

  surprises: {
    enabled: true,
    checkEveryMs: 45000,
    probability: 0.35,
    list: [
      { id: 'double_xp',      label: 'Double XP',        weight: 25, durationMs: 60000 },
      { id: 'boost_rain',     label: 'Pluie de boosts',  weight: 25, durationMs: 0 },
      { id: 'comeback',       label: 'Bonus comeback',   weight: 20, durationMs: 0 },
      { id: 'storm',          label: 'Météo : tempête',  weight: 15, durationMs: 15000 },
      { id: 'team_bonus',     label: 'Bonus collectif',  weight: 15, durationMs: 0 }
    ]
  },

  commentary: {
    enabled: true,
    volume: 1.0,
    muted: false,
    voiceHint: 'fr',               // préfixe de recherche de la voix française
    minGapMs: 1200,                // délai minimal entre deux annonces
    maxQueue: 8,
    templates: {
      race_start: 'Et c\'est parti ! Nos pilotes prennent le départ sur {track} !',
      new_player: 'Attention ! Un nouveau pilote rejoint la compétition ! Bienvenue à {name} !',
      leader_change: 'INCROYABLE ! {name} vient de prendre la première place !',
      gift: 'Un cadeau de {name} ! Merci beaucoup !',
      boost: '{name} démarre comme une fusée !',
      question: 'Nouvelle question ! {question} Répondez dans le chat !',
      question_win: 'Bravo {name}, bonne réponse !',
      eliminated: '{name} n\'a plus tapoté, sa voiture est hors course !',
      item: 'Un objet vient d\'être récupéré !',
      podium: 'Et c\'est terminé ! Félicitations à notre grand vainqueur {p1} ! Devant {p2} et {p3} !',
      surprise: 'Événement surprise : {label} !',
      go: '{name} pousse sa voiture !'
    }
  },

  banner: {
    bottomRotation: ['taps', 'go'],   // rappels alternés ; les questions ont leur propre zone prioritaire
    rotationMs: 5000,
    messages: {
      taps: 'TAPOTEZ pour booster vos voitures ! 200 tapotements = 1 boost !',
      go:  'Écrivez GO dans le chat pour pousser votre voiture !',
      join: 'Écrivez "join" dans le chat pour rejoindre la course !'
    }
  },

  joinCommand: 'join',             // commande chat pour participer
  skinCommandWindow: true,
  adminPassword: '',               // si vide, /admin n'est protégé que par l'accès local
  serverPort: 3000
};

function mergeDeep(base, over) {
  if (over === null || over === undefined) return base;
  if (Array.isArray(base) || Array.isArray(over) || typeof base !== 'object' || typeof over !== 'object') return over;
  const out = { ...base };
  for (const k of Object.keys(over)) out[k] = mergeDeep(base[k], over[k]);
  return out;
}

function buildConfig(saved) {
  return saved ? mergeDeep(DEFAULT_CONFIG, saved) : JSON.parse(JSON.stringify(DEFAULT_CONFIG));
}

module.exports = { DEFAULT_CONFIG, buildConfig, mergeDeep };
