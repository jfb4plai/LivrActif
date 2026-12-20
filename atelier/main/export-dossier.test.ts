import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { dossierAMemoriser, dossierSortieSuggere } from './export-dossier'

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

describe('dossierSortieSuggere : dossier mémorisé devenu synchronisé', () => {
  it('ignore un dossier mémorisé qui est synchronisé et revient au dossier dédié', () => {
    expect(dossierSortieSuggere({ dernierDossierExport: '/Users/jf/Library/CloudStorage/OneDrive-Personnel' }, '/Users/jf')).toBe(join('/Users/jf', 'Documents', 'LivrActif-exports'))
  })
})

describe('dossierAMemoriser', () => {
  it('retient le dossier d’un fichier enregistré dans un dossier ordinaire', () => {
    expect(dossierAMemoriser('/Volumes/CLE/livres/Firmin-E01.zip')).toBe('/Volumes/CLE/livres')
  })
  it('ne retient pas un dossier synchronisé : le prochain choix ne doit pas s’y rouvrir', () => {
    expect(dossierAMemoriser('/Users/jf/Library/CloudStorage/OneDrive-Personnel/Firmin-E01.zip')).toBeNull()
    expect(dossierAMemoriser('/Users/jf/Dropbox/Firmin-E01.zip')).toBeNull()
  })
})
