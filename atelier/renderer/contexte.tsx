import { createContext, useContext, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { idDuProjet, type Projet } from '../../src/core/assemblage'
import type { ApiAtelier } from './api'

export type Page = 'accueil' | 'transcription' | 'relecture' | 'voix' | 'export'

export interface EtatAtelier {
  api: ApiAtelier
  projet: Projet | null
  dossier: string | null
  page: Page
  aller(page: Page): void
  ouvrirProjet(dossier: string, projet: Projet): void
  /** Remplace le projet courant (correction, nouvelle passe...) sans le sauver : l'écran appelant s'en charge. */
  changerProjet(projet: Projet): void
  /** Vrai tant qu'une fabrication de voix tourne (même si l'écran Voix a été quitté) : les étapes et les réglages sont alors verrouillés. */
  fabrication: boolean
  marquerFabrication(enCours: boolean): void
  /** Projet et dossier ouverts MAINTENANT (lus après un await, pour savoir si le résultat d'un calcul long est encore pour le projet courant). */
  courant: MutableRefObject<{ idProjet: string | null; dossier: string | null }>
}

const Contexte = createContext<EtatAtelier | null>(null)

export function FournisseurAtelier({ api, children, initial }: { api: ApiAtelier; children: ReactNode; initial?: { projet: Projet; dossier: string; page?: Page } }) {
  const [projet, setProjet] = useState<Projet | null>(initial?.projet ?? null)
  const [dossier, setDossier] = useState<string | null>(initial?.dossier ?? null)
  const [page, aller] = useState<Page>(initial?.page ?? 'accueil')
  const [fabrication, marquerFabrication] = useState(false)
  const courant = useRef<{ idProjet: string | null; dossier: string | null }>({ idProjet: null, dossier: null })
  courant.current = { idProjet: projet ? idDuProjet(projet) : null, dossier }
  const etat = useMemo<EtatAtelier>(
    () => ({
      api, projet, dossier, page, aller,
      ouvrirProjet: (d, p) => { setDossier(d); setProjet(p) },
      changerProjet: setProjet,
      fabrication, marquerFabrication, courant,
    }),
    [api, projet, dossier, page, fabrication],
  )
  return <Contexte.Provider value={etat}>{children}</Contexte.Provider>
}

export function useAtelier(): EtatAtelier {
  const e = useContext(Contexte)
  if (!e) throw new Error('useAtelier : fournisseur manquant.')
  return e
}
