# Mesures de l'atelier (Handy et décodage)

## Décodage Web Audio (tâche 9, 2026-12-18)

Fichier : `a000006.mp3` de Firmin (8,4 Mo, 23 min 13 s), décodé par Chromium d'Electron 33 à 16 kHz.

- Durée : 1 393,267 s contre 1 393,248 s pour ffprobe, écart 0,019 s (seuil du plan : 0,05 s).
- Contenu : corrélation 0,998 avec le même extrait coupé par ffmpeg (seuil : 0,98), avec recherche d'un décalage de +/- 2 400 échantillons (amorce MP3).
- Temps de décodage : 2,0 s. Signal décodé en mémoire : 89 Mo (Float32, mono, 16 kHz). Très en dessous du seuil de décision du plan (1,5 Go pour 27 min) : pas de découpe en tranches nécessaire.
- Outil : `tools/verifier-decodage.mjs` (`atelier/node_modules/.bin/electron tools/verifier-decodage.mjs <fichier.mp3>`).
- Non mesuré : la mémoire maximale du processus Electron entier (la mesure du script est inexploitable) ; à relever à l'essai complet (tâche 17).

## Handy (tâche 2, 2026-12-18)

Handy 0.10.2 installé dans `/Applications/Handy.app` (exécutable `Contents/MacOS/handy`). Mac Apple M2, Metal.

- Les deux ids de modèles de départ existent dans le catalogue de Handy (`handy --list-models --json`) et sont téléchargés : `handy-computer/parakeet-ultra-gguf/parakeet-ultra-Q8_0.gguf` (706 Mo, 25 langues) et `handy-computer/whisper-medium-gguf/whisper-medium-Q8_0.gguf` (793 Mo, 99 langues). Ids confirmés.
- Forme de la sortie `--transcribe-file <wav> --model <id> --json` : une ligne JSON `{"audio_secs","best_ms","load_ms","model","rtf","text","transcribe_ms":[...]}` ; Handy écrit aussi des lignes de journal `[INFO]` sur la sortie. Le champ utile est `text`. `transcrireClip` lit la dernière ligne JSON : compatible, à confirmer sur un livre entier.
- Essai sur 8 s de Firmin (a000006.mp3, à 60 s) : Parakeet 1,6 s de transcription + 0,6 s de chargement (2,4 s au total) ; Whisper medium 2,4 s + 0,6 s (3,6 s au total). Le modèle est rechargé à chaque appel.
- Qualité sur cet extrait : Parakeet donne une phrase plus complète ; Whisper medium coupe la fin et écrit « Ford, Maddox, Ford » pour « Ford Madox Ford ». Un seul extrait : aucune conclusion.
- Projection non mesurée : 4 592 clips à environ 2,4 s (Parakeet) donnent environ 3 h, à environ 3,6 s (Whisper) environ 4,6 h. À remplacer par la durée réelle de l'essai complet.
- Délai par clip : 180 s provisoire ramené à 60 s (un clip long de 30 s prend environ 6 s).
