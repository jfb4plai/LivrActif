import type { Livre, Phrase, PhraseIndexee } from '../core/format'

export type TypeAnnotation = 'note' | 'signet' | 'surlignage'
export type Couleur = 'jaune' | 'vert' | 'rose' | 'bleu'
export type Portee = 'phrase' | 'paragraphe' | 'chapitre'

/** Nom d'une note selon ce sur quoi elle porte. */
export const nomNote = (a: { portee?: Portee }) => (a.portee && a.portee !== 'phrase' ? `Note sur le ${a.portee}` : 'Note')

/** Phrases d'un même paragraphe (un titre est seul). */
export function duParagraphe<P extends Phrase>(phrases: P[], p: P): P[] {
  return p.type === 'titre' ? [p] : phrases.filter((q) => q.type === 'texte' && q.para === p.para)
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

/** Texte brut des notes (pas des surlignages ni des signets), dans l'ordre du livre. */
export function exporterNotes(livre: Livre, notes: Annotation[]): string {
  const parPhrase = new Map<string, Annotation[]>()
  for (const a of notes) {
    if (a.type !== 'note') continue
    parPhrase.set(a.phraseId, [...(parPhrase.get(a.phraseId) ?? []), a])
  }
  const lignes = [`Notes sur « ${livre.titre} »${livre.auteur ? `, ${livre.auteur}` : ''}`, '']
  const connues = new Set<string>()
  for (const c of livre.chapitres) {
    const bloc: string[] = []
    for (const p of c.phrases) {
      connues.add(p.id)
      for (const a of parPhrase.get(p.id) ?? []) {
        if (a.portee !== 'chapitre') {
          const cite = a.portee === 'paragraphe' ? duParagraphe(c.phrases, p) : [p]
          bloc.push(`« ${cite.map((q) => q.texte).join(' ')} »`)
        }
        bloc.push(`${nomNote(a)} : ${a.texte ?? ''}`, '')
      }
    }
    if (bloc.length > 0) lignes.push(c.titre, '', ...bloc)
  }
  const retirees = [...parPhrase.entries()].filter(([id]) => !connues.has(id)).flatMap(([, v]) => v)
  if (retirees.length > 0) {
    lignes.push('Passages retirés', '')
    for (const a of retirees) lignes.push(`${nomNote(a)} : ${a.texte ?? ''}`, '')
  }
  return lignes.join('\n').trimEnd() + '\n'
}
