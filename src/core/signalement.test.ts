import { describe, it, expect } from 'vitest'
import { DUREE_COURTE, motsNormalises, priorite, signaler, similitude, SEUIL_DIVERGENCE } from './signalement'
import type { Resultat } from './transcription'

const p = (texte: string, erreur?: string): Resultat => ({ id: 'x', moteur: 'parakeet', texte, ...(erreur ? { erreur } : {}) })
const w = (texte: string, erreur?: string): Resultat => ({ id: 'x', moteur: 'whisper', texte, ...(erreur ? { erreur } : {}) })

describe('motsNormalises / similitude', () => {
  it('minuscules, apostrophe droite, ponctuation et traits d’union ôtés', () => {
    expect(motsNormalises('Je vais, dit-il.')).toEqual(['je', 'vais', 'dit', 'il'])
    expect(motsNormalises('L’avait « vu » !')).toEqual(["l'avait", 'vu'])
    expect(motsNormalises('')).toEqual([])
  })
  it('les accents comptent, la ponctuation et la casse non', () => {
    expect(similitude('Il était une fois', 'il etait une fois')).not.toBe(1)
    expect(similitude('Je vais, dit-il.', 'je vais dit il')).toBe(1)
  })
  it('2·LCS / (|a|+|b|)', () => {
    expect(similitude('a b c d', 'a b c e')).toBeCloseTo(0.75, 10)
    expect(similitude('a b', 'c d')).toBe(0)
    expect(similitude('', '')).toBe(1)
    expect(similitude('a', '')).toBe(0)
  })
  it('constantes du design', () => {
    expect(SEUIL_DIVERGENCE).toBe(0.9)
    expect(DUREE_COURTE).toBe(2)
  })
})

describe('signaler', () => {
  it('texte Parakeet vide ou absent : vide', () => {
    expect(signaler({ parakeet: p('  '), duree: 5 })).toEqual(['vide'])
    expect(signaler({ duree: 5 })).toEqual(['vide'])
  })
  it('erreur renseignée : erreur (et vide, le texte étant vide)', () => {
    expect(signaler({ parakeet: p('', 'boum'), duree: 5 })).toEqual(expect.arrayContaining(['erreur', 'vide']))
    expect(signaler({ parakeet: p('ok'), whisper: w('', 'boum'), duree: 5 })).toContain('erreur')
  })
  it('clip court même si les moteurs s’accordent', () => {
    expect(signaler({ parakeet: p('Oui.'), whisper: w('oui'), duree: 1.2 })).toEqual(['court'])
    expect(signaler({ parakeet: p('Oui.'), duree: 2 })).toEqual([])
  })
  it('divergence sous le seuil', () => {
    expect(signaler({ parakeet: p('Il dort dans la grange.'), whisper: w('Il dort dans la grange.'), duree: 5 })).toEqual([])
    expect(signaler({ parakeet: p('Il dort dans la grange.'), whisper: w('Il mord dans la grange.'), duree: 5 })).toEqual(['divergence'])
  })
  it('un moteur vide', () => {
    expect(signaler({ parakeet: p(''), whisper: w('Bonjour'), duree: 5 })).toEqual(expect.arrayContaining(['vide', 'un_moteur_vide']))
    expect(signaler({ parakeet: p('Bonjour'), whisper: w(''), duree: 5 })).toEqual(['un_moteur_vide'])
  })
  it('hallucination Whisper sur un silence : divergence et court, le texte du livre reste celui de Parakeet', () => {
    const s = signaler({ parakeet: p('Oui.'), whisper: w('Thank you for watching'), duree: 1.5 })
    expect(s).toEqual(expect.arrayContaining(['divergence', 'court']))
  })
  it('sans Whisper, seuls vide, erreur et court sont possibles', () => {
    const s = signaler({ parakeet: p('Il dort.'), duree: 5 })
    expect(s).toEqual([])
  })
})

describe('priorite', () => {
  it('vide/erreur > divergence > court > rien', () => {
    expect(priorite([])).toBe(0)
    expect(priorite(['court'])).toBeGreaterThan(priorite([]))
    expect(priorite(['divergence'])).toBeGreaterThan(priorite(['court']))
    expect(priorite(['vide'])).toBeGreaterThan(priorite(['divergence']))
    expect(priorite(['erreur'])).toBe(priorite(['vide']))
    expect(priorite(['court', 'divergence'])).toBe(priorite(['divergence']))
  })
})
