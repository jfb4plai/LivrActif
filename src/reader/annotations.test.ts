// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { exporterNotes } from './annotations'
import type { Livre } from '../core/format'

let n = 0
const bib = () => Bibliotheque.ouvrir(`annot-${++n}`)

function livre(): Livre {
  const ph = (id: string, texte: string, audio = 0) => ({ id, texte, type: 'texte' as const, para: 1, audio, debut: 0, fin: 1, statut: 'source' as const })
  return {
    format: 1, id: 'A1', titre: 'Le Passeur', auteur: 'Lois Lowry', langue: 'fr', source: { type: 'daisy-texte' },
    audios: ['audio/a.mp3'],
    chapitres: [
      { id: 'c1', titre: 'Chapitre 1', phrases: [ph('p1', 'On était presque en décembre.'), ph('p2', 'Il avait peur.')] },
      { id: 'c2', titre: 'Chapitre 2', phrases: [ph('p3', 'La neige tombait.')] },
    ],
  }
}
const audios = () => [new Blob([new Uint8Array(3)])]

describe('annotations', () => {
  it('ajoute et relit une note', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    const id = await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p2', type: 'note', texte: 'Pourquoi a-t-il peur ?' })
    const [a] = await b.annotations('A1')
    expect(a).toMatchObject({ id, livreId: 'A1', phraseId: 'p2', type: 'note', texte: 'Pourquoi a-t-il peur ?' })
    expect(a.creeLe).toBeGreaterThan(0)
  })

  it('un surlignage a une couleur, un signet n’en a pas', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p1', type: 'surlignage', couleur: 'rose' })
    await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p3', type: 'signet' })
    const [s, g] = await b.annotations('A1')
    expect(s.couleur).toBe('rose')
    expect(g.type).toBe('signet')
    expect(g.couleur).toBeUndefined()
  })

  it('trie par création et ne mélange pas les livres', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    const autre = { ...livre(), id: 'A2' }
    await b.enregistrer(autre, audios())
    await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p3', type: 'signet' })
    await b.ajouterAnnotation({ livreId: 'A2', phraseId: 'p1', type: 'signet' })
    await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p1', type: 'signet' })
    expect((await b.annotations('A1')).map((a) => a.phraseId)).toEqual(['p3', 'p1'])
    expect(await b.annotations('A2')).toHaveLength(1)
  })

  it('supprime une annotation', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    const id = await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p1', type: 'signet' })
    await b.supprimerAnnotation(id)
    expect(await b.annotations('A1')).toEqual([])
  })

  it('les annotations survivent à un réimport du livre', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p2', type: 'note', texte: 'à garder' })
    await b.enregistrer({ ...livre(), titre: 'Corrigé' }, audios())
    expect((await b.annotations('A1')).map((a) => a.texte)).toEqual(['à garder'])
  })

  it('supprimer le livre supprime ses annotations, pas celles des autres', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    await b.enregistrer({ ...livre(), id: 'A2' }, audios())
    await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p1', type: 'signet' })
    await b.ajouterAnnotation({ livreId: 'A2', phraseId: 'p1', type: 'signet' })
    await b.supprimer('A1')
    expect(await b.annotations('A1')).toEqual([])
    expect(await b.annotations('A2')).toHaveLength(1)
  })
})

describe('modifier une annotation', () => {
  it('modifie une note sans changer son passage ni sa date', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    const id = await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p1', type: 'note', portee: 'paragraphe', texte: 'brouillon' })
    const [avant] = await b.annotations('A1')
    await b.modifierAnnotation(id, { texte: 'au propre' })
    expect(await b.annotations('A1')).toEqual([{ ...avant, texte: 'au propre' }])
  })

  it('remplace le texte et la voix ensemble', async () => {
    const b = await bib()
    await b.enregistrer(livre(), audios())
    const id = await b.ajouterAnnotation({ livreId: 'A1', phraseId: 'p1', type: 'note', texte: 'écrit' })
    await b.modifierAnnotation(id, { voix: new Blob([new Uint8Array(5)], { type: 'audio/webm' }) })
    const [dit] = await b.annotations('A1')
    expect(dit.voix).toMatchObject({ size: 5, type: 'audio/webm' })
    expect(dit).not.toHaveProperty('texte')
    await b.modifierAnnotation(id, { texte: 'réécrit' })
    const [ecrit] = await b.annotations('A1')
    expect(ecrit.texte).toBe('réécrit')
    expect(ecrit).not.toHaveProperty('voix')
  })

  it('modifier un identifiant inconnu ne crée rien', async () => {
    const b = await bib()
    await b.modifierAnnotation(42, { texte: 'fantôme' })
    expect(await b.annotations('A1')).toEqual([])
    expect(await b.base.count('annotations')).toBe(0)
  })
})

describe('exporterNotes', () => {
  const note = (id: number, phraseId: string, texte: string) => ({ id, livreId: 'A1', phraseId, type: 'note' as const, texte, creeLe: id })

  it('donne le titre, la phrase annotée et la note, dans l’ordre du livre', () => {
    // notes fournies dans le désordre : la sortie suit l'ordre du livre
    const sortie = exporterNotes(livre(), [note(1, 'p3', 'Image forte'), note(2, 'p1', 'Début')])
    expect(sortie).toContain('Le Passeur')
    const iP1 = sortie.indexOf('On était presque en décembre.')
    const iP3 = sortie.indexOf('La neige tombait.')
    expect(iP1).toBeGreaterThan(-1)
    expect(iP3).toBeGreaterThan(iP1)
    expect(sortie).toContain('Début')
    expect(sortie).toContain('Image forte')
    expect(sortie.indexOf('Chapitre 1')).toBeLessThan(sortie.indexOf('Chapitre 2'))
  })

  it('ne reprend que les notes, pas les surlignages ni les signets', () => {
    const sortie = exporterNotes(livre(), [
      { id: 1, livreId: 'A1', phraseId: 'p2', type: 'surlignage', couleur: 'jaune', creeLe: 1 },
      { id: 2, livreId: 'A1', phraseId: 'p1', type: 'signet', creeLe: 2 },
    ])
    expect(sortie).not.toContain('Il avait peur.')
    expect(sortie).not.toContain('On était presque en décembre.')
  })

  it('liste sous « Passages retirés » une note dont la phrase n’existe plus', () => {
    const sortie = exporterNotes(livre(), [note(1, 'p1', 'ok'), note(2, 'disparue', 'orpheline')])
    const i = sortie.indexOf('Passages retirés')
    expect(i).toBeGreaterThan(sortie.indexOf('ok'))
    expect(sortie.slice(i)).toContain('orpheline')
    expect(sortie.slice(0, i)).not.toContain('orpheline')
  })

  it('n’écrit pas « Passages retirés » quand il n’y en a pas', () => {
    expect(exporterNotes(livre(), [note(1, 'p1', 'ok')])).not.toContain('Passages retirés')
  })

  it('cite tout le paragraphe pour une note de paragraphe, rien pour une note de chapitre', () => {
    const sortie = exporterNotes(livre(), [
      { ...note(1, 'p1', 'résumé'), portee: 'paragraphe' as const },
      { ...note(2, 'p3', 'à revoir'), portee: 'chapitre' as const },
    ])
    expect(sortie).toContain('« On était presque en décembre. Il avait peur. »\nNote sur le paragraphe : résumé')
    expect(sortie).toContain('Note sur le chapitre : à revoir')
    expect(sortie).not.toContain('La neige tombait.')
  })
})
