import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { dossierSortieSuggere } from './export-dossier'

describe('dossierSortieSuggere', () => {
  it('propose Documents/LivrActif-exports quand rien n’est mémorisé', () => {
    expect(dossierSortieSuggere({}, '/Users/jf')).toBe(join('/Users/jf', 'Documents', 'LivrActif-exports'))
  })
  it('reprend le dernier dossier choisi par l’enseignant', () => {
    expect(dossierSortieSuggere({ dernierDossierExport: '/Volumes/CLE/livres' }, '/Users/jf')).toBe('/Volumes/CLE/livres')
  })
  it('ignore un dossier mémorisé vide', () => {
    expect(dossierSortieSuggere({ dernierDossierExport: '' }, '/Users/jf')).toBe(join('/Users/jf', 'Documents', 'LivrActif-exports'))
  })
})
