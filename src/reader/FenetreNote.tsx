import { useEffect, useState } from 'react'
import type { Annotation } from './annotations'
import { Feuille } from './Feuille'
import { dire, taire, useVoixLocale } from './synthese-locale'

interface Props {
  notes: Annotation[]
  /** Passage annoté ; absent pour une note de chapitre. */
  citation?: string
  onModifier(id: number, texte: string): void
  onSupprimer(id: number): void
  onFermer(): void
}

/** Les notes d'un passage, ouvertes depuis leur étiquette dans le texte. */
export function FenetreNote({ notes, citation, onModifier, onSupprimer, onFermer }: Props) {
  // La voix de synthèse s'arrête quand la fenêtre disparaît, quelle que soit la raison.
  useEffect(() => () => taire(), [])

  return (
    <Feuille titre="Ma note" onFermer={onFermer} hauteur="75vh">
      {citation && <blockquote style={{ borderLeft: '4px solid var(--teal)', paddingLeft: 12, marginBottom: '1rem' }}>{citation}</blockquote>}
      {notes.map((a) => (
        <Note key={a.id} note={a} onModifier={onModifier} onSupprimer={onSupprimer} />
      ))}
    </Feuille>
  )
}

function Note({ note, onModifier, onSupprimer }: { note: Annotation } & Pick<Props, 'onModifier' | 'onSupprimer'>) {
  const voix = useVoixLocale()
  const [mode, setMode] = useState<'lire' | 'modifier' | 'confirmer'>('lire')
  const [brouillon, setBrouillon] = useState('')
  const texte = note.texte ?? ''
  // Une note enregistrée à la voix peut garder un texte vide.
  const peutEnregistrer = brouillon.trim() !== '' || note.voix !== undefined
  const rangee = { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 } as const

  if (mode === 'modifier') {
    return (
      <form
        className="plai-card"
        style={{ marginBottom: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!peutEnregistrer) return
          onModifier(note.id, brouillon.trim())
          setMode('lire')
        }}
      >
        <label htmlFor={`note-${note.id}`} className="plai-label">Ma note</label>
        <textarea
          id={`note-${note.id}`}
          className="plai-input"
          rows={3}
          autoFocus
          placeholder="ex. : mot à demander à l’enseignant"
          value={brouillon}
          onChange={(e) => setBrouillon(e.target.value)}
          aria-describedby={`aide-note-${note.id}`}
        />
        <p id={`aide-note-${note.id}`} style={{ color: 'var(--text2)', marginTop: 4 }}>Ton texte remplace l’ancien ; il reste sur cet appareil.</p>
        <div style={rangee}>
          <button className="plai-btn" type="submit" disabled={!peutEnregistrer}>Enregistrer</button>
          <button className="plai-btn-ghost" type="button" onClick={() => setMode('lire')}>Annuler</button>
        </div>
      </form>
    )
  }

  return (
    <div className="plai-card" style={{ marginBottom: 8 }}>
      <p style={{ whiteSpace: 'pre-wrap' }}>{texte || 'Cette note n’a pas de texte.'}</p>
      {texte && !voix && (
        <p style={{ color: 'var(--text2)', marginTop: 4 }}>Aucune voix française n’est installée sur cet appareil : la note ne peut pas être lue à voix haute.</p>
      )}
      {mode === 'confirmer' ? (
        <>
          <p role="alert" style={{ marginTop: 8 }}>Supprimer cette note ?</p>
          <div style={rangee}>
            <button className="plai-btn" type="button" onClick={() => onSupprimer(note.id)}>Oui, supprimer</button>
            <button className="plai-btn-ghost" type="button" onClick={() => setMode('lire')}>Non, garder</button>
          </div>
        </>
      ) : (
        <div style={rangee}>
          {texte && voix && <button className="plai-btn" type="button" onClick={() => dire(texte, voix)}>Écouter</button>}
          <button
            className="plai-btn-ghost"
            type="button"
            onClick={() => {
              setBrouillon(texte)
              setMode('modifier')
            }}
          >
            Modifier
          </button>
          <button className="plai-btn-ghost" type="button" onClick={() => setMode('confirmer')}>Supprimer</button>
        </div>
      )}
    </div>
  )
}
