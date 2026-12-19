import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aplatirPhrases, compterARelire, type Livre } from '../core/format'
import type { Bibliotheque } from './bibliotheque'
import { BarreAudio } from './BarreAudio'
import { useContexte } from './contexte'
import type { Annotation, Couleur } from './annotations'
import { exporterNotes } from './annotations'
import { nomFichierNotes } from './formats'
import { Historique } from './historique'
import { MenuPhrase } from './MenuPhrase'
import { PanneauNotes } from './PanneauNotes'
import { telechargerTexte } from './telecharger'
import { PanneauChapitres } from './PanneauChapitres'
import { PanneauRecherche } from './PanneauRecherche'
import { PanneauAideAppareil } from './PanneauAideAppareil'
import { PanneauReglages } from './PanneauReglages'
import { PhraseSeule } from './PhraseSeule'
import { TexteChapitre } from './TexteChapitre'
import { useLecteur } from './useLecteur'

export function EcranLecture({ livreId, onRetour }: { livreId: string; onRetour(): void }) {
  const { bib } = useContexte()
  const [charge, setCharge] = useState<{ livre: Livre; position: string | null } | 'absent' | null>(null)

  useEffect(() => {
    let annule = false
    void (async () => {
      const [livre, position] = await Promise.all([bib.livre(livreId), bib.position(livreId)])
      if (!annule) setCharge(livre ? { livre, position } : 'absent')
    })()
    return () => {
      annule = true
    }
  }, [bib, livreId])

  if (charge === null) return <p style={{ padding: '1.5rem' }}>Ouverture du livre…</p>
  if (charge === 'absent') {
    return (
      <section className="plai-container" style={{ padding: '1.5rem' }}>
        <p role="alert" className="plai-error">Ce livre est introuvable sur cet appareil. Il a peut-être été supprimé.</p>
        <button className="plai-btn-ghost" type="button" onClick={onRetour} style={{ marginTop: 12 }}>Retour à mes livres</button>
      </section>
    )
  }
  return <Lecture livre={charge.livre} position={charge.position} bib={bib} onRetour={onRetour} />
}

