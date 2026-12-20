/**
 * Reconnaît, d'après le seul chemin, un dossier que OneDrive, iCloud Drive, Dropbox ou Google Drive copie sur Internet.
 * Heuristique : elle ne voit pas un dossier synchronisé placé ailleurs que dans l'emplacement habituel du service.
 */
export function dossierSynchronise(chemin: string): string | null {
  const segments = chemin.replace(/\\/g, '/').split('/').filter(Boolean)
  for (const [i, s] of segments.entries()) {
    if (/^onedrive(?:$|[ -])/i.test(s)) return 'OneDrive'
    if (/^googledrive-/i.test(s) || /^google drive$/i.test(s)) return 'Google Drive'
    if (/^dropbox(?: \(.*\))?$/i.test(s)) return 'Dropbox'
    if (/^icloud drive$/i.test(s) || (s === 'Mobile Documents' && /^com~apple~clouddocs$/i.test(segments[i + 1] ?? ''))) return 'iCloud Drive'
  }
  return null
}
