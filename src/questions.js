'use strict';
// Banque de questions préparées à l'avance (aucune IA générative pendant le live).
// Chaque question : énoncé, réponse correcte, variantes acceptées, difficulté,
// récompense (xp / boost), phrase vocale dédiée (facultative).
// Éditable, activable/désactivable et importable depuis /admin.

const QUESTIONS = [
  { id: 1,  q: 'Quelle marque possède un cheval cabré dans son logo ?', a: 'ferrari', alt: ['ferrari', 'scuderia ferrari'], diff: 'facile', reward: { type: 'boost' },        speech: 'Quelle marque possède un cheval cabré dans son logo ?' },
  { id: 2,  q: 'Quelle marque fabrique la Mustang ?', a: 'ford', alt: ['ford', 'ford motor'], diff: 'facile', reward: { type: 'boost' },        speech: 'Quelle marque fabrique la Mustang ?' },
  { id: 3,  q: 'Quelle marque possède le logo aux quatre anneaux ?', a: 'audi', alt: ['audi'], diff: 'facile', reward: { type: 'boost' },        speech: 'Quelle marque possède le logo aux quatre anneaux ?' },
  { id: 4,  q: 'Quel constructeur fabrique la GT-R ?', a: 'nissan', alt: ['nissan'], diff: 'facile', reward: { type: 'boost' },        speech: 'Quel constructeur fabrique la GT-R ?' },
  { id: 5,  q: 'Que signifie ABS ?', a: 'antiblockiersystem', alt: ['antiblockiersystem', 'anti-blocage des roues', 'systeme antiblocage de freinage', 'systeme anti-blocage', 'anti blocage des roues', 'freinage antiblocage', 'antiblocage'], diff: 'moyen', reward: { type: 'xp' },        speech: 'Que signifie A-B-S ?' },
  { id: 6,  q: 'Quelle marque possède le taureau dans son logo ?', a: 'lamborghini', alt: ['lamborghini', 'lamborgini'], diff: 'facile', reward: { type: 'boost' },        speech: 'Quelle marque possède le taureau dans son logo ?' },
  { id: 7,  q: 'Quel constructeur est surnommé "aux chevrons" ?', a: 'citroen', alt: ['citroen', 'citroën'], diff: 'facile', reward: { type: 'boost' } },
  { id: 8,  q: 'Quelle marque produit la 911 ?', a: 'porsche', alt: ['porsche'], diff: 'facile', reward: { type: 'boost' } },
  { id: 9,  q: 'Quel pays a vu naître Enzo Ferrari ?', a: 'italie', alt: ['italie', 'italy', 'en italie'], diff: 'facile', reward: { type: 'boost' } },
  { id: 10, q: 'Combien de roues a une Formule 1 ( pneus seuls ) ?', a: '4', alt: ['4', 'quatre', 'quatre pneus'], diff: 'facile', reward: { type: 'boost' } },
  { id: 11, q: 'Quelle est la marque au losange ?', a: 'renault', alt: ['renault'], diff: 'facile', reward: { type: 'boost' } },
  { id: 13, q: 'Quelle marque fabrique la Golf ?', a: 'volkswagen', alt: ['volkswagen', 'vw', 'wv'], diff: 'facile', reward: { type: 'boost' } },
  { id: 14, q: 'Quel constructeur a inventé la production à la chaîne (moderne) ?', a: 'ford', alt: ['ford', 'henry ford'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 15, q: 'Quelle marque utilise un trident dans son logo ?', a: 'maserati', alt: ['maserati'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 16, q: 'Quel pilote a 7 titres de champion du monde de F1 (2019) ?', a: 'lewis hamilton', alt: ['lewis hamilton', 'hamilton'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 17, q: 'Quelle est la vitesse maximale officielle d\'une F1 actuelle (environ) ?', a: '370 kmh', alt: ['370', '370 km/h', 'environ 370 km/h', '360', '380'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 18, q: 'Quelle marque fabrique la Corolla ?', a: 'toyota', alt: ['toyota'], diff: 'facile', reward: { type: 'boost' } },
  { id: 19, q: 'Quel organe d\'une voiture transforme l\'essence en mouvement ?', a: 'moteur', alt: ['moteur', 'le moteur', 'moteur thermique'], diff: 'facile', reward: { type: 'boost' } },
  { id: 20, q: 'Combien de cylindres possède un V8 ?', a: '8', alt: ['8', 'huit'], diff: 'facile', reward: { type: 'boost' } },
  { id: 21, q: 'Quelle marque coréenne fabrique la Ceed ?', a: 'kia', alt: ['kia'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 22, q: 'Quelle marque fabrique la Civic ?', a: 'honda', alt: ['honda'], diff: 'facile', reward: { type: 'boost' } },
  { id: 23, q: 'Que signifie SUV ?', a: 'sport utility vehicle', alt: ['sport utility vehicle', 'sports utility vehicle', 'vehicule sport utilitaire', 'sport utilitaire vehicule'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 24, q: 'Quelle équipe F1 est basée à Maranello ?', a: 'ferrari', alt: ['ferrari', 'scuderia ferrari'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 25, q: 'Quelle marque possède le logo "aux trois pointes" ?', a: 'mercedes', alt: ['mercedes', 'mercedes-benz', 'mercedes benz'], diff: 'facile', reward: { type: 'boost' } },
  { id: 26, q: 'Quel carburant remplace le plomb dans les voitures modernes ?', a: 'sans plomb', alt: ['sans plomb', 'essence sans plomb', 'sans-plomb'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 27, q: 'Quelle marque française fabrique la Clio ?', a: 'renault', alt: ['renault'], diff: 'facile', reward: { type: 'boost' } },
  { id: 28, q: 'En quelle année a eu lieu le premier Grand Prix de Formule 1 (championnat officiel) ?', a: '1950', alt: ['1950'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 29, q: 'Quelle marque fabrique la Miata / MX-5 ?', a: 'mazda', alt: ['mazda'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 30, q: 'Comment appelle-t-on la pièce qui refroidit le moteur ?', a: 'radiateur', alt: ['radiateur', 'le radiateur'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 31, q: 'Quelle marque fabrique la Model S ?', a: 'tesla', alt: ['tesla'], diff: 'facile', reward: { type: 'boost' } },
  { id: 32, q: 'Quel constructeur produit la Huracán ?', a: 'lamborghini', alt: ['lamborghini', 'lamborgini'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 34, q: 'Quelle marque a créé la Beetle / Coccinelle ?', a: 'volkswagen', alt: ['volkswagen', 'vw', 'wv'], diff: 'facile', reward: { type: 'boost' } },
  { id: 35, q: 'Quelle marque détient Bugatti depuis 1998 ?', a: 'volkswagen', alt: ['volkswagen', 'vw', 'groupe volkswagen'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 36, q: 'Que mesure un compteur kilométrique ?', a: 'distance', alt: ['distance', 'la distance', 'km parcourus', 'les kilometres parcourus', 'kilometres'], diff: 'facile', reward: { type: 'boost' } },
  { id: 37, q: 'Quelle marque fabrique la Supra ?', a: 'toyota', alt: ['toyota'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 38, q: 'Quel est le nom du circuit de F1 de Monaco ?', a: 'circuit de monaco', alt: ['monaco', 'circuit de monaco', 'monte carlo', 'circuit monte carlo'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 39, q: 'Quelle marque allemande fabrique la M3 ?', a: 'bmw', alt: ['bmw'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 40, q: 'Comment s\'appelle l\'aire de ravitaillement en F1 ?', a: 'paddock', alt: ['paddock', 'stand', 'stands', 'les stands'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 41, q: 'Quelle marque fabrique la Chiron ?', a: 'bugatti', alt: ['bugatti'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 42, q: 'Quel est l\'organe qui transmet la rotation du moteur aux roues ?', a: 'transmission', alt: ['transmission', 'boite de vitesses', 'la transmission', 'cardan', 'differentiel'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 43, q: 'Quel pilote brésilien était surnommé "le Magicien" ?', a: 'ayrton senna', alt: ['senna', 'ayrton senna'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 44, q: 'Quelle marque fabrique la Pallade / 208 ?', a: 'peugeot', alt: ['peugeot'], diff: 'facile', reward: { type: 'boost' } },
  { id: 45, q: 'Dans quelle ville se trouve le constructeur Pagani ?', a: 'italie', alt: ['italie', 'modena', 'san cesario sul panaro', 'en italie'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 46, q: 'Que veut dire "turbo" sur une voiture ?', a: 'turbocompresseur', alt: ['turbocompresseur', 'turbo', 'compresseur'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 47, q: 'Quelle marque fabrique la Yaris ?', a: 'toyota', alt: ['toyota'], diff: 'facile', reward: { type: 'boost' } },
  { id: 48, q: 'Quelle catégorie de course utilise des voitures LMP1 / Hypercar ?', a: 'endurance', alt: ['endurance', 'course d endurance', 'course d endurance', 'wec'], diff: 'difficile', reward: { type: 'xp' } }
];

function normalize(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Vérifie si un message chat est une réponse correcte (variantes incluses)
function isCorrect(question, message) {
  const m = normalize(message);
  if (!m) return false;
  const accepted = [question.a, ...(question.alt || [])].map(normalize).filter(Boolean);
  return accepted.some(ans => m === ans || (ans.length > 3 && m.includes(ans)));
}

module.exports = { QUESTIONS, isCorrect, normalize };
