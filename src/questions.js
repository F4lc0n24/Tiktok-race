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
  { id: 48, q: 'Quelle catégorie de course utilise des voitures LMP1 / Hypercar ?', a: 'endurance', alt: ['endurance', 'course d endurance', 'course d endurance', 'wec'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 49, q: 'Quelle marque fabrique la Fiesta ?', a: 'ford', alt: ['ford'], diff: 'facile', reward: { type: 'boost' } },
  { id: 50, q: 'Quelle marque fabrique la 208 ?', a: 'peugeot', alt: ['peugeot'], diff: 'facile', reward: { type: 'boost' } },
  { id: 51, q: 'Quelle marque fabrique la C3 ?', a: 'citroen', alt: ['citroen', 'citroën'], diff: 'facile', reward: { type: 'boost' } },
  { id: 52, q: 'Quelle marque fabrique la Twingo ?', a: 'renault', alt: ['renault'], diff: 'facile', reward: { type: 'boost' } },
  { id: 53, q: 'Quelle marque fabrique la Golf GTI ?', a: 'volkswagen', alt: ['volkswagen', 'vw', 'wv'], diff: 'facile', reward: { type: 'boost' } },
  { id: 54, q: 'Quelle marque italienne fabrique la petite citadine 500 ?', a: 'fiat', alt: ['fiat'], diff: 'facile', reward: { type: 'boost' } },
  { id: 55, q: 'Quelle marque fabrique la Sandero ?', a: 'dacia', alt: ['dacia'], diff: 'facile', reward: { type: 'boost' } },
  { id: 56, q: 'Dacia appartient à quel constructeur français ?', a: 'renault', alt: ['renault', 'groupe renault'], diff: 'facile', reward: { type: 'boost' } },
  { id: 57, q: 'Quelle marque coréenne fabrique la Tucson ?', a: 'hyundai', alt: ['hyundai'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 58, q: 'Quelle marque fabrique la Prius (hybride) ?', a: 'toyota', alt: ['toyota'], diff: 'facile', reward: { type: 'boost' } },
  { id: 59, q: 'Dans quel pays est née la marque Volvo ?', a: 'suede', alt: ['suede', 'suède', 'en suede'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 60, q: 'Dans quel pays est née la marque Kia ?', a: 'coree', alt: ['coree', 'corée', 'coree du sud', 'corée du sud', 'en coree'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 61, q: 'Quelle marque possède le logo de l étoile à trois branches ?', a: 'mercedes', alt: ['mercedes', 'mercedes benz', 'mercedes-benz'], diff: 'facile', reward: { type: 'boost' } },
  { id: 62, q: 'Quelle marque japonaise possède trois losanges rouges dans son logo ?', a: 'mitsubishi', alt: ['mitsubishi'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 63, q: 'Quelle marque japonaise fabrique la Skyline ?', a: 'nissan', alt: ['nissan'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 64, q: 'Quelle marque fabrique la Supra ?', a: 'toyota', alt: ['toyota'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 65, q: 'Quelle marque est célèbre pour son moteur rotatif (RX-7, RX-8) ?', a: 'mazda', alt: ['mazda'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 66, q: 'Quel organe transmet la puissance du moteur aux roues ?', a: 'transmission', alt: ['transmission', 'la transmission'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 67, q: 'Comment appelle-t-on le radiateur qui refroidit l air du turbo ?', a: 'intercooler', alt: ['intercooler', 'inter cooler', 'échangeur'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 68, q: 'Combien de temps dure environ un arrêt au stand en F1 ?', a: '2 secondes', alt: ['2 secondes', '2s', 'deux secondes', 'environ 2 secondes', '2,5 secondes', '2 5 secondes'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 69, q: 'Quel pilote français a été champion du monde de F1 en 1985 et 1986 ?', a: 'alain prost', alt: ['alain prost', 'prost'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 70, q: 'Quelle écurie a gagné le plus de titres constructeurs en F1 ?', a: 'ferrari', alt: ['ferrari', 'scuderia ferrari'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 71, q: 'Dans quelle ville se court le Grand Prix de Monaco ?', a: 'monte carlo', alt: ['monte carlo', 'monaco', 'monte-carlo', 'monte carlo'], diff: 'facile', reward: { type: 'boost' } },
  { id: 72, q: 'Quelle marque fabrique la Veyron ?', a: 'bugatti', alt: ['bugatti'], diff: 'facile', reward: { type: 'boost' } },
  { id: 73, q: 'Quelle marque américaine fabrique la Camaro ?', a: 'chevrolet', alt: ['chevrolet', 'chevy'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 74, q: 'Quelle marque italienne fabrique la 458 Italia ?', a: 'ferrari', alt: ['ferrari', 'scuderia ferrari'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 75, q: 'Sur quel circuit se court le Grand Prix d Italie en F1 ?', a: 'monza', alt: ['monza'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 76, q: 'Quelle marque fabrique le Defender ?', a: 'land rover', alt: ['land rover', 'landrover'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 77, q: 'Quelle marque fabrique le Wrangler ?', a: 'jeep', alt: ['jeep'], diff: 'facile', reward: { type: 'boost' } },
  { id: 78, q: 'Quel organe filtre l huile du moteur ?', a: 'filtre a huile', alt: ['filtre a huile', 'filtre huile', 'le filtre a huile'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 79, q: 'Quelle marque fabrique la Boxster ?', a: 'porsche', alt: ['porsche'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 80, q: 'Quel constructeur fabrique la Chiron ?', a: 'bugatti', alt: ['bugatti'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 81, q: 'Quelle marque a inventé la ceinture de sécurité à 3 points ?', a: 'volvo', alt: ['volvo'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 82, q: 'Dans quel pays sont fabriquées les voitures Skoda ?', a: 'tchequie', alt: ['tchequie', 'république tchèque', 'republique tcheque', 'tchecoslovaquie'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 83, q: 'Quelle marque espagnole fabrique la Leon ?', a: 'seat', alt: ['seat'], diff: 'facile', reward: { type: 'boost' } },
  { id: 84, q: 'Seat appartient à quel groupe allemand ?', a: 'volkswagen', alt: ['volkswagen', 'vw', 'groupe volkswagen'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 85, q: 'Combien de portes a une berline classique ?', a: '4', alt: ['4', 'quatre', 'quatre portes'], diff: 'facile', reward: { type: 'boost' } },
  { id: 86, q: 'Quelle unité exprime la puissance d un moteur (chevaux) ?', a: 'chevaux', alt: ['chevaux', 'cheval', 'ch', 'cv', 'horsepower'], diff: 'facile', reward: { type: 'boost' } },
  { id: 87, q: 'Que signifie le sigle GT ?', a: 'grand tourisme', alt: ['grand tourisme', 'gran turismo'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 88, q: 'Quelle marque italienne possède un serpent dans son logo ?', a: 'alfa romeo', alt: ['alfa romeo', 'alfa', 'alfa-romeo'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 89, q: 'Quelle marque fabrique la Panamera ?', a: 'porsche', alt: ['porsche'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 90, q: 'Quelle marque fabrique la Leaf (voiture électrique) ?', a: 'nissan', alt: ['nissan'], diff: 'facile', reward: { type: 'boost' } },
  { id: 91, q: 'Quelle marque française fabrique la Zoe (voiture électrique) ?', a: 'renault', alt: ['renault'], diff: 'facile', reward: { type: 'boost' } },
  { id: 92, q: 'En quelle année a été créée la marque Ford ?', a: '1903', alt: ['1903', 'en 1903'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 93, q: 'En quelle année a été créée Volkswagen ?', a: '1937', alt: ['1937', 'en 1937'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 94, q: 'Qui a été champion du monde de F1 en 2023 ?', a: 'max verstappen', alt: ['max verstappen', 'verstappen'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 95, q: 'Sur quel circuit se court le Grand Prix de Belgique en F1 ?', a: 'spa', alt: ['spa', 'spa francorchamps', 'spa-francorchamps', 'francorchamps'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 96, q: 'Comment s appelle la première place obtenue en qualifications ?', a: 'pole position', alt: ['pole position', 'la pole position', 'pole'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 97, q: 'Que signifie DNF en course automobile ?', a: 'did not finish', alt: ['did not finish', 'n a pas termine', 'abandon', 'n a pas fini'], diff: 'difficile', reward: { type: 'xp' } },
  { id: 98, q: 'Quelle marque fabrique le 3008 ?', a: 'peugeot', alt: ['peugeot'], diff: 'facile', reward: { type: 'boost' } },
  { id: 99, q: 'Quelle marque fabrique le Compass ?', a: 'jeep', alt: ['jeep'], diff: 'moyen', reward: { type: 'xp' } },
  { id: 100, q: 'Quelle marque allemande fabrique la Série 3 ?', a: 'bmw', alt: ['bmw'], diff: 'facile', reward: { type: 'boost' } },
  { id: 101, q: 'Quelle marque allemande fabrique la Classe C ?', a: 'mercedes', alt: ['mercedes', 'mercedes benz', 'mercedes-benz'], diff: 'facile', reward: { type: 'boost' } },
  { id: 102, q: 'Quelle marque allemande fabrique l A3 ?', a: 'audi', alt: ['audi'], diff: 'facile', reward: { type: 'boost' } }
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
