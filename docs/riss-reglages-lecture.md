# Réglages de lecture — vérification RISS (2026-12-17)

Serveur RISS interrogé le 2026-12-17 (déjà en marche, port 8756). Trois sujets, huit résultats chacun. **Seuls les extraits renvoyés par la recherche ont été lus**, pas les articles entiers : chaque référence ci-dessous doit être ouverte (`get_article`) avant d'être citée dans l'application.

**Niveau de preuve : faible.** Presque toutes les références sont des mémoires de master (DUMAS). Seules Ziegler (2018, HAL) et Daspet (2016, thèse) ne sont pas des mémoires de master.

## Ce que dit le corpus

| Sujet | Référence | Ce que l'extrait permet de dire |
|---|---|---|
| Livre audio et compréhension | Roulhac de Rochebrune & Muchembled (2022), `dumas-04798798` | Étude en cas uniques, **4 participants** dyslexiques : hausse du vocabulaire et de la compréhension après 80 minutes d'écoute au total. Preuve très limitée. |
| Écoute et lecture simultanées, vitesse choisie | Hervieux (2022), `dumas-03898591` | Cite des travaux où l'élève choisit la vitesse de narration en lisant et en écoutant, avec « un effet sur la compréhension » (**sens de l'effet coupé dans l'extrait : à lire en entier**). |
| Surlignage synchronisé | Chaufournais & Koquert (2014), `hal-01842212` ; Vienet (2023), `dumas-04350539` | Décrivent le surlignage des mots lus comme aide ; ne mesurent pas son effet dans l'extrait. |
| Lecture mot à mot par synthèse vocale | Daspet (2016), `tel-01449610` | Selon l'extrait, la lecture de chaque mot à voix haute a pu **gêner** la compréhension d'élèves aux difficultés légères. Conforte le choix du design : surlignage **par phrase**, pas mot à mot. |
| Polices spécialisées | Ziegler (2018), `hal-02334227` ; Bousquet (2022), `dumas-04002152` | Polices comme OpenDyslexic : **aucune démonstration scientifique** de bénéfice dans l'extrait de Ziegler ; l'étude citée par Bousquet ne trouve pas d'amélioration de la vitesse ni de la précision. |
| Polices sans empattement | Laigneau (2018), `dumas-01942756` ; Cinier & Dumouchel (2021), `dumas-03348839` ; Patel (2023), `dumas-04218232` | Recommandations de polices sans empattement (Arial, Verdana, Tahoma). Mémoires : recommandations, pas preuves. |
| Taille des caractères | Chenouna (2021), `dumas-03282114` | Cite un travail selon lequel les enfants dyslexiques ont besoin de tailles de caractères plus grandes que les normo-lecteurs pour atteindre leur vitesse maximale (référence d'origine coupée dans l'extrait). |
| Typographie et dyslexie | Klein (2010), `dumas-01302521` | Mémoire sur l'influence de la typographie sur l'aisance de lecture d'enfants dyslexiques. Non lu. |

**Non trouvé dans les extraits :** aucune valeur chiffrée d'interligne, ni de vitesse d'écoute recommandée, ni de taille de caractères.

## Valeurs retenues pour l'application

| Réglage | Défaut | Min | Max | Pas | Statut |
|---|---|---|---|---|---|
| Taille du texte | 20 px | 16 | 40 | 2 | réel, hors corpus RISS (le minimum 16 px vient de la règle PLAI d'accessibilité) |
| Interligne | 1,6 | 1,2 | 2,4 | 0,1 | réel, hors corpus RISS |
| Vitesse d'écoute | 1,0 | 0,5 | 1,5 | 0,1 | réel, hors corpus RISS (le principe « l'élève choisit sa vitesse » s'appuie sur Hervieux 2022, à lire en entier) |
| Police par défaut | système, sans empattement | | | | RISS (mémoires) : recommandation de polices sans empattement |
| Polices au choix | système, Atkinson Hyperlegible, Lexend, OpenDyslexic | | | | **OpenDyslexic, Atkinson Hyperlegible et Lexend : proposées au choix de l'élève, sans promesse de bénéfice** (RISS ne démontre pas d'avantage des polices spécialisées) |
| Fonds | clair, crème, jaune, sombre | | | | réel, hors corpus RISS |

À dire dans l'interface : les polices spécialisées n'ont pas de bénéfice démontré ; le choix appartient à l'élève.

## Confort visuel et nystagmus (ajout du 2026-12-18)

Recherche faite par lecture directe de `riss.db` (serveur RISS injoignable). **Toutes les sources sont des mémoires de master (DUMAS) d'orthoptie : niveau de preuve faible, extraits lus seulement.**

- Barot et al. (2013), rapporté par le mémoire « Les colobomes oculaires » (2022, dumas-03999224) : dans le nystagmus infantile, la vitesse de lecture maximale peut être proche de la normale quand la taille des caractères est optimale ; la lecture est très sensible aux tailles trop petites.
- « Prise en charge orthoptique de l'albinisme » (2023, dumas-04581110) : l'orthoptiste teste 3 ou 4 tailles à partir de l'acuité de près et retient celle qui donne la meilleure vitesse ; la police Luciole est citée, sans preuve d'efficacité ; la photophobie est fréquente.
- « Impact de l'entraînement attentionnel visuo-perceptif » (2023) : l'orthoptiste règle grossissement, interlignes et espacement des lettres pour optimiser la vitesse de lecture.
- Plusieurs mémoires : la position de la tête qui amène les yeux dans la « zone de blocage » est individuelle.

| Réglage | Défaut | Min | Max | Pas | Statut |
|---|---|---|---|---|---|
| Taille du texte (max relevé) | 20 px | 16 | 72 | 2 | maximum : réel, hors corpus RISS ; l'orthoptiste choisit la taille à l'essai, le réglage reste libre |
| Espace entre les lettres | 0 em | 0 | 0,2 | 0,02 | RISS (mémoire 2023) : réglage fait par les orthoptistes ; valeurs : réel, hors corpus RISS |
| Espace entre les mots | 0 em | 0 | 0,6 | 0,05 | réel, hors corpus RISS |
| Défilement continu / par page / aucun | continu | | | | **hypothèse, hors corpus RISS** : rien dans RISS sur le défilement ; « par page » garde le texte immobile entre deux changements |
| Position de la phrase lue (haut / milieu / bas) | milieu | | | | **hypothèse, hors corpus RISS** : à valider avec un orthoptiste ou une famille concernée |
| Une phrase à la fois | non | | | | réel, hors corpus RISS (aussi utile à qui est saturé par la lecture) |
| Couleur de la phrase lue | ambre | | | | contraste texte/phrase >= 7:1 et contour/page >= 3:1, vérifiés par tests (toutes les combinaisons) |

À dire dans l'interface : aucun de ces réglages n'est présenté comme un traitement ; l'élève garde ce qui lui est confortable.

