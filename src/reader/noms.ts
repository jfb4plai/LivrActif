// Noms propres d'un livre, repérés sans dictionnaire : un mot à majuscule rencontré au moins deux fois
// en milieu de phrase. Sert à proposer « Qui est-ce ? » sans que l'élève ait à taper ni à lire.

const normaliser = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const TOKEN = /\p{L}[\p{L}-]*/gu
const OUVERTURES = /[\s«»"“”‹›—–(\[-]+$/u
const POLITESSE = new Set(['monsieur', 'madame', 'mademoiselle', 'docteur', 'maitre', 'mme', 'mlle', 'dr'])
const MIN_OCCURRENCES = 2

const aMajuscule = (m: string) => m.length >= 2 && m[0] !== m[0].toLowerCase() && m !== m.toUpperCase()

/** Vrai si rien ne précède le mot dans la phrase, ou seulement la fin d'une phrase / un guillemet ouvrant. */
function debutDePhrase(texte: string, position: number): boolean {
  const avant = texte.slice(0, position).replace(OUVERTURES, '')
  return avant === '' || /[.!?…:]$/u.test(avant)
}

/** clé normalisée → forme affichée (la première rencontrée). */
export function indexerNoms(phrases: { texte: string }[]): Map<string, string> {
  const compte = new Map<string, { forme: string; n: number }>()
  for (const { texte } of phrases) {
    for (const m of texte.matchAll(TOKEN)) {
      const mot = m[0]
      if (!aMajuscule(mot)) continue
      const cle = normaliser(mot)
      if (POLITESSE.has(cle) || debutDePhrase(texte, m.index!)) continue
      const e = compte.get(cle)
      if (e) e.n++
      else compte.set(cle, { forme: mot, n: 1 })
    }
  }
  const index = new Map<string, string>()
  for (const [cle, { forme, n }] of compte) if (n >= MIN_OCCURRENCES) index.set(cle, forme)
  return index
}

/** Les noms du livre présents dans cette phrase, dans l'ordre d'apparition, sans doublon. */
export function nomsDansPhrase(texte: string, index: Map<string, string>): string[] {
  const vus = new Set<string>()
  const noms: string[] = []
  for (const m of texte.matchAll(TOKEN)) {
    const cle = normaliser(m[0])
    const forme = index.get(cle)
    if (forme && !vus.has(cle)) {
      vus.add(cle)
      noms.push(forme)
    }
  }
  return noms
}
