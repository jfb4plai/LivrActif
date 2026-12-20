# Essai complet sur un EPUB : Candide (2026-12-20)

Essai sans interface : le script `tools/essai-epub.ts` enchaîne les vrais modules de l'atelier (lecture de l'EPUB, découpage, prononciation, synthèse avec le vrai Piper et le vrai encodeur MP3, export, import par le lecteur). L'interface Electron elle-même n'a pas été pilotée : seul son enchaînement l'a été. Mesures sur le Mac de Jean-François (Apple Silicon M2, 8 Go).

## Source

- Livre : *Candide, ou l'optimisme*, Voltaire (domaine public ; Project Gutenberg indique « Public domain in the USA »).
- URL : https://www.gutenberg.org/ebooks/4650 (fichier `epub.noimages`, EPUB sans images, 194 463 octets).
- Téléchargé le 2026-12-20, dans un dossier vide hors dépôt (fichier non fiable : lu seulement, jamais exécuté).
- Un premier téléchargement (numéro 19942) était en réalité la version anglaise (`dc:language` = `en`) : écarté.

## Commande

```sh
npx tsx tools/essai-epub.ts <livre.epub> <dossier-de-travail> --depuis 4 --chapitres 3
```

Piper : `~/livractif-piper/venv312/bin/piper`, voix `~/livractif-piper/voix/fr_FR-upmc-medium.onnx`, locuteur 0 (Jessica), vitesse 1, MP3 48 kbit/s.

## Résultats

