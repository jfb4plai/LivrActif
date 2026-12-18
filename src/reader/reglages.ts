// Réglages de lecture de l'élève. Valeurs et bornes : docs/riss-reglages-lecture.md
// (réel, hors corpus RISS, sauf mention contraire dans ce document).
export type Police = 'systeme' | 'atkinson' | 'lexend' | 'opendyslexic'
export type Fond = 'clair' | 'creme' | 'jaune' | 'sombre'
export type CouleurPhrase = 'ambre' | 'bleu' | 'vert' | 'rose' | 'gris'
export interface Reglages { police: Police; taille: number; interligne: number; fond: Fond; phrase: CouleurPhrase; vitesse: number }
export interface Borne { min: number; max: number; pas: number }

export const REGLAGES_DEFAUT: Reglages = { police: 'systeme', taille: 20, interligne: 1.6, fond: 'clair', phrase: 'ambre', vitesse: 1 }
export const LIMITES: { taille: Borne; interligne: Borne; vitesse: Borne } = {
  taille: { min: 16, max: 40, pas: 2 },
  interligne: { min: 1.2, max: 2.4, pas: 0.1 },
  vitesse: { min: 0.5, max: 1.5, pas: 0.1 },
}

const CLE = 'livractif.reglages'
const POLICES: Police[] = ['systeme', 'atkinson', 'lexend', 'opendyslexic']
const FONDS: Fond[] = ['clair', 'creme', 'jaune', 'sombre']
const PHRASES: CouleurPhrase[] = ['ambre', 'bleu', 'vert', 'rose', 'gris']

// Phrase lue : texte sombre sur un fond pastel (contraste >= 7:1 vérifié par les tests, quelle que soit la couleur de page).
// Le fond pastel est parfois proche de la page (ambre sur jaune pâle) : le contour, >= 3:1 sur la page, garantit le repérage.
export const TEXTE_PHRASE = '#1a1814'
export const FONDS_PHRASE: Record<CouleurPhrase, string> = {
  ambre: '#fde68a',
  bleu: '#bfdbfe',
  vert: '#bbf7d0',
  rose: '#fbcfe8',
  gris: '#d1d5db',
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
    '--lecture-phrase': FONDS_PHRASE[r.phrase],
    '--lecture-phrase-texte': TEXTE_PHRASE,
    '--lecture-contour': COULEURS[r.fond].contour,
  }
}
