// Recherche d'un réglage par son nom ou par l'idée qu'on s'en fait (« trop petit », « le texte bouge »).
// Le vocabulaire est écrit à la main, il se complète au fil des essais. Hors corpus RISS.

export interface EntreeReglage {
  nom: string
  /** Identifiant du contrôle dans l'interface, ou « aide-appareil » pour le panneau d'aide. */
  cible: string
  motsCles: string[]
}

export const REGLAGES_CHERCHABLES: EntreeReglage[] = [
  { nom: 'Police', cible: 'reg-police', motsCles: ['police', 'écriture', 'typographie', 'dyslexie', 'dyslexique', 'opendyslexic', 'lexend', 'atkinson', 'illisible', 'caractères'] },
  { nom: 'Taille du texte', cible: 'reg-taille', motsCles: ['taille', 'grand', 'grande', 'grossir', 'agrandir', 'agrandissement', 'gros', 'petit', 'petite', 'minuscule', 'loupe', 'zoom', 'flou', 'vue', 'voir', 'malvoyant'] },
  { nom: 'Espace entre les lignes', cible: 'reg-interligne', motsCles: ['interligne', 'lignes', 'ligne', 'aérer', 'aéré', 'serré', 'mélangent', 'sautent', 'saute', 'perds', 'verticale'] },
  { nom: 'Espace entre les lettres', cible: 'reg-lettres', motsCles: ['lettres', 'lettre', 'collées', 'serrées', 'mélangées', 'dansent', 'brouillées', 'espacement', 'écarter'] },
  { nom: 'Espace entre les mots', cible: 'reg-mots', motsCles: ['mots', 'mot', 'collés', 'séparer', 'séparés', 'espacement', 'écarter'] },
  { nom: 'Couleur de fond', cible: 'reg-fond', motsCles: ['fond', 'page', 'couleur', 'sombre', 'noir', 'clair', 'blanc', 'jaune', 'crème', 'nuit', 'lumière', 'éblouit', 'éblouissant', 'ébloui', 'contraste', 'fatigue'] },
  { nom: 'Couleur de la phrase lue', cible: 'reg-phrase', motsCles: ['surligné', 'surlignage', 'surligner', 'repérer', 'repère', 'perdre', 'ardoise', 'ambre', 'contour', 'bleu', 'vert', 'rose', 'gris', 'couleur', 'suivre', 'karaoké'] },
  { nom: 'Défilement du texte', cible: 'reg-defilement', motsCles: ['défilement', 'défiler', 'défile', 'bouge', 'bouger', 'mouvement', 'tremble', 'glisse', 'saccadé', 'fixe', 'immobile', 'page', 'yeux', 'fatigue', 'vertige', 'nausée', 'nystagmus', 'suivre'] },
  { nom: 'Position de la phrase lue', cible: 'reg-ancrage', motsCles: ['position', 'place', 'emplacement', 'haut', 'bas', 'milieu', 'centre', 'endroit', 'écran'] },
  { nom: 'Une phrase à la fois', cible: 'reg-une-phrase', motsCles: ['seule', 'seul', 'concentrer', 'concentration', 'distrait', 'distraction', 'saturé', 'saturation', 'mur de texte', 'focus', 'fatigue', 'yeux', 'simple'] },
  { nom: 'Vitesse de la voix', cible: 'vitesse', motsCles: ['vitesse', 'vite', 'rapide', 'lent', 'lente', 'lentement', 'ralentir', 'accélérer', 'accélère', 'débit', 'rythme', 'voix', 'audio'] },
  { nom: 'Aide de l’appareil', cible: 'aide-appareil', motsCles: ['aide', 'appareil', 'voiceover', 'talkback', 'narrateur', 'lecteur', 'écran', 'aveugle', 'cécité', 'malvoyant', 'accessibilité', 'raccourci', 'téléphone', 'tablette', 'gras', 'grossissement', 'loupe', 'inversion', 'inverser', 'mac', 'windows', 'android', 'iphone'] },
]

const MAX_REPONSES = 4
const MIN_LETTRES = 3
const MOTS_VIDES = new Set([
  'les', 'des', 'mes', 'mon', 'ses', 'son', 'ces', 'cette', 'une', 'aux', 'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'trop', 'tres', 'plus', 'moins', 'pas',
  'qui', 'que', 'quoi', 'est', 'sont', 'suis', 'veux', 'voudrais', 'peux', 'puis', 'comment', 'faire', 'mettre', 'changer', 'regler', 'quand', 'mais', 'donc',
  'elle', 'nous', 'vous', 'ils', 'elles', 'cela', 'comme', 'tout', 'tous', 'bien', 'aussi',
])

const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const mots = (s: string) => normaliser(s).split(/[^a-z0-9]+/).filter((m) => m.length >= MIN_LETTRES && !MOTS_VIDES.has(m))

const motsDe = new Map(REGLAGES_CHERCHABLES.map((e) => [e.cible, new Set(mots(`${e.nom} ${e.motsCles.join(' ')}`))]))

const correspond = (mot: string, jeton: string) =>
  mot === jeton || (jeton.length >= 4 && mot.startsWith(jeton)) || (mot.length >= 4 && jeton.startsWith(mot))

/** Les réglages qui répondent à la requête, du plus pertinent au moins pertinent (4 au plus). */
export function chercherReglages(requete: string): EntreeReglage[] {
  const jetons = [...new Set(mots(requete))]
  if (jetons.length === 0) return []
  return REGLAGES_CHERCHABLES
    .map((entree, ordre) => {
      const vocabulaire = [...motsDe.get(entree.cible)!]
      return { entree, ordre, score: jetons.filter((j) => vocabulaire.some((m) => correspond(m, j))).length }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.ordre - b.ordre)
    .slice(0, MAX_REPONSES)
    .map((r) => r.entree)
}
