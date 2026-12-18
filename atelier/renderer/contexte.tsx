import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Projet } from '../../src/core/assemblage'
import type { ApiAtelier } from './api'

export type Page = 'accueil' | 'transcription' | 'relecture' | 'export'

export interface EtatAtelier {
  api: ApiAtelier
  projet: Projet | null
  dossier: string | null
  page: Page
  aller(page: Page): void
  ouvrirProjet(dossier: string, projet: Projet): void
  /** Remplace le projet courant (correction, nouvelle passe...) sans le sauver : l'écran appelant s'en charge. */
  changerProjet(projet: Projet): void
}

const Contexte = createContext<EtatAtelier | null>(null)

export function FournisseurAtelier({ api, children }: { api: ApiAtelier; children: ReactNode }) {
  const [projet, setProjet] = useState<Projet | null>(null)
  const [dossier, setDossier] = useState<string | null>(null)
  const [page, aller] = useState<Page>('accueil')
  const etat = useMemo<EtatAtelier>(
    () => ({
      api, projet, dossier, page, aller,
      ouvrirProjet: (d, p) => { setDossier(d); setProjet(p) },
      changerProjet: setProjet,
    }),
    [api, projet, dossier, page],
  )
  return <Contexte.Provider value={etat}>{children}</Contexte.Provider>
}

export function useAtelier(): EtatAtelier {
  const e = useContext(Contexte)
  if (!e) throw new Error('useAtelier : fournisseur manquant.')
  return e
}
