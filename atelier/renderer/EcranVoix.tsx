import { useEffect, useMemo, useRef, useState } from 'react'
import type { ProjetEpub } from '../../src/core/assemblage'
import type { EncodeurMp3 } from '../../src/core/audio-chapitre'
import { estMuet, lireWav } from '../../src/core/piper'
import { pourLaVoix } from '../../src/core/prononciation'
import { chapitresAFabriquer } from './etat-voix'
import { useAtelier } from './contexte'
import { jouerWav } from './lecteur-clip'
import { PanneauPrononciation } from './PanneauPrononciation'
import { ErreurSynthese, synthetiserLivre } from './synthese'

interface EtatPiper { programme: string | null; modele: string | null; locuteur: number; essais: string[] }
const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
const VITESSE_MIN = 0.5
const VITESSE_MAX = 1.5

const nomDuModele = (m: string | null) => m?.split(/[\\/]/).pop()?.replace(/\.onnx$/i, '') ?? null
const chapitres = (n: number) => `${n} ${n > 1 ? 'chapitres' : 'chapitre'}`

/** `jouer` et `encoder` sont injectables pour les tests ; par défaut : lecteur du navigateur et lamejs. */
export function EcranVoix({ jouer = jouerWav, encoder }: { jouer?: (wav: Uint8Array) => { arreter(): void }; encoder?: EncodeurMp3 }) {
  const { api, projet, dossier, changerProjet, aller } = useAtelier()
  const [piper, setPiper] = useState<EtatPiper | null>(null)
  const [phrase, setPhrase] = useState<string | null>(null)
  const [vitesseSaisie, setVitesseSaisie] = useState('1')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [fiche, setFiche] = useState<{ chapitre: number; total: number } | null>(null)
  const [resultat, setResultat] = useState<string | null>(null)
  const [essaiEnCours, setEssaiEnCours] = useState(false)
  const arret = useRef<AbortController | null>(null)
  const lecture = useRef<{ arreter(): void } | null>(null)

  useEffect(() => { void api.piper().then(setPiper, (e) => setErreur(`Réglage de Piper illisible : ${(e as Error).message}`)) }, [api])
  useEffect(() => () => { lecture.current?.arreter(); arret.current?.abort() }, [])

  const epub = projet?.kind === 'epub' ? projet : null
  const premiere = useMemo(
    () => epub?.livre.chapitres.flatMap((c) => c.phrases).find((p) => !estMuet(p.texte))?.texte ?? '',
    [epub?.livre],
  )
  if (!epub || !dossier) return <p className="plai-empty" style={{ padding: '1.5rem' }}>Ouvrez d’abord un livre EPUB depuis l’accueil.</p>

  const vitesse = Number(vitesseSaisie.replace(',', '.'))
  const vitesseValide = vitesseSaisie.trim() !== '' && Number.isFinite(vitesse) && vitesse >= VITESSE_MIN && vitesse <= VITESSE_MAX
  const modele = nomDuModele(piper?.modele ?? null)
  let blocage: string | null = null
  if (piper && !piper.programme) blocage = `Piper est introuvable. Emplacements essayés : ${piper.essais.length > 0 ? piper.essais.join(', ') : '(aucun)'}. Indiquez le programme dans les réglages de Piper.`
  else if (piper && !piper.modele) blocage = 'Le modèle de voix n’est pas indiqué. Indiquez le fichier .onnx dans les réglages de Piper.'
  const pret = piper !== null && blocage === null && vitesseValide
  const texteEssai = phrase ?? premiere
  const aFaire = chapitresAFabriquer(epub)
  const total = epub.livre.chapitres.length

  async function enregistrer(p: ProjetEpub) {
    changerProjet(p)
    try {
      await api.sauverProjet(dossier!, p)
    } catch (e) {
      setErreur(`Le projet n’a pas pu être enregistré : ${(e as Error).message}`)
    }
  }

  // Synthèse d'un texte isolé (un « chapitre » d'une phrase) puis lecture ; ne touche jamais au livre.
  async function ecouter(texte: string) {
    if (!epub) return
    setErreur(null)
    const dit = pourLaVoix(texte, epub.prononciation)
    if (estMuet(dit)) { setErreur('Cette phrase ne contient rien que la voix puisse lire.'); return }
    if (!vitesseValide) return
    setEssaiEnCours(true)
    try {
      const [wav] = await api.synthetiserChapitre([dit], vitesse)
      if (!wav) throw new Error('Piper n’a rendu aucun audio.')
      lireWav(wav) // vérifie que le WAV est lisible avant de le jouer
      lecture.current?.arreter()
      lecture.current = jouer(wav)
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEssaiEnCours(false)
    }
  }

  async function fabriquer() {
    if (!epub) return
    setErreur(null)
    setResultat(null)
    setFiche(null)
    const ctrl = new AbortController()
    arret.current = ctrl
    setEnCours(true)
    let termine = 0
    try {
      // Même dossier que la sauvegarde du projet ouvert : la reprise retrouve les chapitres déjà faits.
      let vu = 0
      const fini = await synthetiserLivre({
        api, dossier: dossier!, projet: epub, vitesse, signal: ctrl.signal, encoder,
        progression: (f) => {
          // Deux appels par chapitre traité : le second signale qu'il est terminé.
          if (f.chapitre === vu) termine = f.chapitre
          else vu = f.chapitre
          setFiche({ chapitre: f.chapitre, total: f.total })
        },
      })
      await enregistrer(fini)
      if (ctrl.signal.aborted) {
        setResultat(termine > 0 ? `Arrêté après le chapitre ${termine}. Reprenez quand vous voulez.` : 'Arrêté avant la fin du premier chapitre. Reprenez quand vous voulez.')
      } else {
        setResultat(`Voix fabriquée pour ${chapitres(fini.livre.chapitres.length)}.`)
      }
    } catch (e) {
      if (e instanceof ErreurSynthese) await enregistrer(e.projet)
      setErreur(e instanceof Error ? e.message : String(e))
    } finally {
      arret.current = null
      setEnCours(false)
      setFiche(null)
    }
  }

  return (
    <section style={{ padding: '1.5rem', display: 'grid', gap: 24, maxWidth: 900 }}>
      <h1 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28 }}>Voix</h1>

      <section className="plai-card" aria-label="Voix de lecture">
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24 }}>Voix de lecture</h2>
        {piper === null ? <p>Lecture des réglages…</p> : (
          <ul style={{ listStyle: 'none', padding: 0 }}>
            <li>Programme : {piper.programme ?? 'introuvable'}</li>
            <li>Modèle : {piper.modele ?? 'non indiqué'}</li>
            <li>Locuteur : {piper.locuteur}</li>
          </ul>
        )}
        <button type="button" className="plai-btn-ghost" style={{ marginTop: 8 }} onClick={() => aller('accueil')}>Modifier les réglages de Piper</button>
        {blocage && <p id="voix-blocage" role="status" className="plai-error" style={{ marginTop: 8 }}>{blocage}</p>}
      </section>

      <section className="plai-card" aria-label="Essai">
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24 }}>Écouter un essai</h2>
        <label htmlFor="voix-phrase" className="plai-label">Phrase d’essai</label>
        <textarea id="voix-phrase" className="plai-input" rows={2} value={texteEssai} placeholder="Le quatorzième siècle commence à Liège." aria-describedby="voix-phrase-aide"
          onChange={(e) => setPhrase(e.target.value)} />
        <p id="voix-phrase-aide" style={aide}>Piper lit cette phrase sur cet ordinateur. Rien n’est enregistré dans le livre.</p>
        <label htmlFor="voix-vitesse" className="plai-label" style={{ marginTop: 12, display: 'block' }}>Vitesse de lecture</label>
        <input id="voix-vitesse" className="plai-input" type="number" step={0.1} min={VITESSE_MIN} max={VITESSE_MAX} value={vitesseSaisie} placeholder="1" aria-describedby="voix-vitesse-aide"
          onChange={(e) => setVitesseSaisie(e.target.value)} />
        <p id="voix-vitesse-aide" style={aide}>1 = normale ; 0,8 = plus lente. Appliquée à tout le livre.</p>
        {!vitesseValide && <p role="alert" className="plai-error">La vitesse doit être un nombre entre 0,5 et 1,5.</p>}
        <button type="button" className="plai-btn" style={{ marginTop: 12 }} disabled={!pret || essaiEnCours || enCours || texteEssai.trim() === ''} aria-describedby={blocage ? 'voix-blocage' : undefined}
          onClick={() => void ecouter(texteEssai)}>Écouter un essai</button>
      </section>

      <section className="plai-card" aria-label="Fabrication">
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24 }}>Fabriquer la voix</h2>
        <p>{aFaire === 0 ? `0 chapitre à fabriquer sur ${total}` : `${chapitres(aFaire)} à fabriquer sur ${total}`}</p>
        <p style={aide}>Un chapitre terminé est conservé : si vous arrêtez, la fabrication reprend au chapitre suivant.</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" className="plai-btn" disabled={!pret || enCours} aria-describedby={blocage ? 'voix-blocage' : undefined} onClick={() => void fabriquer()}>Fabriquer la voix</button>
          {enCours && <button type="button" className="plai-btn-ghost" aria-describedby="voix-arret-aide" onClick={() => arret.current?.abort()}>Arrêter</button>}
        </div>
        {enCours && <p id="voix-arret-aide" style={aide}>L’arrêt prend effet à la fin du chapitre en cours.</p>}
        {enCours && (
          <div role="status" style={{ marginTop: 12 }}>
            <p>{fiche ? `Chapitre ${fiche.chapitre} sur ${fiche.total}` : 'Préparation…'}</p>
            <progress aria-label="Avancement de la fabrication" max={total} value={fiche ? fiche.chapitre - 1 : 0} style={{ width: '100%' }} />
          </div>
        )}
        {resultat && !enCours && <p role="status">{resultat}</p>}
        {erreur && <p role="alert" className="plai-error">{erreur}</p>}
      </section>

      {enCours
        ? <p style={aide}>La prononciation est verrouillée pendant la fabrication.</p>
        : <PanneauPrononciation projet={epub} ecouter={ecouter} onChange={(p) => void enregistrer(p)} />}

      <footer style={{ color: 'var(--text2)', fontSize: 16 }}>
        <p>{(() => {
          const nom = modele ?? epub.voix
          return /upmc/i.test(nom) ? `Voix : ${nom} — licence CC BY-SA 4.0 (jeu de données UPMC), lecture locale.` : `Voix : ${nom} — licence du modèle à vérifier, lecture locale.`
        })()}</p>
      </footer>
    </section>
  )
}
