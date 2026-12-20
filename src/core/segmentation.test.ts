import { describe, it, expect } from 'vitest'
import { segmenter, decouperChapitre, PHRASE_MAX, ABREVIATIONS } from './segmentation'

describe('segmenter', () => {
  it('coupe après une phrase simple mais pas après M.', () => {
    expect(segmenter('M. Dupont est arrivé. Il a ri.')).toEqual(['M. Dupont est arrivé.', 'Il a ri.'])
  })
  it('ne coupe pas après Mme, Dr, St', () => {
    expect(segmenter('Mme Lenoir, Dr Petit et St-Gilles...')).toHaveLength(1)
    expect(segmenter('Mme. Lenoir et Dr. Petit sont partis.')).toHaveLength(1)
  })
  it('garde les nombres décimaux et les points de suspension', () => {
    expect(segmenter('Il a payé 3.5 euros.')).toHaveLength(1)
    expect(segmenter('Il hésita… puis partit.')).toHaveLength(1)
  })
  it('une réplique par phrase dans un dialogue', () => {
    expect(segmenter('— Viens ! dit-elle. — Où ça ? demanda-t-il.')).toEqual([
      '— Viens ! dit-elle.',
      '— Où ça ? demanda-t-il.',
    ])
  })
  it('guillemet fermant collé au point', () => {
    expect(segmenter('«Non.» Elle partit.')).toEqual(['«Non.»', 'Elle partit.'])
  })
  it('sans ponctuation finale : une phrase', () => {
    expect(segmenter('Il est parti sans un mot')).toEqual(['Il est parti sans un mot'])
  })
  it('vide ou espaces : aucune phrase', () => {
    expect(segmenter('')).toEqual([])
    expect(segmenter('   \n ')).toEqual([])
  })
  it('liste d’abréviations nommée et testable', () => {
    for (const a of ['M.', 'Mme', 'Dr', 'St', 'Ste', 'Cie', 'cf.', 'J.-C.', 'n°']) {
      expect(ABREVIATIONS).toContain(a)
    }
  })
  it('coupe une phrase de 600 caractères avec virgules en morceaux <= 280', () => {
    const phrase = Array.from({ length: 100 }, () => 'abcde').join(', ') + '.'
    expect(phrase.length).toBeGreaterThan(550)
    const r = segmenter(phrase)
    expect(r.length).toBeGreaterThan(1)
    for (const p of r) expect(p.length).toBeLessThanOrEqual(PHRASE_MAX)
    expect(r.join(' ')).toBe(phrase)
  })
  it('coupe au point-virgule le plus proche du milieu', () => {
    const a = 'a'.repeat(100)
    const b = 'b'.repeat(60)
    const c = 'c'.repeat(140)
    const r = segmenter(`${a}, ${b}; ${c}.`)
    expect(r).toEqual([`${a}, ${b};`, `${c}.`])
  })
  it('600 caractères sans virgule : reste entière', () => {
    const phrase = 'mot '.repeat(149) + 'fin.'
    expect(phrase.length).toBeGreaterThan(590)
    expect(segmenter(phrase)).toEqual([phrase])
  })
})

describe('segmenter : fix round 1', () => {
  it('coupe après … suivi d’une majuscule, pas d’une minuscule', () => {
    expect(segmenter('Il hésita… Puis il partit.')).toEqual(['Il hésita…', 'Puis il partit.'])
    expect(segmenter('Il hésita... Puis il partit.')).toEqual(['Il hésita...', 'Puis il partit.'])
    expect(segmenter('Il hésita… — Non, dit-il.')).toEqual(['Il hésita…', '— Non, dit-il.'])
    expect(segmenter('Il hésita… puis partit.')).toEqual(['Il hésita… puis partit.'])
  })
  it('coupe après un guillemet fermant précédé de ponctuation forte', () => {
    expect(segmenter('Il dit « Non ! » Elle rit.')).toEqual(['Il dit « Non ! »', 'Elle rit.'])
    expect(segmenter('Il dit : « Non. » Puis il partit.')).toEqual(['Il dit : « Non. »', 'Puis il partit.'])
    expect(segmenter('Il dit « Non » puis partit.')).toEqual(['Il dit « Non » puis partit.'])
  })
  it('une initiale seule ne fusionne plus ; les initiales enchaînées oui', () => {
    expect(segmenter('Plan B. Ensuite il partit.')).toEqual(['Plan B.', 'Ensuite il partit.'])
    expect(segmenter('Le groupe A. Il partit.')).toEqual(['Le groupe A.', 'Il partit.'])
    expect(segmenter('J. K. Rowling est venue.')).toEqual(['J. K. Rowling est venue.'])
    expect(segmenter('J.-C. Dupont est venu.')).toEqual(['J.-C. Dupont est venu.'])
  })
  it('etc. et no ne sont plus des abréviations', () => {
    expect(ABREVIATIONS).not.toContain('etc.')
    expect(ABREVIATIONS).not.toContain('no')
    expect(segmenter('Pommes, poires, etc. Puis il partit.')).toEqual(['Pommes, poires, etc.', 'Puis il partit.'])
    expect(segmenter('Il dit no. Puis il partit.')).toEqual(['Il dit no.', 'Puis il partit.'])
    expect(segmenter('Pommes, etc. et noix.')).toEqual(['Pommes, etc. et noix.'])
  })
})

describe('decouperChapitre', () => {
  it('le rang para augmente à chaque paragraphe', () => {
    const r = decouperChapitre([
      { type: 'paragraphe', texte: 'Un. Deux.' },
      { type: 'paragraphe', texte: 'Trois.' },
    ])
    expect(r.map((p) => p.para)).toEqual([1, 1, 2])
    expect(r.every((p) => p.type === 'texte')).toBe(true)
  })
  it('un titre est une phrase unique de type titre, sans avancer le rang', () => {
    const r = decouperChapitre([
      { type: 'titre', texte: 'Chapitre 1. Le départ' },
      { type: 'paragraphe', texte: 'Un.' },
      { type: 'titre', texte: 'Suite' },
      { type: 'paragraphe', texte: 'Deux.' },
    ])
    expect(r).toEqual([
      { texte: 'Chapitre 1. Le départ', type: 'titre', para: 0 },
      { texte: 'Un.', type: 'texte', para: 1 },
      { texte: 'Suite', type: 'titre', para: 1 },
      { texte: 'Deux.', type: 'texte', para: 2 },
    ])
  })
})
