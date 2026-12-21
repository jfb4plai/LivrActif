import { useEffect, useState } from 'react'
import { AIDE_NOTE, type Annotation } from './annotations'
import { Enregistreur } from './Enregistreur'
import { Feuille } from './Feuille'
import { dire, jouer, taire, useVoixLocale } from './synthese-locale'

interface Props {
  notes: Annotation[]
  /** Passage annoté ; absent pour une note de chapitre. */
  citation?: string
  /** Appelé avant d'écouter une note ou d'ouvrir le micro : le livre se tait. */
  onEcouter(): void
  onModifier(id: number, contenu: Pick<Annotation, 'texte' | 'voix'>): Promise<void>
  onSupprimer(id: number): void
  onFermer(): void
}

/** Les notes d'un passage, ouvertes depuis leur étiquette dans le texte. */
export function FenetreNote({ notes, citation, onEcouter, onModifier, onSupprimer, onFermer }: Props) {
  // La voix de synthèse s'arrête quand la fenêtre disparaît, quelle que soit la raison.
  useEffect(() => () => taire(), [])

  return (
    <Feuille titre="Ma note" onFermer={onFermer} hauteur="75vh">
      {citation && <blockquote style={{ borderLeft: '4px solid var(--teal)', paddingLeft: 12, marginBottom: '1rem' }}>{citation}</blockquote>}
      {notes.map((a) => (
        <Note key={a.id} note={a} onEcouter={onEcouter} onModifier={onModifier} onSupprimer={onSupprimer} />
      ))}
    </Feuille>
  )
}

function Note({ note, onEcouter, onModifier, onSupprimer }: { note: Annotation } & Pick<Props, 'onEcouter' | 'onModifier' | 'onSupprimer'>) {
  const voix = useVoixLocale()
  const [mode, setMode] = useState<'lire' | 'modifier' | 'confirmer'>('lire')
  const [brouillon, setBrouillon] = useState('')
  const [echec, setEchec] = useState(false)
  const [voixBrouillon, setVoixBrouillon] = useState<Blob>()
  const [occupe, setOccupe] = useState(false)
  const [illisible, setIllisible] = useState(false)
  const texte = note.texte ?? ''
  // Une note enregistrée à la voix peut garder un texte vide.
  const peutEnregistrer = !occupe && (brouillon.trim() !== '' || voixBrouillon !== undefined)

  function ecouter() {
    onEcouter()
    setIllisible(false)
    if (note.voix) jouer(note.voix, () => setIllisible(true))
    else if (voix) dire(texte, voix)
  }
  const rangee = { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 } as const

  if (mode === 'modifier') {
    return (
      <form
        className="plai-card"
        style={{ marginBottom: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!peutEnregistrer) return
          setEchec(false)
          onModifier(note.id, { texte: brouillon.trim(), voix: voixBrouillon }).then(() => setMode('lire'), () => setEchec(true))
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
        <p id={`aide-note-${note.id}`} style={{ color: 'var(--text2)', marginTop: 4 }}>{AIDE_NOTE}</p>
        <Enregistreur
          voix={voixBrouillon}
          onChange={setVoixBrouillon}
          avantEnregistrement={() => {
            onEcouter()
            taire()
          }}
          onEtat={setOccupe}
        />
        {echec && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>La note n’a pas pu être enregistrée. Ton texte est toujours là : réessaie.</p>}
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
      {illisible && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>Ta voix n’a pas pu être lue sur cet appareil.</p>}
      {texte && !voix && !note.voix && (
        <p style={{ color: 'var(--text2)', marginTop: 4 }}>Aucune voix française n’est installée sur cet appareil : la note ne peut pas être lue à voix haute.</p>
      )}
      {mode === 'confirmer' ? (
        <>
          <p role="alert" style={{ marginTop: 8 }}>Supprimer cette note ?</p>
          <div style={rangee}>
            <button className="plai-btn" type="button" onClick={() => { taire(); onSupprimer(note.id) }}>Oui, supprimer</button>
            <button className="plai-btn-ghost" type="button" autoFocus onClick={() => setMode('lire')}>Non, garder</button>
          </div>
        </>
      ) : (
        <div style={rangee}>
          {(note.voix || (texte && voix)) && <button className="plai-btn" type="button" onClick={ecouter}>Écouter</button>}
          <button
            className="plai-btn-ghost"
            type="button"
            onClick={() => {
              setBrouillon(texte)
              setVoixBrouillon(note.voix)
              setEchec(false)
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
