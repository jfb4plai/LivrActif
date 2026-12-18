import { describe, it, expect } from 'vitest'
import { chargerReglages, enregistrerReglages, REGLAGES_DEFAUT, LIMITES, variablesCss, type Reglages } from './reglages'
import { rapportContraste } from './contraste'

const stock = (valeur: string | null) => ({ getItem: (k: string) => (k === 'livractif.reglages' ? valeur : null) })

describe('réglages de lecture', () => {
  it('valeurs par défaut sans stockage', () => {
    expect(chargerReglages(stock(null))).toEqual(REGLAGES_DEFAUT)
    expect(REGLAGES_DEFAUT).toEqual({ police: 'systeme', taille: 20, interligne: 1.6, fond: 'clair', phrase: 'ambre', vitesse: 1 })
  })

  it('recharge ce qui a été enregistré', () => {
    let vu = ''
    const r: Reglages = { police: 'lexend', taille: 28, interligne: 2, fond: 'creme', phrase: 'bleu', vitesse: 0.8 }
    enregistrerReglages(r, { setItem: (k, v) => { expect(k).toBe('livractif.reglages'); vu = v } })
    expect(chargerReglages(stock(vu))).toEqual(r)
  })

  it('rabat une valeur hors bornes sur la borne', () => {
    const r = chargerReglages(stock(JSON.stringify({ taille: 99, interligne: 0.1, vitesse: 5 })))
    expect(r.taille).toBe(LIMITES.taille.max)
    expect(r.interligne).toBe(LIMITES.interligne.min)
    expect(r.vitesse).toBe(LIMITES.vitesse.max)
    expect(chargerReglages(stock(JSON.stringify({ taille: 4 }))).taille).toBe(LIMITES.taille.min)
    expect(LIMITES.taille.min).toBeGreaterThanOrEqual(16)
  })

  it('ignore un JSON invalide et rend les défauts', () => {
    expect(chargerReglages(stock('{pas du json'))).toEqual(REGLAGES_DEFAUT)
    expect(chargerReglages(stock('42'))).toEqual(REGLAGES_DEFAUT)
    expect(chargerReglages(stock('null'))).toEqual(REGLAGES_DEFAUT)
  })

  it('ignore une police, un fond ou un nombre inconnus champ par champ', () => {
    const r = chargerReglages(stock(JSON.stringify({ police: 'comic', fond: 'rose', phrase: 'fluo', taille: 'grand', vitesse: 1.2 })))
    expect(r).toEqual({ ...REGLAGES_DEFAUT, vitesse: 1.2 })
  })

  it('variablesCss donne des px pour la taille', () => {
    const v = variablesCss({ ...REGLAGES_DEFAUT, taille: 24, interligne: 1.8 })
    expect(v['--lecture-taille']).toBe('24px')
    expect(v['--lecture-interligne']).toBe('1.8')
    expect(v['--lecture-police']).toContain('system-ui')
  })

  it('chaque police a sa pile de secours', () => {
    expect(variablesCss({ ...REGLAGES_DEFAUT, police: 'opendyslexic' })['--lecture-police']).toMatch(/OpenDyslexic.*sans-serif/)
    expect(variablesCss({ ...REGLAGES_DEFAUT, police: 'atkinson' })['--lecture-police']).toMatch(/Atkinson Hyperlegible.*sans-serif/)
    expect(variablesCss({ ...REGLAGES_DEFAUT, police: 'lexend' })['--lecture-police']).toMatch(/Lexend.*sans-serif/)
  })

  it('le fond sombre change la couleur du texte', () => {
    const clair = variablesCss({ ...REGLAGES_DEFAUT, fond: 'clair' })
    const sombre = variablesCss({ ...REGLAGES_DEFAUT, fond: 'sombre' })
    expect(sombre['--lecture-fond']).not.toBe(clair['--lecture-fond'])
    expect(sombre['--lecture-texte']).not.toBe(clair['--lecture-texte'])
  })

  it('ne plante pas quand le stockage refuse (navigation privée)', () => {
    expect(() => enregistrerReglages(REGLAGES_DEFAUT, { setItem: () => { throw new DOMException('plein', 'QuotaExceededError') } })).not.toThrow()
    expect(chargerReglages({ getItem: () => { throw new Error('bloqué') } })).toEqual(REGLAGES_DEFAUT)
  })

  it('ancien enregistrement sans couleur de phrase : couleur par défaut', () => {
    const r = chargerReglages(stock(JSON.stringify({ police: 'lexend', fond: 'jaune' })))
    expect(r.phrase).toBe('ambre')
    expect(r.fond).toBe('jaune')
  })

  it('la phrase lue expose fond, texte et contour en variables CSS', () => {
    const v = variablesCss({ ...REGLAGES_DEFAUT, phrase: 'vert' })
    expect(v['--lecture-phrase']).toBe('#bbf7d0')
    expect(v['--lecture-phrase-texte']).toMatch(/^#/)
    expect(v['--lecture-contour']).toMatch(/^#/)
  })
})

// Contraste : toutes les combinaisons possibles (couleur de phrase × fond de page) doivent rester lisibles.
const PHRASES = ['ambre', 'bleu', 'vert', 'rose', 'gris'] as const
const FONDS = ['clair', 'creme', 'jaune', 'sombre'] as const
describe('contraste de la phrase lue (WCAG 2.x)', () => {
  for (const phrase of PHRASES) {
    for (const fond of FONDS) {
      const v = variablesCss({ ...REGLAGES_DEFAUT, phrase, fond })
      it(`${phrase} sur fond ${fond} : texte >= 7:1 (AAA) sur la phrase, contour >= 3:1 sur la page`, () => {
        expect(rapportContraste(v['--lecture-phrase-texte'], v['--lecture-phrase'])).toBeGreaterThanOrEqual(7)
        expect(rapportContraste(v['--lecture-contour'], v['--lecture-fond'])).toBeGreaterThanOrEqual(3)
      })
    }
  }
  for (const fond of FONDS) {
    it(`texte de page sur fond ${fond} >= 7:1`, () => {
      const v = variablesCss({ ...REGLAGES_DEFAUT, fond })
      expect(rapportContraste(v['--lecture-texte'], v['--lecture-fond'])).toBeGreaterThanOrEqual(7)
    })
  }
})
