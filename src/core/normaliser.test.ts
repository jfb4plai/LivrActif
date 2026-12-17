import { describe, it, expect } from 'vitest'
import { normaliserTexte } from './normaliser'

describe('normaliserTexte', () => {
  it('remplace les ligatures', () => {
    expect(normaliserTexte('conﬁons le ﬂux')).toBe('confions le flux')
  })
  it('retire l’espace avant virgule et point', () => {
    expect(normaliserTexte('mot , puis fin .')).toBe('mot, puis fin.')
  })
  it('garde l’espace avant ; : ! ?', () => {
    expect(normaliserTexte('Quoi ?')).toBe('Quoi ?')
    expect(normaliserTexte('Voici : oui ; non !')).toBe('Voici : oui ; non !')
  })
  it('réduit les espaces multiples et rogne', () => {
    expect(normaliserTexte('  a   b  ')).toBe('a b')
  })
  it('ne touche pas les apostrophes ni les guillemets', () => {
    expect(normaliserTexte('l’avenir « oui »')).toBe('l’avenir « oui »')
  })
})
