# Essai sur Firmin (tâche 17)

Statut au 2026-12-18 : **partiel**. Handy n'était pas monté sur ce Mac (`/Volumes/Handy` absent) : les étapes qui lancent Handy (passes Parakeet et Whisper, arrêt brutal, relecture, remplacer partout, export réel, import dans LivrActif) restent à faire. Ce qui est vérifié est séparé de ce qui ne l'est pas.

## Vérifié

- Paquet Mac : `npm run dist` produit `LivrActif-Atelier-0.1.0.dmg` (98,7 Mo, arm64, non signé) dans `~/livractif-atelier-release/`. Le paquet construit dans le dossier OneDrive était inutilisable (`Library not loaded: Electron Framework`) : construire hors OneDrive (voir README).
- L'application empaquetée démarre (processus principal + 3 processus enfants) et, au repos, n'a **aucune** connexion réseau (`lsof -i -a -p` sur les 4 processus : vide). Non vérifié : pendant la transcription de 50 clips.
- Décodage MP3 réel : voir `docs/atelier-mesure-handy.md`.
- Export protégé : aller-retour automatisé (atelier produit, lecteur ouvre) couvert par les tests (`exporter.test.ts`, `import-zip.test.ts`).

## À faire quand Handy est monté

1. Tâche 2 : mesurer Handy sur 20 clips de Firmin ; confirmer les ids de modèles et la forme JSON ; fixer le délai (180 s provisoire) ; projeter la durée d'une passe complète (4 592 clips).
2. Contrôle réseau pendant 50 clips : `lsof -i -a -p <pid>` sur chaque processus de l'atelier.
3. Passe Parakeet entière, passe Whisper entière : durées réelles (projection à comparer).
4. `kill -9` du processus principal au milieu d'une passe, relancer, reprendre : aucune phrase refaite, aucune perdue.
5. Relire un chapitre court (« Annonce » ou « 4e de couverture ») : noter le temps réellement passé.
6. « Remplacer partout » sur un nom mal écrit (ex. Fermin / Firmin).
7. Exporter avec le code `E01` et un mot de passe d'essai ; noter la taille du `.zip`.
8. Importer dans LivrActif (navigateur), saisir le mot de passe, lire de la phrase 1 à une phrase de la fin : bandeau « phrases non relues », surlignage synchronisé avec la voix, lisibilité des paragraphes (si une phrase par ligne est illisible ou si le texte est un bloc, ajuster l'heuristique et le noter).
9. Mémoire maximale du processus Electron pendant le décodage du plus gros fichier.

À consigner ici : durée de chaque passe, nombre de phrases par signal (vide, erreur, divergence, court), taille du `.zip`, mémoire maximale, défauts trouvés.

## Liste de contrôle pour le HP (Windows)

- [ ] Installer Handy ; noter où il s'installe (l'atelier propose `%LOCALAPPDATA%\Handy\handy.exe` puis `%ProgramFiles%\Handy\handy.exe`, non vérifiés).
- [ ] `npm install` puis `npm run check` dans `atelier/`.
- [ ] `set LIVRACTIF_SORTIE=C:\livractif-release` puis `npm run dist:win` ; installer le `.exe`.
- [ ] Ouvrir Firmin, transcrire 50 clips, vérifier qu'aucune connexion sortante n'a lieu.
- [ ] Noter ce qui diffère du Mac.

## Résultats de l'essai complet sans interface (2026-12-18, Mac M2)

- Passe Parakeet : 4 592 clips en 3 837 s (64 min), 16 erreurs (délai Handy de 60 s dépassé), mémoire max 503 Mo (script seul).
- Passe Whisper medium : 4 592 clips en 10 749 s (2 h 59), 0 erreur, mémoire max 501 Mo.
- Reprise après `kill -9` à 192 clips : aucune ligne tronquée, aucun doublon.
- Bilan : 4 592 phrases ; signaux : vide 20, erreur 16, divergence 1 102, un moteur vide 23, court 938.
- Export `E01` protégé : 127,5 Mo.
- Réseau : aucune connexion relevée par `lsof` (mesure peu fiable : un processus Handy par clip).
- Non fait : import du .zip dans LivrActif et lecture phrase 1 à fin ; relecture humaine ; fenêtre Electron jamais vue.
