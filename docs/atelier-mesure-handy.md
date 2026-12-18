# Mesures de l'atelier (Handy et décodage)

## Décodage Web Audio (tâche 9, 2026-12-18)

Fichier : `a000006.mp3` de Firmin (8,4 Mo, 23 min 13 s), décodé par Chromium d'Electron 33 à 16 kHz.

- Durée : 1 393,267 s contre 1 393,248 s pour ffprobe, écart 0,019 s (seuil du plan : 0,05 s).
- Contenu : corrélation 0,998 avec le même extrait coupé par ffmpeg (seuil : 0,98), avec recherche d'un décalage de +/- 2 400 échantillons (amorce MP3).
- Temps de décodage : 2,0 s. Signal décodé en mémoire : 89 Mo (Float32, mono, 16 kHz). Très en dessous du seuil de décision du plan (1,5 Go pour 27 min) : pas de découpe en tranches nécessaire.
- Outil : `tools/verifier-decodage.mjs` (`atelier/node_modules/.bin/electron tools/verifier-decodage.mjs <fichier.mp3>`).
- Non mesuré : la mémoire maximale du processus Electron entier (la mesure du script est inexploitable) ; à relever à l'essai complet (tâche 17).

## Handy (tâche 2)

À faire : Handy n'était pas monté sur ce Mac au moment de l'exécution du plan (voir `docs/essai-firmin.md` quand il existera).
