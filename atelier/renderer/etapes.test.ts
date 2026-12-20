import { describe, expect, it } from 'vitest'
import { etapesPour } from './etapes'

const noms = (k: Parameters<typeof etapesPour>[0]) => etapesPour(k).map((e) => e.nom)

describe('etapesPour', () => {
  it('DAISY : Accueil, Transcrire, Relire, Exporter', () => {
    expect(noms('daisy-audio')).toEqual(['Accueil', 'Transcrire', 'Relire', 'Exporter'])
    expect(noms(undefined)).toEqual(['Accueil', 'Transcrire', 'Relire', 'Exporter'])
  })
  it('EPUB : Accueil, Relire, Voix, Exporter', () => {
    expect(noms('epub')).toEqual(['Accueil', 'Relire', 'Voix', 'Exporter'])
    expect(etapesPour('epub').map((e) => e.page)).toEqual(['accueil', 'relecture', 'voix', 'export'])
  })
})
