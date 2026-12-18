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

describe('rechercher : plusieurs références et position', () => {
  const mk = (texte: string, index: number) => ({ id: `p${index}`, texte, type: 'texte', para: 1, audio: 0, debut: 0, fin: 1, statut: 'source', index, chapitre: 0 }) as PhraseIndexee
  const livre = [
    mk('Jonas regarda la neige.', 0),
    mk('Le Receveur attendait.', 1),
    mk('Rien ici.', 2),
    mk('Jonas revint chez le Receveur.', 3),
    mk('Asher rit.', 4),
    mk('Jonas rentra.', 5),
  ]

  it('plusieurs références séparées par une virgule, un point-virgule ou « ou »', () => {
    expect(rechercher(livre, 'jonas, receveur').map((p) => p.index)).toEqual([0, 1, 3, 5])
    expect(rechercher(livre, 'asher; receveur').map((p) => p.index)).toEqual([1, 3, 4])
    expect(rechercher(livre, 'asher ou receveur').map((p) => p.index)).toEqual([1, 3, 4])
  })

  it('une expression avec espaces reste une expression exacte', () => {
    expect(rechercher(livre, 'le receveur').map((p) => p.index)).toEqual([1, 3])
  })

  it('une référence trop courte est ignorée, les autres comptent', () => {
    expect(rechercher(livre, 'ri, asher').map((p) => p.index)).toEqual([4])
    expect(rechercher(livre, 'ri, an')).toEqual([])
  })

  it('« avant » : seulement ce qui précède la position, le plus proche d’abord', () => {
    expect(rechercher(livre, 'jonas', { avant: 5 }).map((p) => p.index)).toEqual([3, 0])
    expect(rechercher(livre, 'jonas', { avant: 0 })).toEqual([])
  })

  it('« avant » garde les 50 passages les plus proches de la position', () => {
    const long = Array.from({ length: 80 }, (_, k) => mk(`Jonas ${k}`, k))
    const r = rechercher(long, 'jonas', { avant: 70 })
    expect(r).toHaveLength(50)
    expect(r[0].index).toBe(69)
    expect(r[49].index).toBe(20)
  })
})
