# Essai réel : Le Passeur (2026-12-17)

Build de production servi par `vite preview` (port 4173), navigateur intégré de l'application Claude, livre converti par `tools/daisy-vers-livre.ts` (119,2 Mo, 28 chapitres, 4 084 phrases, 4 h 07 min). Aucune capture d'écran enregistrée dans le dépôt : les constats viennent de lectures de l'état de la page.

## Constaté

| Point | Résultat |
|---|---|
| Import du livre complet (119 Mo) | environ 1 s ; mémoire JavaScript utilisée : 127 Mo |
| Lecture, surlignage synchronisé | la phrase courante avance avec la voix (aria-current) |
| Vitesse 0,7 | lecteur à 0,7, hauteur conservée (preservesPitch), 3 s d'horloge = 2,11 s d'audio ; réglage mémorisé |
| Police OpenDyslexic, taille 28 px, fond sombre | appliqués immédiatement (capture visuelle faite pendant l'essai) |
| Reprise après rechargement | revient à la phrase quittée |
| Recherche « elargis » (sans accent) | 29 passages, saut à la phrase choisie |
| Surlignage vert, note, export | surlignage pointillé + pastille « Note » ; fichier texte correct |
| Hors connexion | serveur arrêté, page rechargée : bibliothèque, livre et lecture audio fonctionnent (service worker actif) |

## Défaut trouvé et corrigé
- Les titres de chapitre restaient en DM Serif Display quelle que soit la police choisie par l'élève : ils suivent maintenant la police de lecture.

## Non vérifié
- Appui long sur écran tactile (testé seulement avec des minuteurs simulés).
- Fichier d'export : le navigateur a ouvert une boîte d'enregistrement, non enregistré.
- Lecture avec écran éteint, rotation, iPhone et Android : voir la liste ci-dessous.
- Rendu des quatre motifs de soulignement : seul le vert (pointillé) a été regardé.

## Liste de contrôle iPhone et Android (à faire par Jean-François)
- [ ] Installer la PWA sur l'écran d'accueil (hors installation, Safari peut effacer les données d'un site après sept jours sans usage).
- [ ] Importer le .zip depuis l'application Fichiers.
- [ ] Écouter écran éteint.
- [ ] Faire pivoter l'appareil pendant la lecture.
- [ ] Rouvrir le livre après plusieurs jours : position et notes présentes.
- [ ] Appui long sur une phrase : le menu d'options s'ouvre sans lancer la lecture.
- [ ] Essayer les quatre couleurs de surlignage.

## Contrôles à ajouter (confort visuel, recherche d'un personnage) — à faire par Jean-François

VoiceOver (iPhone) ou TalkBack (Android) activé, écran regardé le moins possible :
- [ ] Ouvrir un livre, lancer la lecture : le lecteur d'écran ne lit pas le texte par-dessus la voix du livre.
- [ ] Atteindre « Réglages » : chaque réglage est annoncé avec son nom et son aide (couleur de la phrase lue, espaces, défilement, position, une phrase à la fois).
- [ ] « Rechercher » : les noms de la phrase en cours sont annoncés comme boutons ; en toucher un annonce « N passages trouvés ».
- [ ] Dans les résultats, « Écouter : » suivi du passage lit bien le passage, et « Revenir au passage précédent » ramène à la position quittée.
- [ ] Le texte de la phrase lue reste annoncé une seule fois (pas de doublon avec le mode « une phrase à la fois »).
Réglages :
- [ ] Défilement « par page » : le texte ne bouge pas tant que la phrase est à l'écran, et change d'un coup ensuite.
- [ ] Position « en haut » et « en bas » : la phrase lue se place bien au bord choisi, sans passer sous la barre audio.
- [ ] Taille 72 px : aucun texte coupé, boutons restent accessibles.
- [ ] Phrase lue « ardoise » sur page sombre : lisible, pas éblouissante.

## Contrôles à ajouter (recherche de réglages, aide de l'appareil)

À faire par Jean-François, sur appareil réel :
- iPhone : dans « Rechercher dans le livre », toucher le micro du clavier, dire « trop petit » : le bouton « Régler : Taille du texte » apparaît-il ? La dictée fonctionne-t-elle en français ?
- Android : même essai avec le micro du clavier.
- Aide de l'appareil (écran d'accueil et réglages) : suivre les étapes affichées pour VoiceOver (iPhone), TalkBack (Android) et vérifier que chaque nom de menu et chaque raccourci (triple clic bouton latéral ; volume haut + bas 3 s) existent vraiment sur votre appareil. Ces étapes n'ont pas été vérifiées sur appareil.
- Vocabulaire de la recherche de réglages (`src/reader/reglages-index.ts`) : noter les mots essayés qui ne trouvent rien, pour les ajouter. Vocabulaire écrit à la main, hors corpus RISS.

