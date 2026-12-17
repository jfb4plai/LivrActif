import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Bibliotheque } from './bibliotheque'
import { LecteurAudio, type AudioLike } from './lecteur-audio'
import { chargerReglages, enregistrerReglages, variablesCss, type Reglages } from './reglages'

interface Contexte {
  bib: Bibliotheque
  reglages: Reglages
  changerReglages(partiel: Partial<Reglages>): void
  /** Remplaçable dans les tests pour injecter un faux lecteur audio. */
  creerLecteur(): LecteurAudio
}

const Ctx = createContext<Contexte | null>(null)

export function creerLecteurNavigateur(): LecteurAudio {
  return new LecteurAudio({
    creerAudio: () => new Audio() as unknown as AudioLike,
    urlDe: (b) => URL.createObjectURL(b),
    revoquer: (u) => URL.revokeObjectURL(u),
    planifier: (f) => {
      const id = requestAnimationFrame(f)
      return () => cancelAnimationFrame(id)
    },
  })
}

export function Fournisseur({ bib, creerLecteur = creerLecteurNavigateur, children }: {
  bib: Bibliotheque
  creerLecteur?: () => LecteurAudio
  children: ReactNode
}) {
  const [reglages, setReglages] = useState<Reglages>(() => chargerReglages())

  // Les variables de lecture sont posées sur l'élément racine : tout l'écran de lecture les hérite.
  useEffect(() => {
    for (const [nom, valeur] of Object.entries(variablesCss(reglages))) document.documentElement.style.setProperty(nom, valeur)
  }, [reglages])

  const changerReglages = useCallback((partiel: Partial<Reglages>) => {
    setReglages((avant) => {
      const apres = { ...avant, ...partiel }
      enregistrerReglages(apres)
      return apres
    })
  }, [])

  const valeur = useMemo(() => ({ bib, reglages, changerReglages, creerLecteur }), [bib, reglages, changerReglages, creerLecteur])
  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>
}

export function useContexte(): Contexte {
  const c = useContext(Ctx)
  if (!c) throw new Error('useContexte doit être utilisé dans un <Fournisseur>.')
  return c
}
