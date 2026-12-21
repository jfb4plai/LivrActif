import { useCallback, useEffect, useState } from 'react'
import type { PhraseIndexee } from '../core/format'
import { AIDE_NOTE, type Annotation, type Couleur, type Portee } from './annotations'
import { ConfirmationAbandon } from './ConfirmationAbandon'
import { Enregistreur } from './Enregistreur'
import { Feuille } from './Feuille'
import { COULEURS, SURLIGNAGES } from './motifs'

interface Props {
  phrase: PhraseIndexee
  annotations: Annotation[]
  onEcouter(): void
  onSurligner(c: Couleur): void
  onRetirerSurlignage(): void
  /** Rejette si la note n'a pas pu être enregistrée. */
  onNote(texte: string, portee: Portee, voix?: Blob): Promise<void>
  /** Vrai tant qu'un enregistrement est en cours ou pas encore enregistré. */
  onBloque(bloque: boolean): void
  /** À appeler avant ce qui fermerait la feuille : vrai si c'est refusé. */
  refuser(): boolean
  /** Appelé avant d'ouvrir le micro. */
  onEnregistrer(): void
  onSignet(): void
  onFermer(): void
}

const PORTEES: [Portee, string][] = [['phrase', 'Cette phrase'], ['paragraphe', 'Tout le paragraphe'], ['chapitre', 'Tout le chapitre']]

export function MenuPhrase({ phrase, annotations, onEcouter, onSurligner, onRetirerSurlignage, onNote, onEnregistrer, onSignet, onFermer, onBloque, refuser }: Props) {
  const [note, setNote] = useState('')
  const [portee, setPortee] = useState<Portee>('phrase')
  const [voix, setVoix] = useState<Blob>()
  const [occupe, setOccupe] = useState(false)
  const [echec, setEchec] = useState(false)
  const bloque = occupe || voix !== undefined
  useEffect(() => onBloque(bloque), [bloque, onBloque])
  useEffect(() => () => onBloque(false), [onBloque])
  const [abandon, setAbandon] = useState(false)
  if (abandon && !bloque) setAbandon(false)
  const fermer = useCallback(() => (bloque ? setAbandon(true) : onFermer()), [bloque, onFermer])
  const sauf = (action: () => void) => () => {
    if (!refuser()) action()
  }
  const peutEnregistrer = !occupe && (note.trim() !== '' || voix !== undefined)
  const portees = PORTEES.filter(([v]) => v !== 'paragraphe' || phrase.type === 'texte')
  const surlignage = annotations.find((a) => a.type === 'surlignage')
  const aSignet = annotations.some((a) => a.type === 'signet')

  return (
    <Feuille titre="Annoter" onFermer={fermer} hauteur="75vh">
      {abandon && <ConfirmationAbandon onGarder={() => setAbandon(false)} onJeter={onFermer} />}
      <blockquote style={{ borderLeft: '4px solid var(--teal)', paddingLeft: 12, marginBottom: '1rem' }}>{phrase.texte}</blockquote>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '1rem' }}>
        <button className="plai-btn" type="button" disabled={occupe} onClick={sauf(onEcouter)}>Écouter cette phrase</button>
        <button className="plai-btn-ghost" type="button" onClick={sauf(onSignet)}>{aSignet ? 'Retirer le signet' : 'Poser un signet'}</button>
      </div>

      <p className="plai-label">Surligner</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '0.5rem' }}>
        {COULEURS.map((c) => {
          const s = SURLIGNAGES[c]
          return (
            <button
              key={c}
              type="button"
              className="plai-btn-ghost"
              aria-pressed={surlignage?.couleur === c}
              onClick={sauf(() => onSurligner(c))}
              style={{ background: s.fond, color: '#1a1814', textDecoration: `underline ${s.motif}`, textUnderlineOffset: 4, borderColor: surlignage?.couleur === c ? 'var(--teal)' : undefined, borderWidth: surlignage?.couleur === c ? 3 : 1 }}
            >
              Surligner en {s.nom} ({s.motifNom})
            </button>
          )
        })}
      </div>
      {surlignage && <button className="plai-btn-ghost" type="button" onClick={sauf(onRetirerSurlignage)}>Retirer le surlignage</button>}

      <form
        style={{ marginTop: '1.25rem' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!peutEnregistrer) return
          setEchec(false)
          onNote(note.trim(), portee, voix).catch(() => setEchec(true))
        }}
      >
        <fieldset style={{ border: 'none', padding: 0, margin: '0 0 0.75rem' }} aria-describedby="aide-portee">
          <legend className="plai-label">Ma note porte sur</legend>
          {portees.map(([v, nom]) => (
            <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
              <input type="radio" name="portee" value={v} checked={portee === v} onChange={() => setPortee(v)} style={{ width: 20, height: 20 }} />
              {nom}
            </label>
          ))}
          <p id="aide-portee" style={{ color: 'var(--text2)' }}>Le choix vaut pour la note. Le signet et le surlignage restent sur la phrase.</p>
        </fieldset>
        <label htmlFor="ma-note" className="plai-label">Ma note</label>
        <textarea
          id="ma-note"
          className="plai-input"
          rows={3}
          placeholder="ex. : mot à demander à l’enseignant"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-describedby="aide-note"
        />
        <p id="aide-note" style={{ color: 'var(--text2)', marginTop: 4 }}>{AIDE_NOTE}</p>
        <Enregistreur voix={voix} onChange={setVoix} avantEnregistrement={onEnregistrer} onEtat={setOccupe} />
        {echec && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>La note n’a pas pu être enregistrée. Elle est toujours là : réessaie.</p>}
        <button className="plai-btn" type="submit" disabled={!peutEnregistrer} style={{ marginTop: 8 }}>Enregistrer la note</button>
      </form>
    </Feuille>
  )
}
