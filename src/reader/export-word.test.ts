import { describe, it, expect } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { exporterNotesDocx } from './export-word'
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

const fichiers = (annotations: Annotation[], l = livre()) => unzipSync(exporterNotesDocx(l, annotations))
function analyser(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
  return doc
}
/** Les paragraphes du document, chacun avec son style. */
function paragraphes(annotations: Annotation[], l = livre()) {
  const doc = analyser(strFromU8(fichiers(annotations, l)['word/document.xml']))
  return [...doc.getElementsByTagName('w:p')].map((p) => ({
    style: p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') ?? '',
    texte: [...p.getElementsByTagName('w:t')].map((t) => t.textContent).join(''),
  }))
}
const textes = (annotations: Annotation[], l = livre()) => paragraphes(annotations, l).map((p) => p.texte)

describe('exporterNotesDocx', () => {
  it('est un document Word complet, dont chaque partie est du XML valide', () => {
    const f = fichiers([note(1, 'p1', 'ok')])
    expect(Object.keys(f).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml'])
    for (const contenu of Object.values(f)) analyser(strFromU8(contenu))
  })

  it('range titre, chapitre, passage puis réflexion, dans l’ordre du livre', () => {
    const p = paragraphes([note(1, 'p3', 'Image forte'), note(2, 'p1', 'Début')])
    expect(p.filter((x) => x.texte)).toEqual([
      { style: 'Titre', texte: 'Notes sur « Le Passeur », Lois Lowry' },
      { style: 'Titre1', texte: 'Chapitre 1' },
      { style: 'Citation', texte: 'On était presque en décembre.' },
      { style: 'Titre2', texte: 'Ma réflexion' },
      { style: '', texte: 'Début' },
      { style: 'Titre1', texte: 'Chapitre 2' },
      { style: 'Citation', texte: 'La neige tombait.' },
      { style: 'Titre2', texte: 'Ma réflexion' },
      { style: '', texte: 'Image forte' },
    ])
  })

  it('dit sur quoi porte une note de paragraphe ou de chapitre', () => {
    const t = textes([
      { ...note(1, 'p1', 'résumé'), portee: 'paragraphe' },
      { ...note(2, 'p3', 'à revoir'), portee: 'chapitre' },
    ])
    expect(t).toContain('Ma réflexion (note sur le paragraphe)')
    expect(t).toContain('On était presque en décembre. Il avait peur.')
    expect(t).toContain('Ma réflexion (note sur le chapitre)')
    expect(t).not.toContain('La neige tombait.')
  })

  it('ne reprend ni les surlignages ni les signets', () => {
    const t = textes([{ id: 1, livreId: 'A1', phraseId: 'p2', type: 'surlignage', couleur: 'jaune', creeLe: 1 }, { id: 2, livreId: 'A1', phraseId: 'p1', type: 'signet', creeLe: 2 }])
    expect(t).not.toContain('Il avait peur.')
    expect(t).not.toContain('On était presque en décembre.')
  })

  it('garde une note dont le passage a été retiré', () => {
    const t = textes([note(1, 'disparue', 'orpheline')])
    expect(t.indexOf('orpheline')).toBeGreaterThan(t.indexOf('Passages retirés'))
  })

  it('met chaque ligne de la note dans son paragraphe', () => {
    const t = textes([note(1, 'p1', 'première\r\nseconde\ntroisième')])
    expect(t).toEqual(expect.arrayContaining(['première', 'seconde', 'troisième']))
  })

  it('garde les caractères spéciaux et retire ceux que Word refuse', () => {
    const l = livre()
    l.titre = 'A & <B>'
    const t = textes([note(1, 'p1', '"oui" & <non>\u0001\u000b fin\tici 👍')], l)
    expect(t[0]).toBe('Notes sur « A & <B> », Lois Lowry')
    // La tabulation devient un taquet Word, entre les deux morceaux de texte.
    expect(t).toContain('"oui" & <non> finici 👍')
    expect(strFromU8(fichiers([note(1, 'p1', 'fin\tici')])['word/document.xml'])).toContain('fin</w:t><w:tab/>')
  })

  it('signale la voix sans la mettre dans le fichier', () => {
    const voix = new Blob(['son'])
    expect(textes([{ ...note(1, 'p1', ''), voix }])).toContain('(Note à la voix : écoute-la dans LivrActif.)')
    expect(textes([{ ...note(1, 'p1', 'écrit'), voix }])).toEqual(expect.arrayContaining(['écrit', '(Tu as aussi enregistré ta voix : écoute-la dans LivrActif.)']))
    expect(textes([note(1, 'p1', '')])).toContain('Cette note n’a pas de texte.')
  })

  it('est lisible : Arial 14 points, interligne 1,5, français de Belgique, titres reconnus', () => {
    const styles = strFromU8(fichiers([])['word/styles.xml'])
    expect(styles).toContain('w:ascii="Arial"')
    expect(styles).toContain('<w:sz w:val="28"/>')
    expect(styles).toContain('w:line="360"')
    expect(styles).toContain('w:val="fr-BE"')
    expect(styles).toContain('w:val="heading 1"')
    expect(styles).not.toContain('<w:i/>')
  })
})
