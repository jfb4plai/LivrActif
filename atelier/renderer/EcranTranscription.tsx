import { useCallback, useEffect, useRef, useState } from 'react'
import { ErreurHandy, type Moteur } from '../../src/core/handy'
import type { Progression } from '../../src/core/transcription'
import { useAtelier } from './contexte'
import { lancerPasse } from './transcrire'

const MIN_CLIPS_POUR_ESTIMER = 20
const nombre = (n: number) => n.toLocaleString('fr-FR')

function dureeRestante(secondes: number): string {
  const minutes = Math.max(1, Math.round(secondes / 60))
  if (minutes < 60) return `environ ${minutes} min restantes`
  return `environ ${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min restantes`
}

export function EcranTranscription() {
  const { api, projet: projetCourant, dossier, changerProjet, aller } = useAtelier()
  const projet = projetCourant?.kind === 'daisy-audio' ? projetCourant : null
  const [enCours, setEnCours] = useState<Moteur | null>(null)
  const [progression, setProgression] = useState<Progression | null>(null)
  const [reste, setReste] = useState<string | null>(null)
  const [arret, setArret] = useState(false)
  const [bilan, setBilan] = useState<{ faits: number; erreurs: number; interrompu: boolean } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [parakeetFini, setParakeetFini] = useState(false)
  const controleur = useRef<AbortController | null>(null)

  const total = projet?.daisy.clips.length ?? 0
  const verifierJournal = useCallback(async () => {
    if (!projet || !dossier) return
    const ids = new Set((await api.journal(dossier).lire()).filter((r) => r.moteur === 'parakeet').map((r) => r.id))
    setParakeetFini(total > 0 && projet.daisy.clips.every((c) => ids.has(c.id)))
  }, [api, projet, dossier, total])
  useEffect(() => void verifierJournal(), [verifierJournal])

  if (projetCourant?.kind === 'epub') return <p className="plai-empty" style={{ padding: '1.5rem' }}>Cet écran n’est pas encore disponible pour un livre EPUB.</p>
  if (!projet || !dossier) return <p className="plai-empty" style={{ padding: '1.5rem' }}>Ouvrez d’abord un livre depuis l’accueil.</p>

  async function lancer(moteur: Moteur) {
    if (!projet || !dossier) return
    setErreur(null)
    setBilan(null)
    setArret(false)
    setReste(null)
    setEnCours(moteur)
    const deja = (await api.journal(dossier).lire()).filter((r) => r.moteur === moteur && !r.erreur).length
    setProgression({ moteur, faits: deja, total, erreurs: 0, fichier: '' })
    const debut = Date.now()
    controleur.current = new AbortController()
    try {
      const r = await lancerPasse(moteur, projet, dossier, api, {
        signal: controleur.current.signal,
        progression: (p) => {
          setProgression(p)
          const faitsCePassage = p.faits - deja
          // Estimation à partir du temps réellement observé, jamais avant 20 clips.
          if (faitsCePassage >= MIN_CLIPS_POUR_ESTIMER) setReste(dureeRestante(((Date.now() - debut) / faitsCePassage) * (p.total - p.faits) / 1000))
        },
      })
      changerProjet(r.projet)
      setBilan(r.resultat)
      await verifierJournal()
    } catch (e) {
      setErreur(
        e instanceof ErreurHandy && e.cause_ === 'introuvable'
          ? 'Handy ne répond plus. Si l’image Handy est éjectée, montez-la puis reprenez.'
          : `La transcription s’est arrêtée : ${(e as Error).message}`,
      )
    } finally {
      setEnCours(null)
      setReste(null)
      controleur.current = null
    }
  }

  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
  return (
    <section className="plai-container" style={{ padding: '1.5rem', maxWidth: 760 }}>
      <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28 }}>Transcrire {projet.daisy.titre}</h2>
      <p style={aide}>{nombre(total)} phrases à transcrire. Le texte du livre vient de Parakeet. Whisper donne un second avis, qui aide à repérer les phrases douteuses.</p>

      <div className="plai-card" style={{ margin: '1rem 0' }}>
        <button type="button" className="plai-btn" disabled={enCours !== null} onClick={() => void lancer('parakeet')}>1. Transcrire avec Parakeet (le texte du livre)</button>
        <p style={aide}>Un livre transcrit par Parakeet est déjà utilisable. Vous pouvez arrêter et reprendre : rien n’est refait.</p>
        <button type="button" className="plai-btn" style={{ marginTop: 16 }} disabled={enCours !== null || !parakeetFini} onClick={() => void lancer('whisper')}>2. Second avis avec Whisper (facultatif)</button>
        <p style={aide}>{parakeetFini ? 'Whisper ne change pas le texte du livre : il signale les phrases où il n’est pas d’accord.' : 'Disponible quand la passe Parakeet est terminée.'}</p>
      </div>

      {enCours && progression && (
        <div className="plai-card" style={{ margin: '1rem 0' }} role="status">
          <p><strong>{enCours === 'parakeet' ? 'Parakeet' : 'Whisper'}</strong> : {nombre(progression.faits)} sur {nombre(progression.total)} phrases</p>
          <progress aria-label="Avancement de la transcription" style={{ width: '100%' }} value={progression.faits} max={progression.total} />
          {reste && <p>{reste}</p>}
          {progression.erreurs > 0 && <p>{progression.erreurs} en erreur pour l’instant.</p>}
          <button type="button" className="plai-btn-ghost" style={{ marginTop: 8 }} disabled={arret} onClick={() => { setArret(true); controleur.current?.abort() }}>Arrêter</button>
          {arret && <p style={aide}>Arrêt en cours. Rien n’est perdu, la reprise continue où l’arrêt est survenu.</p>}
        </div>
      )}

      {erreur && <p role="alert" className="plai-error">{erreur}</p>}

      {bilan && (
        <div className="plai-card" style={{ margin: '1rem 0' }} role="status">
          <p>{bilan.interrompu ? 'Passe interrompue.' : 'Passe terminée.'} {nombre(bilan.faits)} phrases traitées.</p>
          {bilan.erreurs > 0 && <p>{bilan.erreurs} {bilan.erreurs > 1 ? 'phrases en erreur' : 'phrase en erreur'} : relancez la passe pour les retenter.</p>}
          <button type="button" className="plai-btn" style={{ marginTop: 8 }} onClick={() => aller('relecture')}>Passer à la relecture</button>
        </div>
      )}
    </section>
  )
}