| Point | Mesure |
|---|---|
| Chapitres lus / avec phrases | 34 / 34 (un fichier sans texte écarté : avertissement unique, « images, page vide ou fichier absent ») |
| Phrases (livre entier) | 1 894, environ 36 300 mots, 217 817 caractères |
| Avertissements | 1 |
| Mots à vérifier | 267 dans le livre entier, 10 dans les trois chapitres essayés |
| Chapitres synthétisés | les 3 premiers chapitres du roman (chapitres I à III, rangs 4 à 6 ; les rangs 0 à 3 sont l'en-tête de Project Gutenberg et la préface), soit 96 phrases |
| Appels à Piper | 3 (un par chapitre ; 37, 29 et 30 phrases) ; aucune phrase muette |
| Audio fabriqué | 12 min 46 s (766 s) |
| Temps de calcul | 35,7 s (Piper et encodage MP3 compris), soit **168 s par heure d'audio** (21,5 fois le temps réel) |
| Estimation du livre entier | 1 894 phrases, environ 4,2 h d'audio, environ 12 min de calcul (extrapolation proportionnelle au nombre de phrases) |
| MP3 | 1,64 + 1,35 + 1,39 Mo = 4,4 Mo pour 12 min 46 s |
| Zip exporté | **4,40 Mo sans mot de passe ; 4,40 Mo avec mot de passe** (le chiffrement ajoute environ 160 octets) |
| Validation | `validerLivre` passe sur les deux zips ; le lecteur (`lireZipLivre`) les relit : 3 chapitres, 96 phrases, 3 audios ; source `epub`, voix « upmc Jessica — voix upmc Jessica / Pierre (CC BY-SA 4.0), via Piper » ; tailles des audios du zip identiques à celles fabriquées |
| Export sans confirmation des droits | refusé (message attendu) |
| Bornes | `fin > debut` partout, croissantes ; premier `debut` = 0,0501 s (retard MP3 ajouté) ; dernière `fin` du chapitre à 10 à 24 ms de la durée du MP3 mesurée par `ffprobe` (outil de mesure seulement) |

Le temps par heure d'audio (168 s) est cohérent avec la mesure de `docs/essai-piper.md` (2,4 s par minute, soit 144 s par heure). Un portable d'enseignant plus lent peut doubler ces chiffres.

### Reprise

Scénario : synthèse de deux chapitres, arrêt demandé dès la fin du premier, relance avec le projet rendu. Première passe : 1 appel à Piper, 1 chapitre fait sur 2. Relance : 1 appel à Piper (le seul chapitre restant), 2 chapitres faits sur 2. Seuls les chapitres restants sont refaits.

### Cinq mots corrigés

Choisis parmi les premiers résultats du détecteur ; lectures plausibles écrites à la main : `1738` -> dix-sept cent trente-huit ; `1768` -> dix-sept cent soixante-huit ; `II` -> deux ; `III` -> trois ; `XI` -> onze. Appliqués par `pourLaVoix` ; le texte affiché reste intact.

### Ce que l'essai a montré sur l'EPUB lui-même

- Le fichier de Gutenberg commence par quatre « chapitres » qui ne sont pas le roman : en-tête et licence en anglais (« *** START OF THE PROJECT GUTENBERG EBOOK »), page de titre, préface de l'éditeur. Lors de l'essai, l'atelier les gardait tels quels et aucun bouton ne permettait de les retirer. **Corrigé depuis** : à l'ouverture d'un EPUB, l'écran Accueil liste les chapitres avec une case « Inclure dans la voix » (cochée par défaut) ; décocher un chapitre l'écarte avant la création du projet. Reste impossible : retirer une partie d'un chapitre.
- Les notes de bas de page sont du texte courant avec leur appel : 4 phrases sur 96 commencent par « [1] », « [2] » dans les trois chapitres. La voix les lira (retirer une partie d'un chapitre reste impossible).
- Les chiffres romains seuls d'une lettre dans un titre (« CHAPITRE I. ») ne sont pas proposés par le détecteur (règle voulue : « I » seul est trop ambigu) ; Piper les dit comme il peut. À écouter.
- Nombres à la belge (septante, nonante) : option de l'écran Voix, cochée par défaut pour un nouveau projet ; non écoutée à ce jour (aucune oreille humaine), accent de la voix de France conservé.
- Les mots anglais de l'en-tête sont signalés comme sigles (« OF », « THE », « YOU ») : faux positifs, attendus sur ce genre de texte.

## Retard du décodeur MP3 dans Chromium

Question ouverte de la tâche 1 : la constante `RETARD_MP3_S = 1105 / 22050` (50,11 ms) vaut-elle aussi pour le navigateur du lecteur ?

Méthode : MP3 produit par le vrai `encoderMp3` (22 050 Hz mono, 48 kbit/s), 2 s de silence avec une salve de bruit de 200 échantillons (graine fixe) commençant exactement à l'échantillon 11 025 (0,5 s). Servi par un serveur statique local, décodé dans le navigateur intégré à l'application Claude (Chromium 156) par `AudioContext.decodeAudioData`.

| Mesure | Échantillons | Millisecondes |
|---|---|---|
| Corrélation avec la salve d'origine | 1 105 | **50,11** |
| Premier échantillon au-dessus de 20 % ou 50 % de la crête | 1 105 | 50,11 |
| Premier échantillon au-dessus de 5 % de la crête (pré-écho de l'encodeur) | 1 010 | 45,80 |

Écart avec `RETARD_MP3_S` : 0 ms (corrélation). La constante est confirmée pour `decodeAudioData`. Non mesuré : l'élément `<audio>` (c'est lui que le lecteur utilise pour jouer), faute de moyen de lire l'échantillon exact joué ; Chromium décode les deux avec le même décodeur, mais cela reste une présomption. Safari (iPhone, iPad) n'a pas été mesuré : à confirmer à l'écoute.

## Ouvert dans le lecteur sur ordinateur

Le zip sans mot de passe a été importé dans le lecteur (build de production servi par `vite preview`, navigateur intégré) : la bibliothèque affiche « Candide, ou l'optimisme, Voltaire, 13 min d'écoute, 4,6 Mo sur cet appareil » ; le livre s'ouvre sur le titre du chapitre I, première phrase surlignée. La lecture audio, le défilement du surlignage et l'écoute n'ont pas été vérifiés (pas d'oreille).

## À écouter par Jean-François

Fichiers (hors dépôt, dans le dossier temporaire de la session ; à copier ailleurs avant un redémarrage) :

- MP3 des chapitres, avec la voix Jessica, 48 kbit/s :
  - `/private/tmp/claude-501/s/426206321416/scratchpad/essai-epub/travail/projet/audio/chapitre-001.mp3` (4 min 47 s)
  - `/private/tmp/claude-501/s/426206321416/scratchpad/essai-epub/travail/projet/audio/chapitre-002.mp3` (3 min 56 s)
  - `/private/tmp/claude-501/s/426206321416/scratchpad/essai-epub/travail/projet/audio/chapitre-003.mp3` (4 min 03 s)
- Livre exporté, sans mot de passe : `/private/tmp/claude-501/s/426206321416/scratchpad/essai-epub/travail/candide-essai.zip` (4,40 Mo).
- Livre exporté, mot de passe `essai-atelier` : `/private/tmp/claude-501/s/426206321416/scratchpad/essai-epub/travail/candide-essai-mdp.zip`.
- Repères pour la relecture : `/private/tmp/claude-501/s/426206321416/scratchpad/essai-epub/travail/livre.json` (texte et bornes de chaque phrase).

Quoi écouter :

- **Début, milieu, fin** : chapitre 1 depuis 0:00 (titre, puis ouverture du roman) ; chapitre 2 vers 1:49 (« C'en est assez, lui dit-on… ») ; chapitre 3 vers 3:50 (« Il avait déjà un peu de peau… »).
- **Décalage du surlignage** : dans le lecteur, importer le zip et écouter chapitre 1 : la phrase surlignée doit changer au moment où la voix commence la suivante, sans avance ni retard perceptible. Vérifier au début, au milieu et à la fin d'un chapitre (le décalage mesuré est constant, donc un défaut en fin de chapitre voudrait dire un autre problème).
- **Pauses** : 0,35 s entre phrases, 0,8 s entre paragraphes. Trop courtes, trop longues ? Si oui, dire les valeurs voulues : `PAUSE_PHRASE` et `PAUSE_PARAGRAPHE` (`src/core/audio-chapitre.ts`) et le test de la tâche 6 sont à modifier ensemble. Aucune valeur n'a été changée.
- **Prononciation des cinq mots** : chapitre 1, phrase « Voyez tome XXVII… année 1738… chapitre XI… » vers 2:36 (1738 et XI) ; titre du chapitre 2, 0:00 (« II ») ; titre du chapitre 3, 0:00 (« III »). Vérifier aussi le « I » de « CHAPITRE I. », que le détecteur ne propose pas.
- **Voix** : Jessica convient-elle, ou Pierre (locuteur 1) ? Pierre n'a pas été fabriqué pour cet essai (des essais de Piper existent dans `~/livractif-piper/essais/`).
- **Notes de bas de page** : les appels « [1] » sont-ils gênants à l'écoute ?

## Liste de contrôle iPhone et iPad (à faire par Jean-François)

- [ ] Envoyer `candide-essai.zip` sur l'appareil (AirDrop, Fichiers).
- [ ] Importer dans LivrActif (PWA installée sur l'écran d'accueil) : le livre apparaît, avec sa durée.
- [ ] Lire le chapitre 1 : le surlignage suit la voix (Safari décode peut-être avec un retard différent de Chromium : à vérifier à l'écoute).
- [ ] Quitter et rouvrir : reprise à la phrase quittée.
- [ ] Lecture avec l'écran éteint : l'audio continue d'un chapitre au suivant ?
- [ ] Mémoire : essayer ensuite un livre complet (environ 90 Mo pour 4 heures) ; l'appareil le garde-t-il après plusieurs jours ?
- [ ] Importer `candide-essai-mdp.zip` : la demande du mot de passe (`essai-atelier`) s'affiche.

## Non fait dans cet essai

- Écoute (aucune oreille humaine) : la qualité de la voix, des pauses (qui suivent désormais la vitesse de lecture) et de la prononciation n'est pas jugée.
- Interface graphique de l'atelier (Electron) non pilotée : l'écran Voix, la relecture et l'export à la souris restent à parcourir une fois.
- Synthèse du livre entier : trois chapitres seulement, le reste extrapolé.
- iPhone, iPad, Safari : non essayés.
- Lecture audio dans le lecteur (élément `<audio>`) : non mesurée.
