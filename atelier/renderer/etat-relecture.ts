// État de la relecture : fonctions pures sur le projet (jamais de modification de l'entrée).
import { priorite, type Signal } from '../../src/core/signalement'
import type { Projet, ProjetEpub } from '../../src/core/assemblage'
import { corrigerPhrase } from '../../src/core/livre-epub'
import type { Phrase } from '../../src/core/format'

export type File = 'priorite' | 'non_relues' | 'relues'

export const signauxDe = (p: Projet, id: string): Signal[] => (p.kind === 'daisy-audio' ? (p.signaux[id] ?? []) : [])
export const alternativesDe = (p: Projet, id: string): { parakeet?: string; whisper?: string } | undefined => (p.kind === 'daisy-audio' ? p.alternatives[id] : undefined)

const toutes = (p: Projet) => p.livre.chapitres.flatMap((c) => c.phrases)
const filePourPhrase = (p: Projet, ph: Phrase): File =>
  ph.statut === 'relue' ? 'relues' : priorite(signauxDe(p, ph.id)) > 0 ? 'priorite' : 'non_relues'

export function filePour(p: Projet, idPhrase: string): File {
  const ph = toutes(p).find((x) => x.id === idPhrase)
  return ph ? filePourPhrase(p, ph) : 'non_relues'
}

/** Ids des phrases d'un chapitre (rang 0-based) : les plus urgentes d'abord, puis l'ordre du livre. */
export function phrasesDuChapitre(p: Projet, chapitre: number, file: File | 'toutes'): string[] {
  const phrases = p.livre.chapitres[chapitre]?.phrases ?? []
  return phrases
    .map((ph, rang) => ({ ph, rang, urgence: ph.statut === 'relue' ? 0 : priorite(signauxDe(p, ph.id)) }))
    .filter(({ ph }) => file === 'toutes' || filePourPhrase(p, ph) === file)
    .sort((a, b) => b.urgence - a.urgence || a.rang - b.rang)
    .map(({ ph }) => ph.id)
}

function modifier(p: Projet, garde: (ph: Phrase, chapitre: number) => boolean, f: (ph: Phrase) => Phrase): Projet {
  return {
    ...p,
    livre: { ...p.livre, chapitres: p.livre.chapitres.map((c, i) => ({ ...c, phrases: c.phrases.map((ph) => (garde(ph, i) ? f(ph) : ph)) })) },
  }
}

/** EPUB : un texte changé passe par `corrigerPhrase` (chapitre à refaire) ; un texte identique ne fait que marquer la phrase relue. */
export function corriger(p: Projet, id: string, texte: string): Projet {
  if (p.kind === 'epub') {
    const actuel = toutes(p).find((x) => x.id === id)
    if (actuel && actuel.texte === texte.trim()) return validerPhrase(p, id)
    return corrigerPhrase(p, id, texte)
  }
  return modifier(p, (ph) => ph.id === id, (ph) => ({ ...ph, texte, statut: 'relue' }))
}
/** EPUB : tout chapitre dont le texte diffère entre `avant` et `apres` passe « voix à refaire ». Un simple changement de statut n'y touche pas. */
export function perimerSiTexteChange(avant: Projet, apres: Projet): Projet {
  if (apres.kind !== 'epub' || avant.kind !== 'epub') return apres
  const voixAJour = { ...apres.voixAJour }
  avant.livre.chapitres.forEach((c, i) => {
    const suite = apres.livre.chapitres[i]
    if (suite && c.phrases.some((ph, k) => ph.texte !== suite.phrases[k]?.texte)) voixAJour[suite.id] = false
  })
  return { ...apres, voixAJour } as ProjetEpub
}
export const validerPhrase = (p: Projet, id: string): Projet => modifier(p, (ph) => ph.id === id, (ph) => ({ ...ph, statut: 'relue' }))
export const validerChapitre = (p: Projet, chapitre: number): Projet => modifier(p, (_, i) => i === chapitre, (ph) => ({ ...ph, statut: 'relue' }))

export function decompte(p: Projet, chapitre?: number): Record<File, number> {
  const d: Record<File, number> = { priorite: 0, non_relues: 0, relues: 0 }
  const phrases = chapitre === undefined ? toutes(p) : (p.livre.chapitres[chapitre]?.phrases ?? [])
  for (const ph of phrases) d[filePourPhrase(p, ph)]++
  return d
}
