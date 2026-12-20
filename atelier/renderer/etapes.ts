import type { Projet } from '../../src/core/assemblage'
import type { Page } from './contexte'

/** Étapes de la barre selon la sorte de projet ; sans projet : parcours DAISY (le plus ancien). */
export function etapesPour(kind: Projet['kind'] | undefined): { page: Page; nom: string }[] {
  if (kind === 'epub') {
    return [
      { page: 'accueil', nom: 'Accueil' },
      { page: 'relecture', nom: 'Relire' },
      { page: 'voix', nom: 'Voix' },
      { page: 'export', nom: 'Exporter' },
    ]
  }
  return [
    { page: 'accueil', nom: 'Accueil' },
    { page: 'transcription', nom: 'Transcrire' },
    { page: 'relecture', nom: 'Relire' },
    { page: 'export', nom: 'Exporter' },
  ]
}
