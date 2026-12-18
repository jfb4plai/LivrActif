import { describe, it, expect } from 'vitest'
import { rapportContraste } from './contraste'

describe('rapport de contraste WCAG', () => {
  it('noir sur blanc = 21, identique = 1, symétrique', () => {
    expect(rapportContraste('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(rapportContraste('#fde68a', '#fde68a')).toBeCloseTo(1, 5)
    expect(rapportContraste('#0f6e56', '#ffffff')).toBeCloseTo(rapportContraste('#ffffff', '#0f6e56'), 10)
  })
  it('valeur connue : vert PLAI sur blanc ≈ 6,2', () => {
    expect(rapportContraste('#0f6e56', '#ffffff')).toBeCloseTo(6.2, 1)
  })
  it('accepte #abc court', () => {
    expect(rapportContraste('#000', '#fff')).toBeCloseTo(21, 1)
  })
})
