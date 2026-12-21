import { useMemo } from 'react'
import type { Livre } from '../core/format'
import { aplatirPhrases } from '../core/format'
import { nomNote, type Annotation } from './annotations'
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

  const etiquette = (a: Annotation) => (a.type === 'surlignage' ? `Surlignage ${a.couleur ?? ''}`.trim() : a.type === 'note' ? nomNote(a) : 'Signet')

  return (
    <Feuille titre="Mes notes" onFermer={onFermer} hauteur="70vh">
      {entrees.length === 0 ? (
        <>
          <p>Aucune note, aucun signet, aucun surlignage pour l’instant.</p>
          <p style={{ marginTop: 8 }}>Pour en créer : touche Annoter, en bas de l’écran (phrase en cours), ou fais un appui long sur une phrase.</p>
        </>
      ) : (
        <ul style={{ listStyle: 'none' }}>
          {entrees.map(({ a, phrase }) => (
            <li key={a.id} className="plai-card" style={{ marginBottom: 8 }}>
              <p><strong>{etiquette(a)}</strong>{phrase ? `, ${livre.chapitres[phrase.chapitre]?.titre}` : ''}</p>
              {!phrase ? <p>Passage retiré du livre.</p> : a.portee !== 'chapitre' && <q style={{ display: 'block', margin: '4px 0' }}>{phrase.texte}</q>}
              {a.type === 'note' && <p style={{ marginTop: 4 }}>{a.texte}</p>}
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {phrase && <button className="plai-btn-ghost" type="button" onClick={() => onAller(a.phraseId)}>Aller au passage</button>}
                <button className="plai-btn-ghost" type="button" onClick={() => onSupprimer(a.id)}>Supprimer</button>
              </div>
            </li>
          ))}
        </ul>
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
