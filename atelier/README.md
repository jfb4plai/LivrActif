# LivrActif Atelier

Application de bureau (Mac, puis Windows) pour l'enseignant ou l'accompagnant : transcrire un livre DAISY audio avec Handy, **ou ouvrir un EPUB et fabriquer sa voix avec Piper**, relire, exporter un livre pour un élève.

Handy est un outil de préparation de l'adulte, jamais de l'élève. Rien ne part sur Internet : ni l'audio ni le texte du livre (requêtes réseau bloquées dans l'application, politique de contenu stricte).

## Développer

```bash
cd atelier
npm install
npm run check     # tsc + tests
npm start         # construit puis ouvre l'atelier
```

Sur un dossier synchronisé par OneDrive, l'extraction d'Electron peut rester incomplète (dossier `Electron Framework` vide). Si `npm start` échoue avec « Electron failed to install correctly » ou « Library not loaded », extraire à la main depuis le cache :

```bash
ditto -x -k ~/Library/Caches/electron/*/electron-v33.4.11-darwin-arm64.zip node_modules/electron/dist
printf "Electron.app/Contents/MacOS/Electron" > node_modules/electron/path.txt
```

## Fabriquer le paquet Mac

```bash
cd atelier
npm run dist
```

Le paquet est construit hors du dossier synchronisé (par défaut `~/livractif-atelier-release/`, ou le dossier donné par `LIVRACTIF_SORTIE`) : OneDrive abîme les `.framework` pendant la construction. Résultat : `LivrActif-Atelier-<version>.dmg` (Mac Apple Silicon, arm64). Copier ensuite le `.dmg` où l'on veut le distribuer.

### Première ouverture (application non signée)

Le paquet n'est ni signé ni notarisé. Après avoir glissé l'application dans Applications : clic droit sur l'application, puis Ouvrir, puis Ouvrir dans la fenêtre d'avertissement. Cette étape n'est nécessaire qu'une fois.

## Paquet Windows

Déclaré dans `electron-builder.yml` (NSIS, x64), à construire sur le PC Windows (la construction croisée depuis un Mac demande Wine, non vérifié) : `npm install` puis `set LIVRACTIF_SORTIE=C:\\livractif-release` puis `npm run dist:win`. Emplacements de Handy sous Windows non vérifiés : l'enseignant peut choisir le fichier à la main.

## Handy

L'atelier cherche Handy à l'emplacement par défaut (Mac : image disque montée `/Volumes/Handy`, puis `/Applications`). Sinon, l'enseignant indique le chemin une fois ; il est mémorisé. Les modèles Parakeet (texte du livre) et Whisper (second avis facultatif) occupent plusieurs Go : prévoir la place.

## EPUB et voix Piper (plan 3)

- **Ouvrir un EPUB** (texte, sans DRM) : chapitres à lire choisis à l'ouverture (cases « Inclure dans la voix » ; pas de retrait partiel d'un chapitre) ; un EPUB protégé (`rights.xml`, `encryption.xml` autre que l'obscurcissement des polices) est refusé avant toute lecture. Découpage en phrases (`Intl.Segmenter('fr')` et fusions), chapitres sans texte écartés.
- **Écran Voix** : essai d'une phrase, vitesse (0,5 à 1,5), fabrication chapitre par chapitre (un processus Piper par chapitre, MP3 mono 22 050 Hz à 48 kbit/s, un fichier par chapitre dans `<projet>/audio/`), arrêt et reprise (un chapitre terminé n'est pas refait ; un chapitre interrompu l'est ; progression sauvée après chaque chapitre). Le réglage de voix (modèle, locuteur, vitesse) est mémorisé dans le projet ; s'il change alors que des chapitres sont faits, l'atelier propose de refaire tout le livre. La fabrication verrouille les étapes et les réglages de Piper.
- **Prononciation** : « mots à vérifier » proposés (chiffres romains, sigles, nombres, majuscules), dictionnaire `écrit;dit` (import CSV). Ne change que la voix, jamais le texte affiché. Toute correction du texte ou de la prononciation rend la voix du chapitre périmée ; l'export est bloqué tant qu'un chapitre est périmé.
- **Export d'un EPUB** : confirmation des droits obligatoire ; code élève et mot de passe facultatifs (mot de passe saisi deux fois).
- **Piper** est un programme extérieur (GPL), jamais embarqué : l'enseignant indique le chemin du programme et celui du modèle `.onnx` (écran Accueil, « Piper (la voix) »), mémorisés dans `reglages.json`. Installation (Mac, Python 3.12) : voir `docs/essai-piper.md` et le mode d'emploi de l'atelier. Voix par défaut : upmc Jessica (locuteur 0), licence CC BY-SA 4.0 citée dans le livre exporté.
- Aucun appel réseau : le texte et l'audio restent sur l'ordinateur.

Essai complet de bout en bout (sans interface, avec le vrai Piper) :

```bash
# depuis la racine du dépôt ; <livre.epub> = fichier non fiable, lu seulement
npx tsx tools/essai-epub.ts <livre.epub> <dossier-de-travail-hors-dépôt> --depuis 4 --chapitres 3
npx tsx tools/essai-epub.ts <livre.epub> <dossier> --mots     # liste seulement les mots à vérifier
```

Résultats et mesures : `docs/essai-epub.md`. Mode d'emploi : `public/mode-emploi-atelier.html`.

## Droits

Pour un DAISY, l'export demande un code d'élève anonyme, un mot de passe (au moins 8 caractères) et la confirmation que l'élève remplit la condition d'accès de la bibliothèque. Pour un EPUB, la confirmation devient « j'ai le droit de transformer et de partager ce livre » ; code et mot de passe sont facultatifs. L'application n'enregistre aucun diagnostic. Le mot de passe protège le fichier pendant son transfert, pas la copie importée dans LivrActif.
