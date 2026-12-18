// Réglages de lecture de l'élève. Valeurs et bornes : docs/riss-reglages-lecture.md
// (réel, hors corpus RISS, sauf mention contraire dans ce document).
export type Police = 'systeme' | 'atkinson' | 'lexend' | 'opendyslexic'
export type Fond = 'clair' | 'creme' | 'jaune' | 'sombre'
export type CouleurPhrase = 'ambre' | 'bleu' | 'vert' | 'rose' | 'gris' | 'ardoise'
export type Defilement = 'continu' | 'page' | 'aucun'
export type Ancrage = 'haut' | 'milieu' | 'bas'
export interface Reglages {
  police: Police
  taille: number
  interligne: number
  fond: Fond
  phrase: CouleurPhrase
  /** Espace supplémentaire entre les lettres, en em. */
  espLettres: number
  /** Espace supplémentaire entre les mots, en em. */
  espMots: number
  defilement: Defilement
  /** Où se place la phrase lue sur l'écran. */
  ancrage: Ancrage
  /** N'afficher que la phrase lue, au même endroit. */
  unePhrase: boolean
  vitesse: number
}
export interface Borne { min: number; max: number; pas: number }

export const REGLAGES_DEFAUT: Reglages = { police: 'systeme', taille: 20, interligne: 1.6, fond: 'clair', phrase: 'ambre', espLettres: 0, espMots: 0, defilement: 'continu', ancrage: 'milieu', unePhrase: false, vitesse: 1 }
export const LIMITES: { taille: Borne; interligne: Borne; espLettres: Borne; espMots: Borne; vitesse: Borne } = {
  taille: { min: 16, max: 72, pas: 2 },
  espLettres: { min: 0, max: 0.2, pas: 0.02 },
  espMots: { min: 0, max: 0.6, pas: 0.05 },
  interligne: { min: 1.2, max: 2.4, pas: 0.1 },
  vitesse: { min: 0.5, max: 1.5, pas: 0.1 },
}

const CLE = 'livractif.reglages'
const POLICES: Police[] = ['systeme', 'atkinson', 'lexend', 'opendyslexic']
const FONDS: Fond[] = ['clair', 'creme', 'jaune', 'sombre']
const PHRASES: CouleurPhrase[] = ['ambre', 'bleu', 'vert', 'rose', 'gris', 'ardoise']
const DEFILEMENTS: Defilement[] = ['continu', 'page', 'aucun']
const ANCRAGES: Ancrage[] = ['haut', 'milieu', 'bas']

// Phrase lue : texte et fond choisis pour un contraste >= 7:1 (vérifié par les tests, toutes combinaisons avec les fonds de page).
// Un fond pastel est parfois proche de la page (ambre sur jaune pâle) : le contour, >= 3:1 sur la page, garantit le repérage.
// « ardoise » : fond foncé et texte clair, moins éblouissant sur la page sombre.
export const COULEURS_PHRASE: Record<CouleurPhrase, { fond: string; texte: string }> = {
  ambre: { fond: '#fde68a', texte: '#1a1814' },
  bleu: { fond: '#bfdbfe', texte: '#1a1814' },
  vert: { fond: '#bbf7d0', texte: '#1a1814' },
  rose: { fond: '#fbcfe8', texte: '#1a1814' },
  gris: { fond: '#d1d5db', texte: '#1a1814' },
  ardoise: { fond: '#2f3b4a', texte: '#f2efe8' },
}

const PILES: Record<Police, string> = {
  systeme: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  atkinson: '"Atkinson Hyperlegible", system-ui, sans-serif',
  lexend: '"Lexend", system-ui, sans-serif',
  opendyslexic: '"OpenDyslexic", system-ui, sans-serif',
}
const COULEURS: Record<Fond, { fond: string; texte: string; contour: string }> = {
  clair: { fond: '#ffffff', texte: '#1a1814', contour: '#0f6e56' },
  creme: { fond: '#faf3e0', texte: '#1a1814', contour: '#0f6e56' },
  jaune: { fond: '#fff8c4', texte: '#1a1814', contour: '#0f6e56' },
  // Le vert PLAI ne ferait que 2,9:1 sur la page sombre : contour blanc.
  sombre: { fond: '#1a1814', texte: '#f2efe8', contour: '#ffffff' },
}

function borner(v: unknown, b: Borne, defaut: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return defaut
  const rabattu = Math.min(b.max, Math.max(b.min, v))
  return Math.round(rabattu * 100) / 100
}

export function chargerReglages(stockage: Pick<Storage, 'getItem'> = localStorage): Reglages {
  try {
    const brut: unknown = JSON.parse(stockage.getItem(CLE) ?? 'null')
    if (typeof brut !== 'object' || brut === null) return { ...REGLAGES_DEFAUT }
    const o = brut as Record<string, unknown>
    return {
      police: POLICES.includes(o.police as Police) ? (o.police as Police) : REGLAGES_DEFAUT.police,
      taille: borner(o.taille, LIMITES.taille, REGLAGES_DEFAUT.taille),
      interligne: borner(o.interligne, LIMITES.interligne, REGLAGES_DEFAUT.interligne),
      fond: FONDS.includes(o.fond as Fond) ? (o.fond as Fond) : REGLAGES_DEFAUT.fond,
      phrase: PHRASES.includes(o.phrase as CouleurPhrase) ? (o.phrase as CouleurPhrase) : REGLAGES_DEFAUT.phrase,
      espLettres: borner(o.espLettres, LIMITES.espLettres, REGLAGES_DEFAUT.espLettres),
      espMots: borner(o.espMots, LIMITES.espMots, REGLAGES_DEFAUT.espMots),
      defilement: DEFILEMENTS.includes(o.defilement as Defilement) ? (o.defilement as Defilement) : REGLAGES_DEFAUT.defilement,
      ancrage: ANCRAGES.includes(o.ancrage as Ancrage) ? (o.ancrage as Ancrage) : REGLAGES_DEFAUT.ancrage,
      unePhrase: o.unePhrase === true,
      vitesse: borner(o.vitesse, LIMITES.vitesse, REGLAGES_DEFAUT.vitesse),
    }
  } catch {
    return { ...REGLAGES_DEFAUT }
  }
}

export function enregistrerReglages(r: Reglages, stockage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    stockage.setItem(CLE, JSON.stringify(r))
  } catch {
    /* stockage refusé (navigation privée, plein) : les réglages valent pour cette séance seulement */
  }
}

export function variablesCss(r: Reglages): Record<string, string> {
  return {
    '--lecture-police': PILES[r.police],
    '--lecture-taille': `${r.taille}px`,
    '--lecture-interligne': String(r.interligne),
    '--lecture-fond': COULEURS[r.fond].fond,
    '--lecture-texte': COULEURS[r.fond].texte,
    '--lecture-phrase': COULEURS_PHRASE[r.phrase].fond,
    '--lecture-phrase-texte': COULEURS_PHRASE[r.phrase].texte,
    '--lecture-lettres': `${r.espLettres}em`,
    '--lecture-mots': `${r.espMots}em`,
    '--lecture-contour': COULEURS[r.fond].contour,
  }
}
