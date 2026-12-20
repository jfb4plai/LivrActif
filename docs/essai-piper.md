# Essai de Piper et de l'encodage MP3

Mesures du 2026-12-20 sur le Mac de Jean-François (macOS, Apple Silicon M2, 8 Go). Elles alimentent les tâches 5, 6 et 7 du plan 3. Script : `tools/essai-piper.ts`. Texte d'essai : `essai-voix-piper/passage.txt`, découpé en 22 phrases.

## 1. Installation et ligne de commande

### Ce qui est actuel

- Le dépôt d'origine `rhasspy/piper` est archivé ; le développement continue dans `OHF-Voice/piper1-gpl` (Open Home Foundation). Son README demande des mainteneurs.
- Version installée : `piper-tts 1.9.2` (wheel `cp39-abi3-macosx_11_0_arm64`, date de la roue : 15 décembre 2026).
- Piège rencontré : Python 3.15 (celui du Mac) n'a pas de roue `onnxruntime` ; l'installation échoue (`ResolutionImpossible`). Solution isolée : `uv` (installé dans un venv) a téléchargé un Python 3.12 dans `~/livractif-piper/python`. Rien n'est installé hors de `~/livractif-piper` (le lien `~/.local/bin/python3.12` créé par `uv` a été retiré).
- Dossier : `~/livractif-piper` (hors OneDrive, hors dépôt, environ 500 Mo dont 77 Mo de voix, le reste = Python 3.12, onnxruntime, cache `uv`).

### Commandes exactes

```sh
# installation (une fois)
python3 -m venv ~/livractif-piper/venv && ~/livractif-piper/venv/bin/pip install uv
export UV_PYTHON_INSTALL_DIR=~/livractif-piper/python UV_CACHE_DIR=~/livractif-piper/uvcache
~/livractif-piper/venv/bin/uv python install 3.12
~/livractif-piper/venv/bin/uv venv --python 3.12 ~/livractif-piper/venv312
~/livractif-piper/venv/bin/uv pip install --python ~/livractif-piper/venv312/bin/python piper-tts
~/livractif-piper/venv312/bin/python -m piper.download_voices --data-dir ~/livractif-piper/voix fr_FR-upmc-medium

# synthèse d'une phrase (utilisée par l'essai)
~/livractif-piper/venv312/bin/python -m piper -m ~/livractif-piper/voix/fr_FR-upmc-medium.onnx -s 0 -i phrase.txt -f phrase.wav
# -s 0 = Jessica, -s 1 = Pierre (un seul modèle, deux locuteurs)
```

