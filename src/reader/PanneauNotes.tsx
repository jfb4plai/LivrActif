import { useMemo, useRef, useState } from 'react'
import type { Livre } from '../core/format'
import { aplatirPhrases } from '../core/format'
import { nomNote, passageCite, type Annotation } from './annotations'
import { Feuille } from './Feuille'
import { VoixAudio } from './VoixAudio'

interface Props {
  livre: Livre
  annotations: Annotation[]
  onAller(phraseId: string): void
  onSupprimer(id: number): void
  /** Rend l'alerte à montrer si l'export est incomplet ou a échoué. */
  onExporter(avecVoix: boolean): Promise<string | undefined>
  onFermer(): void
}

export function PanneauNotes({ livre, annotations, onAller, onSupprimer, onExporter, onFermer }: Props) {
  const phrases = useMemo(() => aplatirPhrases(livre), [livre])
  const [alerte, setAlerte] = useState<string>()
  const [aConfirmer, setAConfirmer] = useState<number>()
  const liste = useRef<HTMLDivElement>(null)
  const enCours = useRef(false)
  async function exporter(avecVoix: boolean) {
    if (enCours.current) return
    enCours.current = true
    setAlerte(undefined)
    setAlerte(await onExporter(avecVoix))
    enCours.current = false
  }
  const entrees = useMemo(() => {
    const rang = new Map(phrases.map((p) => [p.id, p.index]))
    return annotations
      .filter((a) => a.livreId === livre.id)
      .map((a) => ({ a, phrase: phrases.find((p) => p.id === a.phraseId) }))
      .sort((x, y) => (rang.get(x.a.phraseId) ?? Infinity) - (rang.get(y.a.phraseId) ?? Infinity) || x.a.creeLe - y.a.creeLe)
  }, [annotations, livre.id, phrases])
  const nbNotes = entrees.filter((e) => e.a.type === 'note').length
  const aUneVoix = entrees.some((e) => e.a.type === 'note' && e.a.voix)
  // Les entrées sont triées dans l'ordre du livre, les passages retirés en dernier : la Map garde cet ordre.
  const groupes = new Map<string, typeof entrees>()
  for (const e of entrees) {
    const titre = (e.phrase && livre.chapitres[e.phrase.chapitre]?.titre) || 'Passages retirés'
    const cle = `${e.phrase?.chapitre ?? 'retires'}|${titre}`
    groupes.set(cle, [...(groupes.get(cle) ?? []), e])
  }

  const intitule = (a: Annotation) => (a.type === 'surlignage' ? `Surlignage ${a.couleur ?? ''}`.trim() : a.type === 'signet' ? 'Signet' : a.portee ? nomNote(a) : null)
  const entree = ({ a, phrase }: (typeof entrees)[number]) => {
    const titre = intitule(a)
    const cite = phrase && passageCite(livre.chapitres[phrase.chapitre].phrases, phrase, a.portee)
    return (
      <li key={a.id} className="plai-card" style={{ marginBottom: 8 }}>
        {titre && <p><strong>{titre}</strong></p>}
        {cite && <blockquote style={{ margin: '4px 0 0 8px', paddingLeft: 12, borderLeft: '4px solid var(--text2)', color: 'var(--text2)' }}>{cite}</blockquote>}
        {a.type === 'note' && (
          <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--teal-bg)' }}>
            <p><strong>Ma réflexion</strong></p>
            {(a.texte || !a.voix) && <p style={{ whiteSpace: 'pre-wrap' }}>{a.texte || 'Cette note n’a pas de texte.'}</p>}
            {a.voix && <VoixAudio voix={a.voix} />}
          </div>
        )}
        {aConfirmer === a.id && <p role="alert" style={{ marginTop: 8 }}>Supprimer {a.type === 'note' ? 'cette note' : `ce ${a.type}`} ?</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {aConfirmer === a.id ? (
            <>
              <button
                key="oui"
                className="plai-btn"
                type="button"
                onClick={() => {
                  // Le bouton disparaît avec son entrée : le focus reste dans la feuille.
                  liste.current?.closest<HTMLElement>('[role="dialog"]')?.focus()
                  onSupprimer(a.id)
                }}
              >
                Oui, supprimer
              </button>
              <button key="non" className="plai-btn-ghost" type="button" autoFocus onClick={() => setAConfirmer(undefined)}>Non, garder</button>
            </>
          ) : (
            <>
              {phrase && <button className="plai-btn-ghost" type="button" onClick={() => onAller(a.phraseId)}>Aller au passage</button>}
              <button className="plai-btn-ghost" type="button" onClick={() => setAConfirmer(a.id)}>Supprimer</button>
            </>
          )}
        </div>
      </li>
    )
  }

  return (
    <Feuille titre="Mes notes" onFermer={onFermer} hauteur="70vh">
      <div ref={liste}>
      {entrees.length === 0 ? (
        <>
          <p>Aucune note, aucun signet, aucun surlignage pour l’instant.</p>
          <p style={{ marginTop: 8 }}>Pour en créer : touche Annoter, en bas de l’écran (phrase en cours), ou fais un appui long sur une phrase.</p>
        </>
      ) : (
        [...groupes].map(([cle, liste]) => (
          <section key={cle} style={{ marginTop: '1rem' }}>
            <h3 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 20, marginBottom: 8 }}>{cle.slice(cle.indexOf('|') + 1)}</h3>
            <ul style={{ listStyle: 'none' }}>{liste.map(entree)}</ul>
          </section>
        ))
      )}
      </div>
      <div style={{ marginTop: '1rem' }}>
        <button className="plai-btn" type="button" disabled={nbNotes === 0} onClick={() => void exporter(false)}>Exporter mes notes</button>
        {alerte && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>{alerte}</p>}
        <p style={{ color: 'var(--text2)', marginTop: 4 }}>
          Enregistre tes notes dans un document Word, que tu peux compléter et imprimer (pas les surlignages ni les signets). Tu choisis à qui le donner.
        </p>
        {aUneVoix && (
          <>
            <button className="plai-btn-ghost" type="button" style={{ marginTop: 12 }} onClick={() => void exporter(true)}>Exporter avec ma voix (page web)</button>
            <p style={{ color: 'var(--text2)', marginTop: 4 }}>Le document Word ne contient pas ta voix. Cette page, à ouvrir dans un navigateur, contient tes notes et ta voix.</p>
          </>
        )}
      </div>
    </Feuille>
  )
}
