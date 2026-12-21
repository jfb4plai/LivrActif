import type { Phrase, PhraseIndexee } from '../core/format'

export type TypeAnnotation = 'note' | 'signet' | 'surlignage'
export type Couleur = 'jaune' | 'vert' | 'rose' | 'bleu'
export type Portee = 'phrase' | 'paragraphe' | 'chapitre'

/** Nom d'une note selon ce sur quoi elle porte. */
export const nomNote = (a: { portee?: Portee }) => (a.portee && a.portee !== 'phrase' ? `Note sur le ${a.portee}` : 'Note')

/** Phrases d'un même paragraphe (un titre est seul). */
export function duParagraphe<P extends Phrase>(phrases: P[], p: P): P[] {
  return p.type === 'titre' ? [p] : phrases.filter((q) => q.type === 'texte' && q.para === p.para)
}

/**
 * Texte du livre qu'une note cite : sa phrase, tout son paragraphe, rien pour un chapitre.
 * `chapitre` : les phrases du chapitre de `p` (les numéros de paragraphe reprennent d'un chapitre à l'autre).
 */
export function passageCite(chapitre: Phrase[], p: Phrase, portee: Portee = 'phrase'): string | undefined {
  if (portee === 'chapitre') return undefined
  return (portee === 'paragraphe' ? duParagraphe(chapitre, p) : [p]).map((q) => q.texte).join(' ')
}

/** Une note de paragraphe ou de chapitre se rattache à sa première phrase. */
export function ancre(phrases: PhraseIndexee[], p: PhraseIndexee, portee: Portee): PhraseIndexee {
  if (portee === 'phrase') return p
  const chapitre = phrases.filter((q) => q.chapitre === p.chapitre)
  return portee === 'chapitre' ? chapitre[0] : duParagraphe(chapitre, p)[0]
}

/** Rattachée à l'identifiant de phrase : une version corrigée du livre conserve les annotations. */
export interface Annotation {
  id: number
  livreId: string
  phraseId: string
  type: TypeAnnotation
  couleur?: Couleur
  /** Absente : la note porte sur la phrase. */
  portee?: Exclude<Portee, 'phrase'>
  texte?: string
  /** Enregistrement de la voix de l'élève, gardé sur l'appareil. */
  voix?: Blob
  creeLe: number
}

/** Ce qu'on peut changer d'une note. Les deux clés sont exigées : une valeur absente efface. */
export interface ContenuNote {
  texte: string | undefined
  voix: Blob | undefined
}

export const AIDE_NOTE =
  'Toi seul vois cette note ; elle reste sur cet appareil. Pour dicter : le micro du clavier sur tablette et téléphone ; sur ordinateur, ton outil de dictée, curseur dans ce champ. La dictée peut envoyer ta voix sur internet : demande à un adulte.'
