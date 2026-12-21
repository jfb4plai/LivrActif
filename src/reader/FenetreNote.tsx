import { useCallback, useEffect, useState } from 'react'
import { AIDE_NOTE, type Annotation, type ContenuNote } from './annotations'
import { ConfirmationAbandon } from './ConfirmationAbandon'
import { Enregistreur } from './Enregistreur'
import { Feuille } from './Feuille'
import { dire, jouer, taire, useVoixLocale } from './synthese-locale'

interface Props {
  notes: Annotation[]
  /** Passage annoté ; absent pour une note de chapitre. */
  citation?: string
  /** Appelé avant d'écouter une note ou d'ouvrir le micro : le livre se tait. */
  onEcouter(): void
  onModifier(id: number, contenu: ContenuNote): Promise<void>
  /** Vrai tant qu'un enregistrement est en cours ou pas encore enregistré. */
  onBloque(bloque: boolean): void
  onSupprimer(id: number): void
  onFermer(): void
}

/** Les notes d'un passage, ouvertes depuis leur étiquette dans le texte. */
export function FenetreNote({ notes, citation, onEcouter, onModifier, onSupprimer, onFermer, onBloque }: Props) {
  // Une seule note tient le micro ; plusieurs peuvent avoir une voix pas encore enregistrée.
  const [auMicro, setAuMicro] = useState<number>()
  const [enAttente, setEnAttente] = useState<ReadonlySet<number>>(new Set())
  const signaler = useCallback((id: number, occupe: boolean, attente: boolean) => {
    setAuMicro((avant) => (occupe ? id : avant === id ? undefined : avant))
    setEnAttente((avant) => {
      if (avant.has(id) === attente) return avant
      const apres = new Set(avant)
      if (attente) apres.add(id)
      else apres.delete(id)
      return apres
    })
  }, [])
  const bloque = auMicro !== undefined || enAttente.size > 0
  useEffect(() => onBloque(bloque), [bloque, onBloque])
  useEffect(() => () => onBloque(false), [onBloque])
  const [abandon, setAbandon] = useState(false)
  if (abandon && !bloque) setAbandon(false)
  const fermer = useCallback(() => (bloque ? setAbandon(true) : onFermer()), [bloque, onFermer])

  // La voix de synthèse s'arrête quand la fenêtre disparaît, quelle que soit la raison.
  useEffect(() => () => taire(), [])

  return (
    <Feuille titre="Ma note" onFermer={fermer} hauteur="75vh">
      {abandon && <ConfirmationAbandon onGarder={() => setAbandon(false)} onJeter={onFermer} />}
      {citation && <blockquote style={{ borderLeft: '4px solid var(--teal)', paddingLeft: 12, marginBottom: '1rem' }}>{citation}</blockquote>}
      {notes.map((a) => (
        <Note key={a.id} note={a} onEcouter={onEcouter} onModifier={onModifier} onSupprimer={onSupprimer} signaler={signaler} verrouille={auMicro !== undefined && auMicro !== a.id} />
      ))}
    </Feuille>
  )
}

type PropsNote = {
  note: Annotation
  signaler(id: number, occupe: boolean, attente: boolean): void
  /** Une autre note de la fenêtre tient le micro. */
  verrouille: boolean
} & Pick<Props, 'onEcouter' | 'onModifier' | 'onSupprimer'>

function Note({ note, onEcouter, onModifier, onSupprimer, signaler, verrouille }: PropsNote) {
  const voix = useVoixLocale()
  const [mode, setMode] = useState<'lire' | 'modifier' | 'confirmer'>('lire')
  const [brouillon, setBrouillon] = useState('')
  const [echec, setEchec] = useState(false)
  const [voixBrouillon, setVoixBrouillon] = useState<Blob>()
  const [occupe, setOccupe] = useState(false)
  const [illisible, setIllisible] = useState(false)
  const [enEcoute, setEnEcoute] = useState(false)
  // Une voix dite pendant cette modification. Pas de comparaison de Blob : la base en rend un nouveau à chaque lecture.
  const [voixNouvelle, setVoixNouvelle] = useState(false)
  const attente = mode === 'modifier' && voixNouvelle
  const [abandon, setAbandon] = useState(false)
  if (abandon && !(attente || occupe)) setAbandon(false)
  useEffect(() => signaler(note.id, occupe, attente), [signaler, note.id, occupe, attente])
  useEffect(() => () => signaler(note.id, false, false), [signaler, note.id])
  const texte = note.texte ?? ''
  // Une note enregistrée à la voix peut garder un texte vide.
  const peutEnregistrer = !occupe && (brouillon.trim() !== '' || voixBrouillon !== undefined)

  function ecouter() {
    onEcouter()
    setIllisible(false)
    const fin = () => setEnEcoute(false)
    if (note.voix) jouer(note.voix, () => setIllisible(true), fin)
    else if (voix) dire(texte, voix, fin)
    else return
    setEnEcoute(true)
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
          onChange={(v) => {
            setVoixBrouillon(v)
            setVoixNouvelle(v !== undefined)
          }}
          desactive={verrouille}
          avantEnregistrement={() => {
            onEcouter()
            taire()
          }}
          onEtat={setOccupe}
        />
        {echec && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>La note n’a pas pu être enregistrée. Ton texte est toujours là : réessaie.</p>}
        <div style={rangee}>
          <button className="plai-btn" type="submit" disabled={!peutEnregistrer}>Enregistrer</button>
          <button className="plai-btn-ghost" type="button" onClick={() => (attente || occupe ? setAbandon(true) : setMode('lire'))}>Annuler</button>
        </div>
        {abandon && <ConfirmationAbandon onGarder={() => setAbandon(false)} onJeter={() => setMode('lire')} />}
      </form>
    )
  }

  return (
    <div className="plai-card" style={{ marginBottom: 8 }}>
      {(texte || !note.voix) && <p style={{ whiteSpace: 'pre-wrap' }}>{texte || 'Cette note n’a pas de texte.'}</p>}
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
          {(note.voix || (texte && voix)) &&
            (enEcoute ? (
              <button className="plai-btn" type="button" onClick={() => taire()}>Arrêter</button>
            ) : (
              <button className="plai-btn" type="button" disabled={verrouille} onClick={ecouter}>Écouter</button>
            ))}
          <button
            className="plai-btn-ghost"
            type="button"
            onClick={() => {
              setBrouillon(texte)
              setVoixBrouillon(note.voix)
              setVoixNouvelle(false)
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
