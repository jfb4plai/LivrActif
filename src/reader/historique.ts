import type { PhraseIndexee } from '../core/format'

const MIN_CARACTERES = 3
const MAX_RESULTATS = 50
const MAX_HISTORIQUE = 20

const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/**
 * Insensible à la casse et aux accents ; texte littéral (pas d'expression régulière) ; dans l'ordre du livre.
 * Plusieurs références possibles, séparées par une virgule, un point-virgule ou « ou » : un passage qui en contient une est retenu.
 * Une référence de moins de 3 lettres est ignorée.
 * Avec `avant`, seuls les passages situés avant cette position sont rendus, le plus proche d'abord (pas de spoiler).
 */
export function rechercher(phrases: PhraseIndexee[], requete: string, options: { avant?: number } = {}): PhraseIndexee[] {
  const termes = [...new Set(requete.split(/[,;]|\s+ou\s+/i).map((t) => normaliser(t.trim())).filter((t) => t.length >= MIN_CARACTERES))]
  if (termes.length === 0) return []
  const correspond = (p: PhraseIndexee) => {
    const texte = normaliser(p.texte)
    return termes.some((t) => texte.includes(t))
  }
  const trouvees: PhraseIndexee[] = []
  if (options.avant !== undefined) {
    for (let i = phrases.length - 1; i >= 0 && trouvees.length < MAX_RESULTATS; i--) {
      if (phrases[i].index < options.avant && correspond(phrases[i])) trouvees.push(phrases[i])
    }
    return trouvees
  }
  for (const p of phrases) {
    if (correspond(p)) {
      trouvees.push(p)
      if (trouvees.length === MAX_RESULTATS) break
    }
  }
  return trouvees
}

/** Passages quittés par un saut (chapitre, recherche), pour pouvoir y revenir. */
export class Historique {
  private pile: string[] = []

  empiler(phraseId: string): void {
    this.pile.push(phraseId)
    if (this.pile.length > MAX_HISTORIQUE) this.pile.shift()
  }

  depiler(): string | undefined {
    return this.pile.pop()
  }

  get taille(): number {
    return this.pile.length
  }
}
