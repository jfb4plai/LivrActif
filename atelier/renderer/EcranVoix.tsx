import { useEffect, useMemo, useRef, useState } from 'react'
import { idDuProjet, type ProjetEpub, type ReglageVoix } from '../../src/core/assemblage'
import type { EncodeurMp3 } from '../../src/core/audio-chapitre'
import { nomDuModele, voixDecrite } from '../../src/core/livre-epub'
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

const memeReglage = (a: ReglageVoix, b: ReglageVoix) => a.modele === b.modele && a.locuteur === b.locuteur && a.vitesse === b.vitesse && !!a.nombresBelges === !!b.nombresBelges
const chapitres = (n: number) => `${n} ${n > 1 ? 'chapitres' : 'chapitre'}`

/** `jouer` et `encoder` sont injectables pour les tests ; par défaut : lecteur du navigateur et lamejs. */
export function EcranVoix({ jouer = jouerWav, encoder }: { jouer?: (wav: Uint8Array) => { arreter(): void }; encoder?: EncodeurMp3 }) {
  const { api, projet, dossier, changerProjet, aller, fabrication: enCours, marquerFabrication, courant } = useAtelier()
  const [piper, setPiper] = useState<EtatPiper | null>(null)
  const [phrase, setPhrase] = useState<string | null>(null)
  // La vitesse du projet (celle de sa dernière fabrication) ; 1 si le projet n'en connaît pas encore.
  const [vitesseSaisie, setVitesseSaisie] = useState(() => String(projet?.kind === 'epub' ? projet.reglageVoix?.vitesse ?? 1 : 1))
  // Projet neuf (aucun réglage, aucun chapitre fabriqué) : nombres à la belge par défaut ; projet plus ancien : voix de France, comme son audio.
  const [nombresBelges, setNombresBelges] = useState(() => {
    if (projet?.kind !== 'epub') return false
    return projet.reglageVoix ? projet.reglageVoix.nombresBelges === true : !Object.values(projet.voixAJour).some(Boolean)
  })
  const [erreur, setErreur] = useState<string | null>(null)
  const [lance, setLance] = useState(false) // cette instance de l'écran a lancé la fabrication en cours (sinon : une fabrication quittée se termine)
  const [confirmation, setConfirmation] = useState<ReglageVoix | null>(null)
  const [fiche, setFiche] = useState<{ chapitre: number; total: number } | null>(null)
  const [resultat, setResultat] = useState<string | null>(null)
  const [essaiEnCours, setEssaiEnCours] = useState(false)
  const arret = useRef<AbortController | null>(null)
  const lecture = useRef<{ arreter(): void } | null>(null)
  const monte = useRef(true)
  const lancementEnCours = useRef<{ id: string; dossier: string } | null>(null)

  useEffect(() => { void api.piper().then(setPiper, (e) => setErreur(`Réglage de Piper illisible : ${(e as Error).message}`)) }, [api])
  useEffect(() => {
    monte.current = true
    return () => { monte.current = false; lecture.current?.arreter(); arret.current?.abort() }
  }, [])

  const epub = projet?.kind === 'epub' ? projet : null
  // Un autre livre ouvert (ou un autre dossier) pendant le calcul : on l'arrête, il n'a plus rien à rendre.
  const idCourant = epub ? idDuProjet(epub) : null
  useEffect(() => {
    const l = lancementEnCours.current
    if (l && (l.id !== idCourant || l.dossier !== dossier)) arret.current?.abort()
  }, [idCourant, dossier])
  const premiere = useMemo(
    () => epub?.livre.chapitres.flatMap((c) => c.phrases).find((p) => !estMuet(p.texte))?.texte ?? '',
    [epub?.livre],
  )
  if (!epub || !dossier) return <p className="plai-empty" style={{ padding: '1.5rem' }}>Ouvrez d’abord un livre EPUB depuis l’accueil.</p>

  const vitesse = Number(vitesseSaisie.replace(',', '.'))
  const vitesseValide = vitesseSaisie.trim() !== '' && Number.isFinite(vitesse) && vitesse >= VITESSE_MIN && vitesse <= VITESSE_MAX
  let blocage: string | null = null
  if (piper && !piper.programme) blocage = `Piper est introuvable. Emplacements essayés : ${piper.essais.length > 0 ? piper.essais.join(', ') : '(aucun)'}. Indiquez le programme dans les réglages de Piper.`
  else if (piper && !piper.modele) blocage = 'Le modèle de voix n’est pas indiqué. Indiquez le fichier .onnx dans les réglages de Piper.'
  const pret = piper !== null && blocage === null && vitesseValide
  const texteEssai = phrase ?? premiere
  const aFaire = chapitresAFabriquer(epub)
  const total = epub.livre.chapitres.length

  /** Un calcul long ne rend son résultat qu'au projet qui l'a lancé : écran quitté, autre livre ouvert ou autre dossier, il est abandonné. */
  type Lancement = { id: string; dossier: string }
  const encoreCourant = (l: Lancement) => monte.current && courant.current.dossier === l.dossier && courant.current.idProjet === l.id

  /** Met à jour le projet du contexte puis l'enregistre ; ne fait rien (renvoie faux) si le lancement n'est plus d'actualité. Lève si le disque refuse. */
  async function sauver(p: ProjetEpub, l?: Lancement): Promise<boolean> {
    if (l && !encoreCourant(l)) return false
    changerProjet(p)
    await api.sauverProjet(l?.dossier ?? dossier!, p)
    return true
  }
  async function enregistrer(p: ProjetEpub, l?: Lancement) {
    try {
      await sauver(p, l)
    } catch (e) {
      if (monte.current) setErreur(`Le projet n’a pas pu être enregistré : ${(e as Error).message}`)
    }
  }

  // Synthèse d'un texte isolé (un « chapitre » d'une phrase) puis lecture ; ne touche jamais au livre.
  // `tel` : le texte est lu tel quel (mot du panneau de prononciation, déjà tel que l'enseignant veut l'entendre) ;
  // sinon la prononciation enregistrée lui est appliquée comme pour le livre. Renvoie le message d'erreur, ou null.
  async function jouerTexte(texte: string, tel: boolean): Promise<string | null> {
    if (!epub) return null
    const dit = tel ? texte : pourLaVoix(texte, epub.prononciation, { nombresBelges })
    if (estMuet(dit)) return 'Cette phrase ne contient rien que la voix puisse lire.'
    if (!vitesseValide) return null
    setEssaiEnCours(true)
    try {
      const [wav] = await api.synthetiserChapitre([dit], vitesse)
      if (!wav) throw new Error('Piper n’a rendu aucun audio.')
      lireWav(wav) // vérifie que le WAV est lisible avant de le jouer
      lecture.current?.arreter()
      lecture.current = jouer(wav)
      return null
    } catch (e) {
      return (e as Error).message
    } finally {
      setEssaiEnCours(false)
    }
  }
  async function ecouter(texte: string) {
    setErreur(null)
    const message = await jouerTexte(texte, false)
    if (message) setErreur(message)
  }
  // Panneau de prononciation : l'erreur s'affiche dans le panneau (il la capte), pas dans le bloc Fabrication.
  async function ecouterMot(texte: string) {
    const message = await jouerTexte(texte, true)
    if (message) throw new Error(message)
  }

  const reglageActuel = (): ReglageVoix => ({ modele: piper!.modele!, locuteur: piper!.locuteur, vitesse, ...(nombresBelges ? { nombresBelges } : {}) })

  /** Un changement de voix rend les chapitres déjà faits incohérents avec les suivants : on demande avant de les refaire. */
  function demander() {
    const actuel = reglageActuel()
    const ancien = epub!.reglageVoix
    if (ancien && !memeReglage(ancien, actuel) && aFaire < total) {
      setConfirmation(actuel)
      return
    }
    void fabriquer(actuel, false)
  }

  async function fabriquer(reglage: ReglageVoix, toutRefaire: boolean) {
    if (!epub) return
    setConfirmation(null)
    setErreur(null)
    setResultat(null)
    setFiche(null)
    const lancement: Lancement = { id: idDuProjet(epub), dossier: dossier! }
    const ctrl = new AbortController()
    arret.current = ctrl
    lancementEnCours.current = lancement
    marquerFabrication(true)
    setLance(true)
    let termine = 0
    try {
      // Le réglage et la description de la voix sont inscrits (et sauvés) avant la synthèse : l'export nomme toujours la voix entendue.
      const depart: ProjetEpub = {
        ...epub,
        voixAJour: toutRefaire ? Object.fromEntries(epub.livre.chapitres.map((c) => [c.id, false])) : epub.voixAJour,
        reglageVoix: reglage,
        voix: voixDecrite(reglage),
      }
      await enregistrer(depart, lancement)
      // Même dossier que la sauvegarde du projet ouvert : la reprise retrouve les chapitres déjà faits.
      let vu = 0
      const fini = await synthetiserLivre({
        api, dossier: lancement.dossier, projet: depart, vitesse: reglage.vitesse, signal: ctrl.signal, encoder,
        progression: (f) => {
          // Deux appels par chapitre traité : le second signale qu'il est terminé.
          if (f.chapitre === vu) termine = f.chapitre
          else vu = f.chapitre
          if (monte.current) setFiche({ chapitre: f.chapitre, total: f.total })
        },
        // Reprise après plantage : bornes et « voix à jour » sont sauvées chapitre par chapitre.
        apresChapitre: async (p) => { await sauver(p, lancement) },
      })
      if (!encoreCourant(lancement)) return // écran quitté ou autre livre ouvert : rien n'est écrit, rien n'est affiché
      await enregistrer(fini, lancement)
      if (ctrl.signal.aborted) {
        setResultat(termine > 0 ? `Arrêté après le chapitre ${termine}. Reprenez quand vous voulez.` : 'Arrêté avant la fin du premier chapitre. Reprenez quand vous voulez.')
      } else {
        setResultat(`Voix fabriquée pour ${chapitres(fini.livre.chapitres.length)}.`)
      }
    } catch (e) {
      if (!encoreCourant(lancement)) return
      if (e instanceof ErreurSynthese) await enregistrer(e.projet, lancement)
      setErreur(e instanceof Error ? e.message : String(e))
    } finally {
      if (arret.current === ctrl) { arret.current = null; lancementEnCours.current = null }
      marquerFabrication(false)
      setLance(false)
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
        <button type="button" className="plai-btn-ghost" style={{ marginTop: 8 }} disabled={enCours} aria-describedby={enCours ? 'voix-reglages-aide' : undefined} onClick={() => aller('accueil')}>Modifier les réglages de Piper</button>
        {enCours && <p id="voix-reglages-aide" style={aide}>Arrêtez la fabrication avant de modifier les réglages de Piper : changer de voix en cours de route mélangerait deux voix dans le livre.</p>}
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
        <p id="voix-vitesse-aide" style={aide}>1 = normale ; 0,8 = plus lente. Les pauses entre les phrases suivent la vitesse : plus lente, elles s’allongent. Un changement de vitesse, de modèle ou de locuteur vous sera proposé de refaire tout le livre.</p>
        <div style={{ marginTop: 12 }}>
          <label htmlFor="voix-belge" style={{ fontSize: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
            <input id="voix-belge" type="checkbox" checked={nombresBelges} aria-describedby="voix-belge-aide" onChange={(e) => setNombresBelges(e.target.checked)} />
            Lire les nombres à la belge (septante, nonante)
          </label>
          <p id="voix-belge-aide" style={aide}>Pour la voix seulement : 70 se dit septante, 90 nonante, 80 reste quatre-vingts. Le texte affiché ne change pas. Changer ce réglage vous proposera de refaire tout le livre. Exemple : 1975 se dit mille neuf cent septante-cinq.</p>
        </div>
        {!vitesseValide && <p role="alert" className="plai-error">La vitesse doit être un nombre entre 0,5 et 1,5.</p>}
        <button type="button" className="plai-btn" style={{ marginTop: 12 }} disabled={!pret || essaiEnCours || enCours || texteEssai.trim() === ''} aria-describedby={blocage ? 'voix-blocage' : undefined}
          onClick={() => void ecouter(texteEssai)}>Écouter un essai</button>
      </section>

      <section className="plai-card" aria-label="Fabrication">
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24 }}>Fabriquer la voix</h2>
        <p>{aFaire === 0 ? `0 chapitre à fabriquer sur ${total}` : `${chapitres(aFaire)} à fabriquer sur ${total}`}</p>
        <p style={aide}>Un chapitre terminé est conservé : si vous arrêtez, la fabrication reprend au chapitre suivant.</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" className="plai-btn" disabled={!pret || enCours} aria-describedby={blocage ? 'voix-blocage' : undefined} onClick={demander}>Fabriquer la voix</button>
          {lance && <button type="button" className="plai-btn-ghost" aria-describedby="voix-arret-aide" onClick={() => arret.current?.abort()}>Arrêter</button>}
        </div>
        {lance && <p id="voix-arret-aide" style={aide}>L’arrêt prend effet à la fin du chapitre en cours.</p>}
        {enCours && !lance && <p role="status" style={aide}>Une fabrication lancée plus tôt se termine : elle s’arrête après le chapitre en cours. Vous pourrez relancer ensuite.</p>}
        {confirmation && (
          <div role="alertdialog" aria-labelledby="voix-confirmation-titre" aria-describedby="voix-confirmation-texte" className="plai-card" style={{ marginTop: 12, border: '2px solid var(--teal)' }}>
            <p id="voix-confirmation-titre"><strong>La voix a changé.</strong></p>
            <p id="voix-confirmation-texte">Les chapitres déjà faits sonneraient différemment des suivants (vitesse, modèle, locuteur ou lecture des nombres modifiés). Pour un livre cohérent, il faut refaire tous les chapitres avec le nouveau réglage.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <button type="button" className="plai-btn" onClick={() => void fabriquer(confirmation, true)}>Refaire tout le livre avec ce réglage</button>
              <button type="button" className="plai-btn-ghost" onClick={() => setConfirmation(null)}>Annuler</button>
            </div>
          </div>
        )}
        {lance && (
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
        : <PanneauPrononciation projet={epub} ecouter={ecouterMot} onChange={(p) => void enregistrer(p)} />}

      <footer style={{ color: 'var(--text2)', fontSize: 16 }}>
        <p>{(() => {
          // La voix du livre (projet), pas le réglage actuel de Piper : c'est elle qui est entendue et créditée à l'export.
          const nom = nomDuModele(epub.reglageVoix?.modele) ?? epub.voix
          return /upmc/i.test(nom) ? `Voix : ${nom} — licence CC BY-SA 4.0 (jeu de données UPMC), lecture locale.` : `Voix : ${nom} — licence du modèle à vérifier, lecture locale.`
        })()}</p>
      </footer>
    </section>
  )
}