Options utiles (`--help`) : `--length-scale` (vitesse ; 1.0 par défaut, plus grand = plus lent), `--sentence-silence` (secondes de silence après chaque phrase), `--noise-scale`, `--noise-w-scale`, `--volume`, `--no-normalize`, `-d <dossier>` (un WAV par ligne d'entrée), `--output-raw` (PCM brut sur stdout), `-c` (config, déduite par défaut du `.onnx.json` voisin).

### Valeurs relevées

- Voix : `fr_FR-upmc-medium`, fichier `.onnx` de 77 Mo ; **deux locuteurs dans le même modèle** : `jessica` = 0, `pierre` = 1. Pas de voix belge.
- **Fréquence d'échantillonnage : 22 050 Hz**, WAV 16 bits mono. Réglages par défaut : `noise_scale 0.5`, `length_scale 1.0`, `noise_w 0.333`.
- La synthèse n'est **pas déterministe** : deux exécutions de la même phrase diffèrent de quelques dizaines de ms (silence initial 248 ms puis 260 ms sur la phrase 10 ; durées totales 71,16 s et 71,20 s). Ne jamais recalculer `debut`/`fin` à partir d'une nouvelle synthèse : les prendre des clips réellement assemblés.

### Temps de calcul (voix Jessica, 71 s d'audio, 22 phrases)

| Mode | Temps | Par minute d'audio |
|---|---|---|
| Un processus Piper par phrase (`-i phrase.txt -f x.wav`) | 14,5 s (0,66 s par appel) | 12,2 s |
| **Un processus pour toutes les phrases** (`-i lot.txt -d dossier`, une phrase par ligne) | 2,8 s | **2,4 s** (environ 25 fois le temps réel) |

Le chargement du modèle domine : le brief du plan (« une phrase = un appel à Piper ») coûte cinq fois plus que le mode par lot. **Recommandation pour la tâche 5 : un processus par chapitre** (une phrase par ligne, `-d`), avec ces comportements relevés :

- une ligne vide ne produit **aucun fichier** (le nombre de fichiers diminue, l'ordre ne se déduit plus du rang : n'envoyer que des lignes non vides et suivre l'ordre alphabétique des noms, qui sont des horodatages croissants) ;
- `—` produit un WAV vide de 44 octets (en-tête seul) : à traiter comme silence ;
- `***` et un emoji sont **prononcés** (WAV de 2 s environ) : ne jamais les envoyer, leur donner un silence de 0,3 s dans le code (tâche 7).

Estimation d'un roman de 80 000 mots (environ 8 h d'audio) : environ 20 min en mode par lot, environ 1 h 40 en un processus par phrase. Mesure sur ce Mac uniquement ; un portable d'enseignant plus lent peut doubler ces chiffres.

## 2. Encodage MP3 par lamejs

`npm install --no-save lamejs` (version 1.2.1, licence LGPL-3.0). Ajout à `package.json` : tâche 6.

- **Piège** : le point d'entrée npm (`main: src/js/index.js`) plante (`ReferenceError: MPEGMode is not defined`). Le bundle `lamejs/lame.all.js` fonctionne, mais il définit une fonction globale `lamejs` sans l'exporter ; l'essai l'évalue avec `new Function(source + '; return lamejs')`. La tâche 6 doit prévoir le même contournement (import `?raw` du bundle sous Vite, ou copie du fichier dans `src/`).
- **22 050 Hz est accepté** (MPEG-2 couche III, trames de 576 échantillons). Constaté par `ffprobe` : `mp3, 22050 Hz, 1 canal, 48000 b/s`. 48 et 64 kbit/s sont des débits valides à cette fréquence. Pas de rééchantillonnage nécessaire.
- Débit constant ; `Mp3Encoder(1, 22050, 48)`, blocs de 1152 échantillons.
- Vitesse d'encodage : 0,7 à 0,8 s pour 79 s d'audio (environ 100 fois le temps réel). Négligeable devant Piper.

### Poids

Octets par heure d'audio assemblé (pauses comprises ; en débit constant le silence pèse autant que la voix) :

| Débit | Poids par heure | Roman de 8 h |
|---|---|---|
| 48 kbit/s | **21,6 Mo** | environ 173 Mo |
| 64 kbit/s | 28,8 Mo | environ 230 Mo |

### Décalage mesuré (22 phrases, pauses de 0,35 s, 2 voix, 2 débits)

Méthode : les clips Piper sont concaténés avec 0,35 s de silence (7 717 échantillons) ; l'instant calculé de la phrase n est la somme des échantillons précédents. Le MP3 est ré-décodé par ffmpeg (outil de mesure, jamais une dépendance) à 22 050 Hz, puis comparé au signal de départ de deux façons : corrélation croisée sur 1 s à partir du début des phrases 1, 10 et 20 (précise), et début d'énergie (seuil 2 % de la crête, fenêtres de 2 ms).

| Mesure | 48 kbit/s | 64 kbit/s |
|---|---|---|
| Décalage par corrélation, phrases 1, 10, 20 (Jessica et Pierre) | **+50,11 ms** partout | **+50,11 ms** partout |
| Décalage par énergie, phrase 10 | +51,9 ms | +51,9 ms |
| Décalage par énergie, phrase 20 | +49,9 à +51,9 ms | +49,9 à +57,9 ms |
| Durée décodée moins durée d'origine | +59 à +73 ms (fin de fichier) | idem |

- Le décalage est **constant** : 1 105 échantillons = 576 (retard de l'encodeur) + 529 (retard du décodeur) = 50,11 ms à 22 050 Hz. Il ne dérive pas entre la phrase 1 et la phrase 20 : une correction fixe est possible. Les 2 à 8 ms d'écart du début d'énergie viennent du bruit de quantification du MP3, pas du retard.
- Sens : l'audio décodé arrive 50 ms **après** l'instant calculé. Sans correction, l'écart (50,1 ms) atteint tout juste la tolérance visée de 50 ms. **Correction proposée pour la tâche 7** : `debut = échantillons / 22 050 + 0,0501` et `fin` de même, constante nommée `RETARD_MP3_S = 1105 / 22050`. Le début de la phrase 1 tombe alors à 0,0501 s et non à 0.
- Limite : mesuré avec le décodeur de ffmpeg. lamejs n'écrit pas d'en-tête LAME/Xing, donc aucun décodeur ne sait retrancher le retard ; le lecteur Electron (Chromium) devrait se comporter pareil, **à vérifier au lecteur** en tâche 7 (même test, `AudioContext.decodeAudioData` ou `<audio>.currentTime`).
- Le silence initial propre à Piper (environ 250 à 280 ms avant la première lettre de chaque phrase) est du temps de clip normal : `debut` marque le début du clip, pas le premier son. Ne pas le tronquer sans le dire.

## 3. À écouter (choix de Jean-François)

Étape reportée à Jean-François (impossible à faire sans oreille humaine). Fichiers prêts, hors dépôt, dans `~/livractif-piper/essais/` :

- Voix, 48 kbit/s : `jessica-48.mp3` et `pierre-48.mp3`.
- Débit, Jessica : `jessica-48.mp3` contre `jessica-64.mp3` (idem Pierre : `pierre-48.mp3`, `pierre-64.mp3`).
- Anciens essais de référence : `essai-voix-piper/upmc-jessica.mp3`, `upmc-pierre.mp3`, `siwis.mp3`.
- Aussi sous `essais/` : `*-reference.wav` (signal avant encodage), `*-rapport.json`, `*-log.txt` et un WAV par phrase.

Questions : Jessica ou Pierre ? 48 ou 64 kbit/s (en cas de doute, 48 : 21,6 Mo par heure) ? Les pauses de 0,35 s sont-elles bien ?

**Défaut provisoire : upmc Jessica, 48 kbit/s.** À remplacer par le choix de Jean-François.

## 4. Licences

À relire par un humain avant toute diffusion ; ce n'est pas un avis juridique.

### Programme

- Piper (`OHF-Voice/piper1-gpl`, paquet `piper-tts` 1.9.2) : **GNU GPL version 3 ou ultérieure** (métadonnées du paquet : `License: GPL-3.0-or-later`; fichier `COPYING` : « GNU GENERAL PUBLIC LICENSE, Version 3, 29 June 2007 »). Le dépôt d'origine `rhasspy/piper` était sous MIT mais est archivé ; la version maintenue est GPL. Il embarque espeak-ng (phonémisation), lui aussi sous GPL.
- Liens : https://github.com/OHF-Voice/piper1-gpl/blob/main/COPYING, https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md.
- **Conséquence : l'atelier n'embarque pas Piper** (décision 8 du plan) : il lance un programme extérieur dont l'enseignant indique le chemin ; aucun code ni binaire de Piper dans le dépôt ni dans l'installateur. Un programme GPL lancé en processus séparé par une application non GPL ne l'oblige pas, mais le distribuer avec l'atelier créerait l'obligation de fournir ses sources. Le dépôt LivrActif n'embarque rien de Piper.

### Voix `upmc` (Jessica et Pierre)

- Fiche du modèle : https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/upmc/medium/MODEL_CARD. Ligne `License` : `http://creativecommons.org/licenses/by-sa/4.0/` (Creative Commons Attribution - ShareAlike 4.0 International). Jeux de données : https://github.com/marytts/upmc-jessica-data et https://github.com/marytts/upmc-pierre-data, tous deux annoncés « licensed under a Creative Commons Attribution-ShareAlike 4.0 International License ».
- Entraînement : affinage du modèle anglais `hifi_tts_92` (voix de Cori Samuel, Hi-Fi TTS) ; la fiche précise que sa ligne `License` ne vaut que pour le jeu de données de cette voix, pas pour celui du modèle de départ (non relevé ici). Dépôt `rhasspy/piper-voices` : licence MIT pour le dépôt.
- Le projet Piper ne donne aucune licence sur les modèles et déclare ne prendre aucune position sur la question de savoir si un modèle est une œuvre dérivée de son corpus, ni sur l'audio produit (`docs/LICENSING.md`).
- Conséquences à trancher par Jean-François : (1) CC BY-SA impose l'attribution : citer « voix upmc Jessica / Pierre (CC BY-SA 4.0), via Piper » dans le livre préparé (`source.voix`) ou l'écran « À propos ». (2) Le partage dans les mêmes conditions vise les adaptations du jeu de données ; son effet sur l'audio produit est ouvert. À ne pas présenter comme réglé. Pour des livres donnés à des élèves d'un pôle d'enseignement (usage non commercial), le risque paraît faible, mais c'est une appréciation, pas une vérification juridique.
- Piper liste dans `docs/COMMERCIAL_USE.md` les voix dont toute la chaîne de données autorise l'usage commercial ; `upmc` n'a pas été cherchée dans cette liste.

## 5. Ce que les tâches suivantes doivent reprendre

- Tâche 5 : commande ci-dessus, un processus par chapitre en mode `-d`, lignes non vides, 22 050 Hz, `--length-scale` pour la vitesse, tri par nom pour l'ordre ; phrases muettes (`—`, `***`, emoji, ligne vide) jamais envoyées.
- Tâche 6 : lamejs 1.2.1 via `lame.all.js`, `Mp3Encoder(1, 22050, 48)`, blocs de 1 152 échantillons, 21,6 Mo par heure.
- Tâche 7 : `RETARD_MP3_S = 1105 / 22050` (50,1 ms) ajouté à `debut` et `fin`; vérifier avec le décodeur du lecteur.
