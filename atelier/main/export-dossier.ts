import { join } from 'node:path'

/** Dossier proposé à l'enregistrement : le dernier choisi par l'enseignant, sinon un dossier dédié hors des dossiers de projet. */
export function dossierSortieSuggere(reglages: { dernierDossierExport?: string }, home: string): string {
  return reglages.dernierDossierExport || join(home, 'Documents', 'LivrActif-exports')
}
