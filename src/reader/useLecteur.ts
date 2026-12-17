import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aplatirPhrases, type Livre } from '../core/format'
import type { Bibliotheque } from './bibliotheque'
import { useContexte } from './contexte'
import type { EtatLecteur, LecteurAudio } from './lecteur-audio'

export interface EtatUseLecteur {
  phraseCourante: number
  etat: EtatLecteur
  message?: string
  lire(i: number): void
  /** Place la phrase courante sans lancer le son (aller à un chapitre, retrouver un signet). */
  positionner(i: number): void
  pause(): void
  suivante(): void
  precedente(): void
  vitesse: number
  fixerVitesse(v: number): void
}

export function useLecteur(livre: Livre, bib: Bibliotheque, indexInitial = 0): EtatUseLecteur {
  const { creerLecteur, reglages, changerReglages } = useContexte()
  const phrases = useMemo(() => aplatirPhrases(livre), [livre])
  const lecteur = useRef<LecteurAudio | null>(null)
  const [phraseCourante, setPhraseCourante] = useState(indexInitial)
  const [etat, setEtat] = useState<EtatLecteur>('arret')
  const [message, setMessage] = useState<string | undefined>()
  const vitesse = useRef(reglages.vitesse)
  vitesse.current = reglages.vitesse

  useEffect(() => {
    const l = creerLecteur()
    lecteur.current = l
    l.charger(phrases, (i) => bib.audio(livre.id, i), livre.audios)
    l.onPhrase((i) => {
      setPhraseCourante(i)
      const p = phrases[i]
      if (p) void bib.enregistrerPosition(livre.id, p.id)
    })
    l.onEtat((e, m) => {
      setEtat(e)
      setMessage(e === 'erreur' ? m : undefined)
    })
    l.fixerVitesse(vitesse.current)
    return () => {
      l.pause()
      lecteur.current = null
    }
  }, [creerLecteur, bib, livre, phrases])

  useEffect(() => {
    lecteur.current?.fixerVitesse(reglages.vitesse)
  }, [reglages.vitesse])

  const lire = useCallback((i: number) => void lecteur.current?.lire(i), [])
  const positionner = useCallback(
    (i: number) => {
      const p = phrases[i]
      if (!p) return
      lecteur.current?.pause()
      setPhraseCourante(i)
      void bib.enregistrerPosition(livre.id, p.id)
    },
    [phrases, bib, livre.id],
  )
  const pause = useCallback(() => lecteur.current?.pause(), [])
  const suivante = useCallback(() => void lecteur.current?.suivante(), [])
  const precedente = useCallback(() => void lecteur.current?.precedente(), [])
  const fixerVitesse = useCallback((v: number) => changerReglages({ vitesse: v }), [changerReglages])

  return { phraseCourante, etat, message, lire, positionner, pause, suivante, precedente, vitesse: reglages.vitesse, fixerVitesse }
}
