// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { exporterNotesHtml } from './export-notes'
import type { Annotation } from './annotations'
import type { Livre } from '../core/format'

function livre(): Livre {
  const ph = (id: string, texte: string) => ({ id, texte, type: 'texte' as const, para: 1, audio: 0, debut: 0, fin: 1, statut: 'source' as const })
  return {
    format: 1, id: 'A1', titre: 'Le Passeur', auteur: 'Lois Lowry', langue: 'fr', source: { type: 'daisy-texte' },
    audios: ['audio/a.mp3'],
    chapitres: [
      { id: 'c1', titre: 'Chapitre 1', phrases: [ph('p1', 'On était presque en décembre.'), ph('p2', 'Il avait peur.')] },
      { id: 'c2', titre: 'Chapitre 2', phrases: [ph('p3', 'La neige tombait.')] },
    ],
  }
}
const note = (id: number, phraseId: string, texte: string): Annotation => ({ id, livreId: 'A1', phraseId, type: 'note', texte, creeLe: id })

describe('exporterNotesHtml', () => {
  it('donne le titre, la phrase annotée et la note, dans l’ordre du livre', async () => {
    // notes fournies dans le désordre : la sortie suit l'ordre du livre
    const html = await exporterNotesHtml(livre(), [note(1, 'p3', 'Image forte'), note(2, 'p1', 'Début')])
    expect(html).toContain('Le Passeur')
    const iP1 = html.indexOf('On était presque en décembre.')
    const iP3 = html.indexOf('La neige tombait.')
    expect(iP1).toBeGreaterThan(-1)
    expect(iP3).toBeGreaterThan(iP1)
    expect(html).toContain('Début')
    expect(html).toContain('Image forte')
    expect(html.indexOf('Chapitre 1')).toBeLessThan(html.indexOf('Chapitre 2'))
  })

  it('ne reprend que les notes, pas les surlignages ni les signets', async () => {
    const html = await exporterNotesHtml(livre(), [
      { id: 1, livreId: 'A1', phraseId: 'p2', type: 'surlignage', couleur: 'jaune', creeLe: 1 },
      { id: 2, livreId: 'A1', phraseId: 'p1', type: 'signet', creeLe: 2 },
    ])
    expect(html).not.toContain('Il avait peur.')
    expect(html).not.toContain('On était presque en décembre.')
  })

  it('liste sous « Passages retirés » une note dont la phrase n’existe plus', async () => {
    const html = await exporterNotesHtml(livre(), [note(1, 'p1', 'bien reçu'), note(2, 'disparue', 'orpheline')])
    const i = html.indexOf('Passages retirés')
    expect(i).toBeGreaterThan(html.indexOf('bien reçu'))
    expect(html.slice(i)).toContain('orpheline')
    expect(html.slice(0, i)).not.toContain('orpheline')
  })

  it('n’écrit pas « Passages retirés » quand il n’y en a pas', async () => {
    expect(await exporterNotesHtml(livre(), [note(1, 'p1', 'ok')])).not.toContain('Passages retirés')
  })

  it('cite tout le paragraphe pour une note de paragraphe, rien pour une note de chapitre', async () => {
    const html = await exporterNotesHtml(livre(), [
      { ...note(1, 'p1', 'résumé'), portee: 'paragraphe' },
      { ...note(2, 'p3', 'à revoir'), portee: 'chapitre' },
    ])
    expect(html).toContain('<blockquote>On était presque en décembre. Il avait peur.</blockquote>')
    expect(html).toContain('Note sur le paragraphe')
    expect(html).toContain('Note sur le chapitre')
    expect(html).toContain('à revoir')
    expect(html).not.toContain('La neige tombait.')
  })

  it('est un document français autonome, lisible et imprimable', async () => {
    const html = await exporterNotesHtml(livre(), [note(1, 'p1', 'ok')])
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<html lang="fr">')
    expect(html).toContain('<meta charset="utf-8">')
    expect(html).toContain('font-size: 16px')
    expect(html).toContain('@media print')
    expect(html).toContain('Ma réflexion')
  })

  it('échappe le texte du livre et de la note', async () => {
    const html = await exporterNotesHtml(livre(), [note(1, 'p1', '<script>x()</script> "a" & b')])
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;x()&lt;/script&gt; &quot;a&quot; &amp; b')
    const l = livre()
    l.titre = '<b>T</b>'
    l.chapitres[0].titre = '<i>C</i>'
    l.chapitres[0].phrases[0].texte = '<img src=x>'
    const autre = await exporterNotesHtml(l, [note(1, 'p1', 'ok')])
    expect(autre).not.toMatch(/<(b|i|img)[ >]/)
    expect(autre).toContain('&lt;img src=x&gt;')
  })

  it('intègre la voix et n’appelle rien à l’extérieur', async () => {
    const html = await exporterNotesHtml(livre(), [{ ...note(1, 'p1', ''), voix: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' }) }])
    expect(html).toContain('<audio controls src="data:audio/webm;base64,AQID"')
    expect(html).not.toMatch(/https?:\/\//)
    expect(html).not.toContain('Cette note n’a pas de texte.')
  })

  it('encode sans perte un enregistrement plus grand qu’une tranche', async () => {
    const octets = Uint8Array.from({ length: 100_000 }, (_, i) => i % 251)
    const html = await exporterNotesHtml(livre(), [{ ...note(1, 'p1', ''), voix: new Blob([octets], { type: 'audio/mp4' }) }])
    expect(html).toContain(`data:audio/mp4;base64,${Buffer.from(octets).toString('base64')}"`)
  })

  it('dit qu’une note sans texte ni voix n’a pas de texte', async () => {
    expect(await exporterNotesHtml(livre(), [note(1, 'p1', '')])).toContain('Cette note n’a pas de texte.')
  })

  it('garde le texte d’une note dont l’enregistrement est illisible, et le signale', async () => {
    const illisible = Object.assign(new Blob(['son']), { arrayBuffer: () => Promise.reject(new Error('illisible')) })
    const lisible = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' })
    let signales = 0
    const html = await exporterNotesHtml(livre(), [{ ...note(1, 'p1', 'mon idée'), voix: illisible }, { ...note(2, 'p3', ''), voix: lisible }], () => signales++)
    expect(html).toContain('mon idée')
    expect(html).toContain('Enregistrement illisible')
    expect(html).toContain('base64,AQID')
    expect(html.match(/<audio/g)).toHaveLength(1)
    expect(signales).toBe(1)
  })

  it('échappe aussi l’intitulé de la note', async () => {
    const html = await exporterNotesHtml(livre(), [{ ...note(1, 'p1', 'ok'), portee: '<u>x' as never }])
    expect(html).not.toContain('<u>')
    expect(html).toContain('Note sur le &lt;u&gt;x')
  })

  it('donne au lecteur audio une hauteur d’au moins 44 px', async () => {
    expect(await exporterNotesHtml(livre(), [])).toMatch(/audio \{[^}]*min-height: 44px/)
  })
})
