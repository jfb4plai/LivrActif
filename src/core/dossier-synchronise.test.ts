import { describe, it, expect } from 'vitest'
import { dossierSynchronise } from './dossier-synchronise'

describe('dossierSynchronise', () => {
  it.each([
    ['/Users/jf/Library/CloudStorage/OneDrive-Personnel/claude-workspace/f.zip', 'OneDrive'],
    ['/Users/jf/Library/CloudStorage/GoogleDrive-jf@exemple.be/Mon Drive/f.zip', 'Google Drive'],
    ['/Users/jf/Library/CloudStorage/Dropbox/f.zip', 'Dropbox'],
    ['/Users/jf/Dropbox/livres/f.zip', 'Dropbox'],
    ['/Users/jf/Library/Mobile Documents/com~apple~CloudDocs/livres/f.zip', 'iCloud Drive'],
    ['C:\\Users\\jf\\OneDrive\\Documents\\f.zip', 'OneDrive'],
    ['C:\\Users\\jf\\OneDrive - Ecole\\f.zip', 'OneDrive'],
    ['C:\\Users\\jf\\Dropbox\\f.zip', 'Dropbox'],
    ['C:\\Users\\jf\\Google Drive\\f.zip', 'Google Drive'],
  ])('%s est synchronisé par %s', (chemin, service) => {
    expect(dossierSynchronise(chemin)).toBe(service)
  })

  it.each([
    '/Users/jf/Documents/LivrActif-exports/f.zip',
    '/Volumes/CLE-USB/f.zip',
    'C:\\Users\\jf\\Documents\\LivrActif-exports\\f.zip',
    '/Users/jf/Documents/Dropbox-notes-sur-le-livre/f.zip',
    '/Users/jf/Documents/MonOneDrive.txt',
  ])('%s n’est pas synchronisé', (chemin) => {
    expect(dossierSynchronise(chemin)).toBeNull()
  })
})
