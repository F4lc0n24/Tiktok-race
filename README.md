# TikTok Race Live — Jeu de course 2D interactif pour TikTok LIVE

Jeu de course automobile arcade en 2D (vue de dessus, caméra fixe, circuit entièrement
visible) conçu pour être diffusé sur TikTok LIVE via OBS. Les spectateurs participent
directement depuis le chat TikTok : inscription, tapotements, GO, votes, skins,
cadeaux, questions, classements et progression persistante.

**Ce projet est un logiciel fonctionnel, pas une maquette.** Le moteur de jeu tourne
côté serveur (autoritaire), l'écran OBS ne fait que dessiner, et l'intégration
TikTok LIVE est réelle (`tiktok-live-connector`, WebSocket, sans clé API).

---

## Démarrage rapide

```bash
npm install
npm start
```

| URL | Rôle |
|---|---|
| `http://localhost:3000/` | Vue jeu à capturer dans OBS (source navigateur **1080 × 1920**) |
| `http://localhost:3000/admin` | Panneau administrateur (connexion TikTok, config, cadeaux, questions, simulateur, diagnostics) |
| `http://localhost:3000/health` | État du serveur (JSON) |

Port personnalisable : `PORT=8080 npm start` ou champ `serverPort` de la configuration.

### OBS
1. Source → Navigateur → URL `http://localhost:3000/`, largeur **1080**, hauteur **1920**.
2. Cocher « Contrôle l'audio via OBS » pour capter la voix du commentateur.
3. Activer la voix : cliquer le bouton en haut à droite de la page (ou touche `V`) —
   les navigateurs imposent un clic avant de parler.

---

## Connexion TikTok LIVE

Dans `/admin` → **Connexion TikTok** : saisir le nom d'utilisateur du compte qui
streame (sans `@`) puis « Connecter ». Le live doit être **en cours**.

Événements réellement traités :
- `chat` : inscription (`join`), `GO`, choix de skin (1-7), vote de circuit (A-E), réponses aux questions ;
- `like` : likes individuels par utilisateur, y compris événements groupés normalisés ;
- `gift` : cadeaux avec gestion des streaks (`repeat_end`) et valeur en pièces ;
- `follow` : certification « suit le compte » ;
- reconnexion automatique avec backoff.

### Limitation honnête : le statut « suit le compte »
L'API TikTok ne permet pas de vérifier **rétroactivement** qu'un spectateur suit le
compte. Sont certifiés avec certitude :
- les personnes dont le follow est reçu pendant le live (événement `follow`) ;
- les pseudos validés manuellement dans `/admin`.

Pour les autres, une règle est configurable (`tiktok.unverifiedFollowPolicy`) :
`allow` (accepter, comptabilisé dans les diagnostics) ou `reject` (strict).
Le panneau de diagnostics affiche toujours la vérité : nombre d'abonnés certifiés,
interactions non vérifiées acceptées, erreurs de connexion. Rien n'est présenté
comme vérifié si la vérification n'a pas pu être faite.

### Cadeaux : à mapper sur VOS cadeaux TikTok réels
Les noms de cadeaux TikTok varient (et changent selon les régions/périodes).
Les mappings par défaut (`rose`, `finger_heart`, `gg`, `ice_cream_cone`, `tornado`, …)
sont **des exemples à ajuster** dans `/admin` → **Cadeaux** : associez les noms réels
de votre live aux effets. Effets disponibles :

- **Pour soi** : `level_up`, `big_boost`, `second_car`, `protection_50/100/500/1000`, `shield`, `free_tap`, `queue_priority`
- **Ennemis** : `slow_others`, `level_down` (jamais sous le niveau 1), `freeze_others`, `add_laps_1/2/5`
- **Environnement** : `weather_clear/rain/storm`, `grip_high`, `obstacle_field`

Le cumul de pièces offertes est **permanent** ; à partir de 50 pièces, le plafond de
niveau passe de 50 à 100.

Tant qu'aucun compte TikTok n'est configuré, le jeu tourne en boucle (pauses +
courses) et le **simulateur** de `/admin` permet d'injecter chats/likes/cadeaux de
test — clairement séparés des événements réels dans les diagnostics.

---

## Règles du jeu implémentées

