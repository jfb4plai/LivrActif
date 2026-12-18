import { describe, it, expect } from 'vitest'
import { appliquerDictionnaire, lireDictionnaire } from './dictionnaire'

describe('lireDictionnaire', () => {
  it('lit « correct,variante,variante » avec guillemets CSV', () => {
    const d = lireDictionnaire('Firmin,Fermin,Fermaine\n"Savage, Sam",Sam Sauvage\n\n  \n')
    expect(d).toEqual([
      { correct: 'Firmin', variantes: ['Fermin', 'Fermaine'] },
      { correct: 'Savage, Sam', variantes: ['Sam Sauvage'] },
    ])
  })
  it('gère les fins de ligne Windows, les guillemets doublés et les champs vides', () => {
    const d = lireDictionnaire('A,"b ""c""",,d\r\nSeul\r\n')
    expect(d).toEqual([{ correct: 'A', variantes: ['b "c"', 'd'] }, { correct: 'Seul', variantes: [] }])
  })
})

describe('appliquerDictionnaire', () => {
  const d = [{ correct: 'Firmin', variantes: ['Fermin', 'Fermaine'] }]
  it('remplace un mot entier en respectant la casse initiale', () => {
    expect(appliquerDictionnaire('fermin dort', d)).toBe('firmin dort')
    expect(appliquerDictionnaire('Fermin dort, dit Fermaine.', d)).toBe('Firmin dort, dit Firmin.')
  })
  it('ne touche pas un mot plus long', () => {
    expect(appliquerDictionnaire('Fermine et Ferminal', d)).toBe('Fermine et Ferminal')
  })
  it('traite une variante à plusieurs mots et des caractères spéciaux littéralement', () => {
    expect(appliquerDictionnaire('Sam Sauvage (a.k.a.) rit', [{ correct: 'Sam', variantes: ['Sam Sauvage', 'a.k.a.'] }])).toBe('Sam (sam) rit')
  })
  it('sans dictionnaire, rend le texte tel quel', () => {
    expect(appliquerDictionnaire('rien', [])).toBe('rien')
  })
})
