// Quelles phrases l'enseignant doit relire en premier. L'accord entre moteurs ne prouve pas que la phrase est juste.
import type { Resultat } from './transcription'

export type Signal = 'vide' | 'erreur' | 'divergence' | 'court' | 'un_moteur_vide'
export const SEUIL_DIVERGENCE = 0.9
export const DUREE_COURTE = 2 // secondes

/** Minuscules, apostrophe droite, ponctuation et traits d'union ôtés ; les accents sont conservés. */
export function motsNormalises(texte: string): string[] {
  return texte
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .split(' ')
    .map((m) => m.replace(/^'+|'+$/g, ''))
    .filter(Boolean)
}

/** 2·LCS(mots) / (|a|+|b|) ; 1 si les deux sont vides. */
export function similitude(a: string, b: string): number {
  const x = motsNormalises(a)
  const y = motsNormalises(b)
  if (x.length + y.length === 0) return 1
  let ligne = new Array<number>(y.length + 1).fill(0)
  for (const mx of x) {
    const suivante = [0]
    for (let j = 1; j <= y.length; j++) suivante[j] = mx === y[j - 1] ? ligne[j - 1] + 1 : Math.max(ligne[j], suivante[j - 1])
    ligne = suivante
  }
  return (2 * ligne[y.length]) / (x.length + y.length)
}

export function signaler(o: { parakeet?: Resultat; whisper?: Resultat; duree: number }): Signal[] {
  const s: Signal[] = []
  const texteP = o.parakeet?.texte.trim() ?? ''
  const texteW = o.whisper?.texte.trim() ?? ''
  if (o.parakeet?.erreur || o.whisper?.erreur) s.push('erreur')
  if (texteP === '') s.push('vide')
  if (o.whisper && !o.whisper.erreur) {
    if ((texteP === '') !== (texteW === '')) s.push('un_moteur_vide')
    else if (texteP !== '' && similitude(texteP, texteW) < SEUIL_DIVERGENCE) s.push('divergence')
  }
  if (o.duree < DUREE_COURTE) s.push('court')
  return s
}

export function priorite(s: Signal[]): number {
  if (s.includes('vide') || s.includes('erreur')) return 4
  if (s.includes('divergence') || s.includes('un_moteur_vide')) return 3
  if (s.includes('court')) return 2
  return 0
}
