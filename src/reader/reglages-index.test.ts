import { describe, it, expect } from 'vitest'
import { chercherReglages, REGLAGES_CHERCHABLES } from './reglages-index'

const cibles = (q: string) => chercherReglages(q).map((r) => r.cible)

describe('recherche d’un réglage par nom ou par idée', () => {
  it('chaque réglage a un nom, une cible unique et des mots-clés', () => {
    const toutes = REGLAGES_CHERCHABLES.map((r) => r.cible)
    expect(new Set(toutes).size).toBe(toutes.length)
    for (const r of REGLAGES_CHERCHABLES) {
      expect(r.nom).not.toBe('')
      expect(r.motsCles.length).toBeGreaterThan(2)
    }
    expect(toutes).toEqual(expect.arrayContaining([
      'reg-police', 'reg-taille', 'reg-interligne', 'reg-lettres', 'reg-mots', 'reg-fond', 'reg-phrase',
      'reg-defilement', 'reg-ancrage', 'reg-une-phrase', 'vitesse', 'aide-appareil',
    ]))
  })

  it.each([
    ['taille', 'reg-taille'],
    ['trop petit', 'reg-taille'],
    ['Agrandir', 'reg-taille'],
    ['police dyslexie', 'reg-police'],
    ['les lignes se mélangent', 'reg-interligne'],
    ['lettres collées', 'reg-lettres'],
    ['mots collés', 'reg-mots'],
    ['ça éblouit', 'reg-fond'],
    ['ARDOISE', 'reg-phrase'],
    ['surligné', 'reg-phrase'],
    ['le texte bouge', 'reg-defilement'],
    ['position', 'reg-ancrage'],
    ['je veux me concentrer', 'reg-une-phrase'],
    ['trop vite', 'vitesse'],
    ['ralentir la voix', 'vitesse'],
    ['voiceover', 'aide-appareil'],
    ['lecteur d’écran', 'aide-appareil'],
  ])('« %s » trouve %s en premier', (q, cible) => {
    expect(cibles(q)[0]).toBe(cible)
  })

  it('une idée peut mener à plusieurs réglages', () => {
    const c = cibles('mes yeux fatiguent')
    expect(c).toContain('reg-defilement')
    expect(c).toContain('reg-une-phrase')
  })

  it('ignore les accents, les majuscules, les pluriels et les mots vides', () => {
    expect(cibles('ECRAN du lecteur')).toContain('aide-appareil')
    expect(cibles('les grandes lettres')[0]).toBeDefined()
    expect(cibles('trop de')).toEqual([])
  })

  it('rien trouvé pour un mot inconnu ou trop court, au plus 4 réponses', () => {
    expect(cibles('xyzxyz')).toEqual([])
    expect(cibles('ab')).toEqual([])
    expect(cibles('')).toEqual([])
    expect(chercherReglages('lettres mots texte fond couleur taille vitesse').length).toBeLessThanOrEqual(4)
  })
})
