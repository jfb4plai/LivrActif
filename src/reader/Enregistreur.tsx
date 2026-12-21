import { useEffect, useRef, useState } from 'react'

interface Props {
  voix?: Blob
  onChange(voix: Blob | undefined): void
  /** Appelé au moment de l'appui, pour faire taire ce qui joue avant d'ouvrir le micro. */
  avantEnregistrement?(): void
}

const DUREE_MAX_S = 180
const INDISPONIBLE = 'Le micro n’est pas disponible. Tu peux écrire ta note.'

const duree = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Une note dite à la voix. Le micro n'est ouvert que le temps de l'enregistrement. */
export function Enregistreur({ voix, onChange, avantEnregistrement }: Props) {
  const [etat, setEtat] = useState<'repos' | 'demande' | 'cours'>('repos')
  const [secondes, setSecondes] = useState(0)
  const [echec, setEchec] = useState(false)
  const [adresse, setAdresse] = useState<string>()
  const monte = useRef(true)
  // Verrou immédiat : deux appuis avant le rendu suivant ouvriraient deux micros.
  const occupe = useRef(false)
  const session = useRef<{ recorder: MediaRecorder; couper(): void }>()
  // L'enregistrement se termine plus tard : toujours appeler la dernière fonction reçue.
  const rendre = useRef(onChange)
  rendre.current = onChange
  const possible = typeof MediaRecorder !== 'undefined'

  useEffect(() => {
    monte.current = true
    return () => {
      monte.current = false
      const s = session.current
      if (!s) return
      // Fenêtre fermée : rien n'est rendu, le micro est coupé.
      s.recorder.onstop = s.recorder.onerror = s.recorder.ondataavailable = null
      if (s.recorder.state !== 'inactive') s.recorder.stop()
      s.couper()
    }
  }, [])

  useEffect(() => {
    if (!voix) return
    const url = URL.createObjectURL(voix)
    setAdresse(url)
    return () => {
      URL.revokeObjectURL(url)
      setAdresse(undefined)
    }
  }, [voix])

  function terminer() {
    session.current?.couper()
    session.current = undefined
    occupe.current = false
    setEtat('repos')
  }

  function abandonner() {
    terminer()
    setEchec(true)
  }

  async function demarrer() {
    if (occupe.current) return
    occupe.current = true
    setEchec(false)
    setEtat('demande')
    let flux: MediaStream | undefined
    const fermer = () => flux?.getTracks().forEach((t) => t.stop())
    try {
      avantEnregistrement?.()
      flux = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!monte.current) return fermer()
      const recorder = new MediaRecorder(flux)
      const morceaux: Blob[] = []
      recorder.ondataavailable = (e) => morceaux.push(e.data)
      recorder.onstop = () => {
        const blob = new Blob(morceaux, { type: recorder.mimeType })
        if (blob.size === 0) return abandonner()
        terminer()
        rendre.current(blob)
      }
      recorder.onerror = () => {
        // Après une erreur, le navigateur envoie encore « stop » : ne pas garder un son tronqué.
        recorder.onstop = recorder.ondataavailable = null
        abandonner()
      }
      recorder.start()
      const debut = Date.now()
      const horloge = setInterval(() => setSecondes(Math.floor((Date.now() - debut) / 1000)), 1000)
      const limite = setTimeout(arreter, DUREE_MAX_S * 1000)
      session.current = {
        recorder,
        couper() {
          clearInterval(horloge)
          clearTimeout(limite)
          fermer()
        },
      }
      setSecondes(0)
      setEtat('cours')
    } catch {
      fermer()
      if (monte.current) abandonner()
    }
  }

  function arreter() {
    const s = session.current
    if (!s) return
    if (s.recorder.state !== 'inactive') s.recorder.stop()
    // Sans attendre « stop » : le micro se ferme dès l'appui.
    s.couper()
  }

  if (!possible && !voix) return null

  const demande = etat === 'demande'
  return (
    <div style={{ marginTop: 8 }}>
      {etat === 'cours' ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span role="timer">Enregistrement : {duree(secondes)}</span>
          <button className="plai-btn" type="button" onClick={arreter}>Arrêter</button>
        </div>
      ) : voix ? (
        <>
          <audio controls src={adresse} aria-label="Ma voix" style={{ width: '100%' }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {possible && <button className="plai-btn-ghost" type="button" disabled={demande} onClick={() => void demarrer()}>Recommencer</button>}
            <button className="plai-btn-ghost" type="button" disabled={demande} onClick={() => onChange(undefined)}>Retirer ma voix</button>
          </div>
        </>
      ) : (
        <button className="plai-btn-ghost" type="button" disabled={demande} onClick={() => void demarrer()}>Enregistrer ma voix</button>
      )}
      {possible && <p style={{ color: 'var(--text2)', marginTop: 4 }}>Ta voix reste sur cet appareil. 3 minutes au plus.</p>}
      {echec && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>{INDISPONIBLE}</p>}
    </div>
  )
}