- **Courses de 5 tours**, vitesse dépendante du niveau (niveau 1 ≈ 15 s/tour,
  niveau 100 ≈ 10 s/tour, progression linéaire), classement calculé sur la
  **distance réelle parcourue sur le tracé** (jamais sur l'animation).
- **Jusqu'à 50 voitures** ; arrivant en cours de course = placé au stade de
  progression courant (même nombre de tours), au-delà de 50 → file d'attente.
- **Tapotements** : tranche de 200 = 1 boost automatique (excédents conservés) ;
  12 s sans tapotement en course = voiture éliminée (avec délai de grâce pour
  les arrivants, configurable) ; la file d'attente est classée par tapotements.
- **GO** : petit boost par message, anti-spam configurable (cooldown + plafond/minute).
- **Pause de 20 s entre les courses** : 10 s de choix de skin (chat `1`-`7`,
  vérification du déblocage), 10 s de vote de circuit (`A`-`E`), égalités départagées
  au hasard, carte événementielle `E` tirée au sort sans répétition consécutive.
- **7 skins** (3 gratuits, 4 par niveau 5/10/50/100), jamais perdus lors des resets ;
  choix mémorisé d'une course à l'autre.
- **Progression** : XP par résultat de course (top 5 bonusé), participation,
  questions, cadeaux configurés ; table XP configurable.
- **Reset toutes les 30 courses** : niveaux/XP/config temporaires remis à zéro,
  **sauf** skins, titres, cumul de cadeaux, protections actives et identifiants.
- **Protections 50/100/500/1000 courses**, cumulables, décomptées à chaque course
  terminée, persistées en base.
- **Deuxième voiture** (cadeau) : niveau = niveau principal ÷ 3, marquée `•2`,
  maximum 2 voitures par joueur.
- **Objets mystère** sur les circuits : turbo, super boost, bouclier, missile,
  banane (piège), éclair, protection — usage automatique, bonus de chance pour le
  dernier (comeback), paramétrable.
- **Questions automobiles** : banque préparée (aucune IA générative), une question
  toutes les 10 s avec fenêtre de réponse de 10 s, première bonne réponse gagnante,
  variantes acceptées, récompenses boost/XP, éditeur + import JSON dans `/admin`.
- **Commentateur vocal** : phrases préparées (modèles éditables), file de priorités,
  anti-répétition, voix française, volume, mute. Aucun modèle conversationnel.
- **Carrousels indépendants** : cadeaux (3 catégories × 5 s, purement visuel — les
  cadeaux sont traités à tout moment) et bandeau bas (taps/GO) ; les questions ont
  leur propre horloge et priorité visuelle, jamais retardées ni supprimées.
- **Classements** : général du cycle (8), course en cours (4), journalier (5,
  remis à zéro à 00:00 Europe/Paris avec archivage dans `data/history.jsonl` —
  l'historique n'est jamais détruit), équipes Rouge/Bleue/Verte équilibrées.
- **Titres permanents** colorés (BOU/PIERRE/OR/PA/DIA par défaut, critères et
  préfixes éditables), affichés au-dessus des voitures et dans les classements.
- **Podium animé** de fin de course + annonce vocale.
- **Événements surprise** probabilistes (double XP, pluie de boosts, comeback,
  tempête, bonus collectif), activables et configurables.

---

## Architecture

```
server.js            HTTP + WebSocket + boucle de jeu à 20 ticks/s
src/
  config.js          configuration par défaut (tout est éditable dans /admin)
  store.js           persistance JSON atomique (data/state.json, data/config.json)
  tracks.js          4 circuits classiques + 3 événementiels (spline Catmull-Rom,
                     échantillonnage en 900 points, distance cumulée, validation
                     anti-croisement)
  game.js            moteur autoritaire : voitures, tours, effets, cadeaux,
                     progression, protections, votes, questions, surprises, classements
  tiktok.js          intégration tiktok-live-connector (chat/likes/gifts/follow,
                     streaks, reconnexion)
  questions.js       banque de questions préparées + normalisation des réponses
public/
  index.html         écran OBS 1080×1920 (carrousels, circuit, bandeaux, classements)
  css/style.css      mise en page (mise à l'échelle automatique)
  js/game.js         rendu canvas (caméra fixe, décors procéduraux, effets)
  js/voice.js        commentateur vocal (Web Speech API, file de priorités)
  admin.html/js      panneau administrateur (7 onglets)
tools/simulate.js    banc de test headless du moteur (33 vérifications)
data/                créée au premier lancement : état, config, historique
```

## Tests

```bash
npm run sim
```

Couvre : inscription, démarrage de course, tours, likes/boosts, cadeaux (niveau,
protection, deuxième voiture, météo, tours supplémentaires), arrivée en cours de
course, saturation à 50 voitures + file d'attente, élimination à 12 s, choix de skin
et verrouillage, questions, reset de cycle avec protections.

## Ce qu'il reste à brancher chez vous

1. **Nom du compte TikTok** dans `/admin` (le live doit être en cours).
2. **Noms réels des cadeaux** de votre live → effets (onglet Cadeaux).
3. Éventuellement : phrase d'annonce, seuils, durées — tout est dans la config.
4. Aucune clé API n'est requise. Si TikTok durcit l'accès WebSocket un jour,
   `src/tiktok.js` est le seul fichier à adapter (les événements attendus sont
   documentés).
