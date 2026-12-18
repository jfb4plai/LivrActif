import { describe, it, expect } from 'vitest'
import { validerLivre, aplatirPhrases, compterARelire, ErreurFormat, type Livre } from './format'

function livreExemple(): Livre {
  return {
    format: 1,
    id: 'FR-TEST-001',
    titre: 'Livre d’essai',
    auteur: 'Auteur Test',
    langue: 'fr',
    source: { type: 'daisy-texte', editeur: 'Éditeur', voix: 'Manon' },
    audios: ['audio/a.mp3', 'audio/b.mp3'],
    chapitres: [
      {
        id: 'c1',
        titre: 'Chapitre 1',
        phrases: [
          { id: 'p1', texte: 'Chapitre 1', type: 'titre', para: 0, audio: 0, debut: 0, fin: 1, statut: 'source' },
          { id: 'p2', texte: 'Il pleuvait.', type: 'texte', para: 1, audio: 0, debut: 1, fin: 3, statut: 'source' },
        ],
      },
      {
        id: 'c2',
        titre: 'Chapitre 2',
        phrases: [
          { id: 'p3', texte: 'Chapitre 2', type: 'titre', para: 0, audio: 1, debut: 0, fin: 1, statut: 'a_relire' },
          { id: 'p4', texte: 'Elle partit.', type: 'texte', para: 1, audio: 1, debut: 1, fin: 2.5, statut: 'relue' },
        ],
      },
    ],
  }
}

describe('validerLivre', () => {
  it('valide un livre conforme', () => {
    const l = livreExemple()
    expect(validerLivre(l)).toBe(l)
  })

  it('refuse une version future', () => {
    const l = { ...livreExemple(), format: 2 }
    expect(() => validerLivre(l)).toThrow(ErreurFormat)
    expect(() => validerLivre(l)).toThrow(/version/)
  })

  it('refuse une phrase dont fin <= debut', () => {
    const l = livreExemple()
    l.chapitres[0].phrases[1].fin = 1
    expect(() => validerLivre(l)).toThrow(/p2/)
  })

  it('refuse un indice audio hors de audios', () => {
    const l = livreExemple()
    l.chapitres[1].phrases[0].audio = 2
    expect(() => validerLivre(l)).toThrow(/audio/)
  })

  it('refuse un identifiant de phrase en double', () => {
    const l = livreExemple()
    l.chapitres[1].phrases[1].id = 'p1'
    expect(() => validerLivre(l)).toThrow(/p1/)
  })

  it('refuse autre chose qu’un objet', () => {
    expect(() => validerLivre(null)).toThrow(ErreurFormat)
    expect(() => validerLivre('texte')).toThrow(ErreurFormat)
  })

  it('ignore les champs inconnus sans les perdre', () => {
    const l = { ...livreExemple(), glossaire: [{ mot: 'élargi' }] }
    const v = validerLivre(l) as Livre & { glossaire: unknown }
    expect(v.glossaire).toEqual([{ mot: 'élargi' }])
  })
})

describe('destinataire', () => {
  it('accepte un destinataire facultatif (code anonyme) et le conserve', () => {
    const l = { ...livreExemple(), destinataire: 'E07' }
    expect(validerLivre(l).destinataire).toBe('E07')
    expect(validerLivre(livreExemple()).destinataire).toBeUndefined()
  })
  it('refuse un destinataire qui n’est pas un texte', () => {
    expect(() => validerLivre({ ...livreExemple(), destinataire: 7 })).toThrow(ErreurFormat)
  })
})

describe('aplatirPhrases', () => {
  it('aplatit dans l’ordre avec index et chapitre', () => {
    const p = aplatirPhrases(livreExemple())
    expect(p.map((x) => x.index)).toEqual([0, 1, 2, 3])
    expect(p.map((x) => x.chapitre)).toEqual([0, 0, 1, 1])
    expect(p[2].id).toBe('p3')
  })
})

describe('compterARelire', () => {
  it('compte les phrases à relire', () => {
    expect(compterARelire(livreExemple())).toBe(1)
  })
})
