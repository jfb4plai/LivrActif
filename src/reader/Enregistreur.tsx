import { useEffect, useRef, useState } from 'react'

interface Props {
  voix?: Blob
  onChange(voix: Blob | undefined): void
  /** Appelé au moment de l'appui, pour faire taire ce qui joue avant d'ouvrir le micro. */
  avantEnregistrement?(): void
  /** Vrai de la demande du micro jusqu'à la remise de la voix : le formulaire attend avant d'enregistrer. */
  onEtat?(occupe: boolean): void
}

const DUREE_MAX_S = 180
const INDISPONIBLE = 'Le micro n’est pas disponible. Tu peux écrire ta note.'

const duree = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Une note dite à la voix. Le micro n'est ouvert que le temps de l'enregistrement. */
export function Enregistreur({ voix, onChange, avantEnregistrement, onEtat }: Props) {
  const [etat, setEtat] = useState<'repos' | 'demande' | 'cours'>('repos')
  const [secondes, setSecondes] = useState(0)
  const [echec, setEchec] = useState(false)
  const [adresse, setAdresse] = useState<string>()
  // Change quand le composant se ferme : une autorisation qui arrive ensuite est périmée.
  const essai = useRef(0)
  // Verrou immédiat : deux appuis avant le rendu suivant ouvriraient deux micros.
  const occupe = useRef(false)
  const session = useRef<{ recorder: MediaRecorder; couper(): void }>()
  // L'enregistrement se termine plus tard : toujours appeler la dernière fonction reçue.
  const rendre = useRef(onChange)
  rendre.current = onChange
  const signaler = useRef(onEtat)
  signaler.current = onEtat
  const possible = typeof MediaRecorder !== 'undefined'

  useEffect(() => {
    // Autre application ou écran verrouillé : le micro ne reste pas ouvert.
    const masquer = () => {
      if (document.visibilityState === 'hidden') arreter()
    }
    document.addEventListener('visibilitychange', masquer)
    return () => {
      document.removeEventListener('visibilitychange', masquer)
      essai.current++
      const s = session.current
      if (s) {
        // Fenêtre fermée : rien n'est rendu, le micro est coupé.
        s.recorder.onstop = s.recorder.onerror = s.recorder.ondataavailable = null
        try {
          if (s.recorder.state !== 'inactive') s.recorder.stop()
        } catch {
          // Rien à signaler : le composant disparaît.
        } finally {
          s.couper()
        }
        session.current = undefined
      }
      liberer()
      setEtat('repos')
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

  function liberer() {
    if (!occupe.current) return
    occupe.current = false
    signaler.current?.(false)
  }

  function terminer() {
    session.current?.couper()
    session.current = undefined
    liberer()
    setEtat('repos')
  }

  function abandonner() {
    terminer()
    setEchec(true)
  }

  async function demarrer() {
    if (occupe.current) return
    occupe.current = true
    signaler.current?.(true)
    const numero = essai.current
    setEchec(false)
    setEtat('demande')
    let flux: MediaStream | undefined
    const fermer = () => flux?.getTracks().forEach((t) => t.stop())
    try {
      avantEnregistrement?.()
      flux = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (numero !== essai.current) return fermer()
      if (document.visibilityState === 'hidden') {
        fermer()
        return terminer()
      }
      const recorder = new MediaRecorder(flux)
      const morceaux: Blob[] = []
      recorder.ondataavailable = (e) => morceaux.push(e.data)
      recorder.onstop = () => {
        const blob = new Blob(morceaux, { type: recorder.mimeType })
        if (blob.size === 0) return abandonner()
        try {
          rendre.current(blob)
        } finally {
          terminer()
        }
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
      if (numero === essai.current) abandonner()
    }
  }

  function arreter() {
    const s = session.current
    if (!s) return
    try {
      if (s.recorder.state !== 'inactive') s.recorder.stop()
    } catch {
      // L'événement « stop » ne viendra pas.
      abandonner()
    } finally {
      // Sans attendre « stop » : le micro se ferme dès l'appui.
      s.couper()
    }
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