function Lecture({ livre, position, bib, onRetour }: { livre: Livre; position: string | null; bib: Bibliotheque; onRetour(): void }) {
  const phrases = useMemo(() => aplatirPhrases(livre), [livre])
  const indexInitial = Math.max(0, phrases.findIndex((p) => p.id === position))
  const l = useLecteur(livre, bib, indexInitial)
  const { reglages, changerReglages } = useContexte()
  const [panneau, setPanneau] = useState<'reglages' | 'chapitres' | 'recherche' | 'notes' | 'aide' | null>(null)
  const [cibleReglage, setCibleReglage] = useState<string | undefined>()
  const historique = useRef(new Historique())
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [menu, setMenu] = useState<number | null>(null)
  const [nbHistorique, setNbHistorique] = useState(0)
  const [bandeauVu, setBandeauVu] = useState(false)
  const [lus, setLus] = useState<ReadonlySet<number>>(new Set())
  const precedente = useRef(indexInitial)

  const chapitre = phrases[l.phraseCourante]?.chapitre ?? 0
  const duChapitre = useMemo(() => phrases.filter((p) => p.chapitre === chapitre), [phrases, chapitre])
  const nbARelire = compterARelire(livre)

  useEffect(() => {
    let annule = false
    void bib.chapitresLus(livre.id).then((c) => { if (!annule) setLus(new Set(c)) })
    return () => { annule = true }
  }, [bib, livre.id])

  /** Un chapitre est lu quand on atteint sa dernière phrase en avançant d'une phrase à la fois : un saut ne compte pas. */
  useEffect(() => {
    const avant = precedente.current
    precedente.current = l.phraseCourante
    const p = phrases[l.phraseCourante]
    if (!p || l.phraseCourante !== avant + 1) return
    if (phrases[l.phraseCourante + 1]?.chapitre === p.chapitre) return
    setLus((ancien) => (ancien.has(p.chapitre) ? ancien : new Set([...ancien, p.chapitre])))
    void bib.marquerChapitreLu(livre.id, p.chapitre)
  }, [l.phraseCourante, phrases, bib, livre.id])

  const majAnnotations = useCallback(async () => setAnnotations(await bib.annotations(livre.id)), [bib, livre.id])
  useEffect(() => {
    void majAnnotations()
  }, [majAnnotations])
  const parPhrase = useMemo(() => {
    const m = new Map<string, Annotation[]>()
    for (const a of annotations) m.set(a.phraseId, [...(m.get(a.phraseId) ?? []), a])
    return m
  }, [annotations])

  async function surligner(index: number, couleur: Couleur | null) {
    const p = phrases[index]
    if (!p) return
    for (const a of parPhrase.get(p.id) ?? []) if (a.type === 'surlignage') await bib.supprimerAnnotation(a.id)
    if (couleur) await bib.ajouterAnnotation({ livreId: livre.id, phraseId: p.id, type: 'surlignage', couleur })
    await majAnnotations()
    setMenu(null)
  }

  async function basculerSignet(index: number) {
    const p = phrases[index]
    if (!p) return
    const existant = (parPhrase.get(p.id) ?? []).find((a) => a.type === 'signet')
    if (existant) await bib.supprimerAnnotation(existant.id)
    else await bib.ajouterAnnotation({ livreId: livre.id, phraseId: p.id, type: 'signet' })
    await majAnnotations()
    setMenu(null)
  }

  async function ajouterNote(index: number, texte: string) {
    const p = phrases[index]
    if (!p) return
    await bib.ajouterAnnotation({ livreId: livre.id, phraseId: p.id, type: 'note', texte })
    await majAnnotations()
    setMenu(null)
  }

  /** Saute à une phrase sans lancer le son, en gardant le passage quitté pour pouvoir y revenir. */
  function aller(index: number) {
    const depart = phrases[l.phraseCourante]
    if (depart && index !== l.phraseCourante) historique.current.empiler(depart.id)
    l.positionner(index)
    setPanneau(null)
    setNbHistorique(historique.current.taille)
  }

  /** Lit un passage retrouvé, en gardant le passage quitté pour pouvoir y revenir. */
  function ecouterDepuis(index: number) {
    const depart = phrases[l.phraseCourante]
    if (depart && index !== l.phraseCourante) historique.current.empiler(depart.id)
    setPanneau(null)
    setNbHistorique(historique.current.taille)
    l.lire(index)
  }

  /** Ouvre le réglage trouvé par la recherche, ou l'aide de l'appareil. La vitesse vit dans la barre audio. */
  function ouvrirReglage(cible: string) {
    if (cible === 'aide-appareil') {
      setPanneau('aide')
    } else if (cible === 'vitesse') {
      setPanneau(null)
      setTimeout(() => document.getElementById('vitesse')?.focus(), 0)
    } else {
      setCibleReglage(cible)
      setPanneau('reglages')
    }
  }

  function revenir() {
    const id = historique.current.depiler()
    setNbHistorique(historique.current.taille)
    const i = phrases.findIndex((p) => p.id === id)
    if (i >= 0) l.positionner(i)
  }

  const chapitres = useMemo(
    () => livre.chapitres.map((c, i) => ({ titre: c.titre, premiere: phrases.find((p) => p.chapitre === i)?.index ?? -1 })),
    [livre, phrases],
  )

  function retour() {
    l.pause()
    onRetour()
  }

  return (
    <div
      style={{
        background: 'var(--lecture-fond)',
        color: 'var(--lecture-texte)',
        fontFamily: 'var(--lecture-police)',
        fontSize: 'var(--lecture-taille)',
        lineHeight: 'var(--lecture-interligne)',
        minHeight: 'calc(100vh - 52px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ padding: '0.75rem 1rem', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="plai-btn-ghost" type="button" onClick={retour} style={{ background: 'var(--surface)' }}>Retour à mes livres</button>
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: '1.2rem', lineHeight: 1.3 }}>{livre.titre}</h2>
      </div>
      <div style={{ padding: '0 1rem 0.5rem', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="plai-btn-ghost" type="button" style={{ background: 'var(--surface)' }} onClick={() => setPanneau('chapitres')}>Chapitres</button>
        <button className="plai-btn-ghost" type="button" style={{ background: 'var(--surface)' }} onClick={() => setPanneau('recherche')}>Rechercher</button>
        <button className="plai-btn-ghost" type="button" style={{ background: 'var(--surface)' }} disabled={phrases.length === 0} onClick={() => setMenu(l.phraseCourante)}>Options</button>
        <button className="plai-btn-ghost" type="button" style={{ background: 'var(--surface)' }} onClick={() => setPanneau('notes')}>Mes notes</button>
        {nbHistorique > 0 && (
          <button className="plai-btn-ghost" type="button" style={{ background: 'var(--surface)' }} onClick={revenir}>Revenir au passage précédent</button>
        )}
      </div>

      {nbARelire > 0 && !bandeauVu && (
        <div role="status" style={{ margin: '0 1rem', padding: '0.75rem 1rem', background: '#ffedd5', color: '#7c2d12', borderRadius: 8, fontSize: 16 }}>
          <p>
            {nbARelire > 1 ? `${nbARelire} phrases n’ont pas été relues` : '1 phrase n’a pas été relue'} : leur texte peut contenir des erreurs.
          </p>
          <button className="plai-btn-ghost" type="button" onClick={() => setBandeauVu(true)} style={{ marginTop: 8 }}>J’ai compris</button>
        </div>
      )}

      {l.etat === 'erreur' && l.message && (
        <p role="alert" className="plai-error" style={{ margin: '0.75rem 1rem' }}>{l.message}</p>
      )}

      <article style={{ flex: 1, padding: '0.5rem 1rem 2rem', maxWidth: 760, width: '100%', marginInline: 'auto', letterSpacing: 'var(--lecture-lettres)', wordSpacing: 'var(--lecture-mots)' }} aria-label={livre.chapitres[chapitre]?.titre}>
        {reglages.unePhrase ? (
          <PhraseSeule phrase={phrases[l.phraseCourante]} ancrage={reglages.ancrage} onToucher={l.lire} />
        ) : (
          <TexteChapitre
            phrases={duChapitre}
            courante={l.phraseCourante}
            onToucher={l.lire}
            onOptions={setMenu}
            annotations={parPhrase}
            defilement={reglages.defilement}
            ancrage={reglages.ancrage}
          />
        )}
      </article>

      <BarreAudio
        etat={l.etat}
        vitesse={l.vitesse}
        onLecture={() => l.lire(l.phraseCourante)}
        onPause={l.pause}
        onPrecedente={l.precedente}
        onSuivante={l.suivante}
        onVitesse={l.fixerVitesse}
        onReglages={() => {
          setCibleReglage(undefined)
          setPanneau('reglages')
        }}
      />
      {panneau === 'reglages' && (
        <PanneauReglages reglages={reglages} onChange={changerReglages} onFermer={() => setPanneau(null)} cible={cibleReglage} onAide={() => setPanneau('aide')} />
      )}
      {panneau === 'aide' && <PanneauAideAppareil onFermer={() => setPanneau(null)} />}
      {panneau === 'chapitres' && <PanneauChapitres chapitres={chapitres} courant={chapitre} lus={lus} onChoisir={aller} onFermer={() => setPanneau(null)} />}
      {panneau === 'notes' && (
        <PanneauNotes
          livre={livre}
          annotations={annotations}
          onAller={(id) => aller(phrases.findIndex((p) => p.id === id))}
          onSupprimer={(id) => void bib.supprimerAnnotation(id).then(majAnnotations)}
          onExporter={() => telechargerTexte(nomFichierNotes(livre.titre), exporterNotes(livre, annotations))}
          onFermer={() => setPanneau(null)}
        />
      )}
      {menu !== null && phrases[menu] && (
        <MenuPhrase
          phrase={phrases[menu]}
          annotations={parPhrase.get(phrases[menu].id) ?? []}
          onEcouter={() => {
            const i = menu
            setMenu(null)
            l.lire(i)
          }}
          onSurligner={(c) => void surligner(menu, c)}
          onRetirerSurlignage={() => void surligner(menu, null)}
          onNote={(texte) => void ajouterNote(menu, texte)}
          onSignet={() => void basculerSignet(menu)}
          onFermer={() => setMenu(null)}
        />
      )}
      {panneau === 'recherche' && <PanneauRecherche livre={livre} phrases={phrases} courante={l.phraseCourante} onChoisir={aller} onEcouter={ecouterDepuis} onReglage={ouvrirReglage} onFermer={() => setPanneau(null)} />}
    </div>
  )
}
