import { useMemo } from 'react'
import type { Livre } from '../core/format'
import { aplatirPhrases } from '../core/format'
import { duParagraphe, nomNote, type Annotation } from './annotations'
import { Feuille } from './Feuille'

interface Props {
  livre: Livre
  annotations: Annotation[]
  onAller(phraseId: string): void
  onSupprimer(id: number): void
  onExporter(): void
  onFermer(): void
}

export function PanneauNotes({ livre, annotations, onAller, onSupprimer, onExporter, onFermer }: Props) {
  const phrases = useMemo(() => aplatirPhrases(livre), [livre])
  const entrees = useMemo(() => {
    const rang = new Map(phrases.map((p) => [p.id, p.index]))
    return annotations
      .filter((a) => a.livreId === livre.id)
      .map((a) => ({ a, phrase: phrases.find((p) => p.id === a.phraseId) }))
      .sort((x, y) => (rang.get(x.a.phraseId) ?? Infinity) - (rang.get(y.a.phraseId) ?? Infinity) || x.a.creeLe - y.a.creeLe)
  }, [annotations, livre.id, phrases])
  const nbNotes = entrees.filter((e) => e.a.type === 'note').length
  // Les entrées sont triées dans l'ordre du livre, les passages retirés en dernier : la Map garde cet ordre.
  const groupes = new Map<string, typeof entrees>()
  for (const e of entrees) {
    const titre = (e.phrase && livre.chapitres[e.phrase.chapitre]?.titre) || 'Passages retirés'
    const cle = `${e.phrase?.chapitre ?? 'retires'}|${titre}`
    groupes.set(cle, [...(groupes.get(cle) ?? []), e])
  }

  const intitule = (a: Annotation) => (a.type === 'surlignage' ? `Surlignage ${a.couleur ?? ''}`.trim() : a.type === 'signet' ? 'Signet' : a.portee ? nomNote(a) : null)
  // Le passage cité du livre : rien pour un chapitre entier, tout le paragraphe pour une note de paragraphe.
  const citation = (a: Annotation, phrase: (typeof phrases)[number]) => {
    if (a.portee === 'chapitre') return null
    const citees = a.portee === 'paragraphe' ? duParagraphe(phrases.filter((p) => p.chapitre === phrase.chapitre), phrase) : [phrase]
    return citees.map((p) => p.texte).join(' ')
  }

  const entree = ({ a, phrase }: (typeof entrees)[number]) => {
    const titre = intitule(a)
    const cite = phrase && citation(a, phrase)
    return (
      <li key={a.id} className="plai-card" style={{ marginBottom: 8 }}>
        {titre && <p><strong>{titre}</strong></p>}
        {cite && <blockquote style={{ margin: '4px 0 0 8px', paddingLeft: 12, borderLeft: '4px solid var(--text2)', color: 'var(--text2)' }}>{cite}</blockquote>}
        {a.type === 'note' && (
          <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--teal-bg)' }}>
            <p><strong>Ma réflexion</strong></p>
            <p style={{ whiteSpace: 'pre-wrap' }}>{a.texte || 'Cette note n’a pas de texte.'}</p>
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {phrase && <button className="plai-btn-ghost" type="button" onClick={() => onAller(a.phraseId)}>Aller au passage</button>}
          <button className="plai-btn-ghost" type="button" onClick={() => onSupprimer(a.id)}>Supprimer</button>
        </div>
      </li>
    )
  }

  return (
    <Feuille titre="Mes notes" onFermer={onFermer} hauteur="70vh">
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
      <div style={{ marginTop: '1rem' }}>
        <button className="plai-btn" type="button" disabled={nbNotes === 0} onClick={onExporter}>Exporter mes notes</button>
        <p style={{ color: 'var(--text2)', marginTop: 4 }}>
          Enregistre tes notes dans un fichier texte sur cet appareil (pas les surlignages ni les signets).
        </p>
      </div>
    </Feuille>
  )
}
