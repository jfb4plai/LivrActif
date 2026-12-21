import type { Livre } from '../core/format'
import { passageCite, type Annotation } from './annotations'

export interface ChapitreNote {
  titre: string
  notes: { a: Annotation; cite?: string }[]
}

/** Les notes rangées comme dans le livre ; celles dont le passage a disparu viennent à la fin. */
export function notesParChapitre(livre: Livre, annotations: Annotation[]): ChapitreNote[] {
  const parPhrase = new Map<string, Annotation[]>()
  for (const a of annotations) {
    if (a.type !== 'note') continue
    parPhrase.set(a.phraseId, [...(parPhrase.get(a.phraseId) ?? []), a])
  }
  const chapitres: ChapitreNote[] = []
  const connues = new Set<string>()
  for (const c of livre.chapitres) {
    const notes: ChapitreNote['notes'] = []
    for (const p of c.phrases) {
      connues.add(p.id)
      for (const a of parPhrase.get(p.id) ?? []) notes.push({ a, cite: passageCite(c.phrases, p, a.portee) })
    }
    if (notes.length > 0) chapitres.push({ titre: c.titre, notes })
  }
  const retirees = [...parPhrase].filter(([id]) => !connues.has(id)).flatMap(([, v]) => v)
  if (retirees.length > 0) chapitres.push({ titre: 'Passages retirés', notes: retirees.map((a) => ({ a })) })
  return chapitres
}
