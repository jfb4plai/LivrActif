import { describe, it, expect } from 'vitest'
import { Historique } from './historique'
import { rechercher } from './historique'
import type { PhraseIndexee } from '../core/format'

const ph = (index: number, texte: string): PhraseIndexee =>
  ({ id: `p${index}`, texte, type: 'texte', para: 1, audio: 0, debut: index, fin: index + 1, statut: 'source', index, chapitre: 0 })

describe('rechercher', () => {
  const phrases = [ph(0, 'Toute la communauté était réunie.'), ph(1, 'Il élargit son regard.'), ph(2, 'Rien.')]

  it('rechercher("communaute") trouve « communauté »', () => {
    expect(rechercher(phrases, 'communaute').map((p) => p.index)).toEqual([0])
  })
  it('ignore la casse et les accents dans les deux sens', () => {
    expect(rechercher(phrases, 'ÉLARGIT').map((p) => p.index)).toEqual([1])
    expect(rechercher(phrases, 'elargit').map((p) => p.index)).toEqual([1])
  })
  it('moins de 3 caractères : liste vide', () => {
    expect(rechercher(phrases, 'co')).toEqual([])
    expect(rechercher(phrases, '  c ')).toEqual([])
    expect(rechercher(phrases, '')).toEqual([])
  })
  it('ignore les espaces autour de la requête', () => {
    expect(rechercher(phrases, '  regard ').map((p) => p.index)).toEqual([1])
  })
  it('plafonné à 50 résultats, dans l’ordre du livre', () => {
    const beaucoup = Array.from({ length: 80 }, (_, i) => ph(i, `Le chat numéro ${i}.`))
    const r = rechercher(beaucoup, 'chat')
    expect(r).toHaveLength(50)
    expect(r[0].index).toBe(0)
    expect(r[49].index).toBe(49)
  })
  it('traite la requête comme du texte, pas comme une expression régulière', () => {
    expect(rechercher([ph(0, 'a (b) c.*')], '(b) c.*').map((p) => p.index)).toEqual([0])
    expect(() => rechercher(phrases, '[[[')).not.toThrow()
  })
})

describe('Historique', () => {
  it('empile et dépile dans l’ordre inverse', () => {
    const h = new Historique()
    h.empiler('a'); h.empiler('b'); h.empiler('c')
    expect([h.depiler(), h.depiler(), h.depiler()]).toEqual(['c', 'b', 'a'])
  })
  it('ne dépasse pas 20 entrées : les plus anciennes disparaissent', () => {
    const h = new Historique()
    for (let i = 0; i < 25; i++) h.empiler(`p${i}`)
    expect(h.taille).toBe(20)
    const sortie: Array<string | undefined> = []
    for (let i = 0; i < 20; i++) sortie.push(h.depiler())
    expect(sortie[0]).toBe('p24')
    expect(sortie[19]).toBe('p5')
  })
  it('depiler() vide rend undefined', () => {
    expect(new Historique().depiler()).toBeUndefined()
  })
})
