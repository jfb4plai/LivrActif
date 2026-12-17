import { useState } from 'react'
import type { PhraseIndexee } from '../core/format'
import type { Annotation, Couleur } from './annotations'
import { Feuille } from './Feuille'
import { COULEURS, SURLIGNAGES } from './motifs'

interface Props {
  phrase: PhraseIndexee
  annotations: Annotation[]
  onEcouter(): void
  onSurligner(c: Couleur): void
  onRetirerSurlignage(): void
  onNote(texte: string): void
  onSignet(): void
  onFermer(): void
}

export function MenuPhrase({ phrase, annotations, onEcouter, onSurligner, onRetirerSurlignage, onNote, onSignet, onFermer }: Props) {
  const [note, setNote] = useState('')
  const surlignage = annotations.find((a) => a.type === 'surlignage')
  const aSignet = annotations.some((a) => a.type === 'signet')

  return (
    <Feuille titre="Options de la phrase" onFermer={onFermer} hauteur="75vh">
      <blockquote style={{ borderLeft: '4px solid var(--teal)', paddingLeft: 12, marginBottom: '1rem' }}>{phrase.texte}</blockquote>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '1rem' }}>
        <button className="plai-btn" type="button" onClick={onEcouter}>Écouter cette phrase</button>
        <button className="plai-btn-ghost" type="button" onClick={onSignet}>{aSignet ? 'Retirer le signet' : 'Poser un signet'}</button>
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
              onClick={() => onSurligner(c)}
              style={{ background: s.fond, color: '#1a1814', textDecoration: `underline ${s.motif}`, textUnderlineOffset: 4, borderColor: surlignage?.couleur === c ? 'var(--teal)' : undefined, borderWidth: surlignage?.couleur === c ? 3 : 1 }}
            >
              Surligner en {s.nom} ({s.motifNom})
            </button>
          )
        })}
      </div>
      {surlignage && <button className="plai-btn-ghost" type="button" onClick={onRetirerSurlignage}>Retirer le surlignage</button>}

      <form
        style={{ marginTop: '1.25rem' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (note.trim()) onNote(note.trim())
        }}
      >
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
        <p id="aide-note" style={{ color: 'var(--text2)', marginTop: 4 }}>Seul vous voyez cette note ; elle reste sur cet appareil.</p>
        <button className="plai-btn" type="submit" disabled={note.trim() === ''} style={{ marginTop: 8 }}>Enregistrer la note</button>
      </form>
    </Feuille>
  )
}
