// Réglages de lecture de l'élève. Valeurs et bornes : docs/riss-reglages-lecture.md
// (réel, hors corpus RISS, sauf mention contraire dans ce document).
export type Police = 'systeme' | 'atkinson' | 'lexend' | 'opendyslexic'
export type Fond = 'clair' | 'creme' | 'jaune' | 'sombre'
export interface Reglages { police: Police; taille: number; interligne: number; fond: Fond; vitesse: number }
export interface Borne { min: number; max: number; pas: number }

export const REGLAGES_DEFAUT: Reglages = { police: 'systeme', taille: 20, interligne: 1.6, fond: 'clair', vitesse: 1 }
export const LIMITES: { taille: Borne; interligne: Borne; vitesse: Borne } = {
  taille: { min: 16, max: 40, pas: 2 },
  interligne: { min: 1.2, max: 2.4, pas: 0.1 },
  vitesse: { min: 0.5, max: 1.5, pas: 0.1 },
}

const CLE = 'livractif.reglages'
const POLICES: Police[] = ['systeme', 'atkinson', 'lexend', 'opendyslexic']
const FONDS: Fond[] = ['clair', 'creme', 'jaune', 'sombre']

const PILES: Record<Police, string> = {
  systeme: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  atkinson: '"Atkinson Hyperlegible", system-ui, sans-serif',
  lexend: '"Lexend", system-ui, sans-serif',
  opendyslexic: '"OpenDyslexic", system-ui, sans-serif',
}
const COULEURS: Record<Fond, { fond: string; texte: string }> = {
  clair: { fond: '#ffffff', texte: '#1a1814' },
  creme: { fond: '#faf3e0', texte: '#1a1814' },
  jaune: { fond: '#fff8c4', texte: '#1a1814' },
  sombre: { fond: '#1a1814', texte: '#f2efe8' },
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
  }
}
