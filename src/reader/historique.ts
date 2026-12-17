import type { PhraseIndexee } from '../core/format'

const MIN_CARACTERES = 3
const MAX_RESULTATS = 50
const MAX_HISTORIQUE = 20

const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Insensible à la casse et aux accents ; texte littéral (pas d'expression régulière) ; dans l'ordre du livre. */
export function rechercher(phrases: PhraseIndexee[], requete: string): PhraseIndexee[] {
  const q = normaliser(requete.trim())
  if (q.length < MIN_CARACTERES) return []
  const trouvees: PhraseIndexee[] = []
  for (const p of phrases) {
    if (normaliser(p.texte).includes(q)) {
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
