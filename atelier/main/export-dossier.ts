import { dirname, join } from 'node:path'
import { dossierSynchronise } from '../../src/core/dossier-synchronise'

/** Dossier proposé à l'enregistrement : le dernier choisi par l'enseignant, sinon un dossier dédié hors des dossiers de projet. */
export function dossierSortieSuggere(reglages: { dernierDossierExport?: string }, home: string): string {
  const memorise = reglages.dernierDossierExport
  return memorise && !dossierSynchronise(memorise) ? memorise : join(home, 'Documents', 'LivrActif-exports')
}

/** Dossier à retenir après un enregistrement : jamais un dossier synchronisé, pour que le choix suivant ne s'y rouvre pas. */
export function dossierAMemoriser(fichier: string): string | null {
  const dossier = dirname(fichier)
  return dossierSynchronise(dossier) ? null : dossier
}
