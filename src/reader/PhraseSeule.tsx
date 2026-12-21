import type { PhraseIndexee } from '../core/format'
import type { Annotation, Portee } from './annotations'
import { Etiquettes } from './Etiquettes'
import type { Ancrage } from './reglages'

const PLACE: Record<Ancrage, string> = { haut: 'flex-start', milieu: 'center', bas: 'flex-end' }

/** Mode « une phrase à la fois » : seule la phrase lue, grande, toujours au même endroit. */
interface Props {
  phrase: PhraseIndexee | undefined
  ancrage: Ancrage
  onToucher(index: number): void
  annotations: Map<string, Annotation[]>
  onNote(index: number, portee: Portee): void
}

export function PhraseSeule({ phrase, ancrage, onToucher, annotations, onNote }: Props) {
  if (!phrase) return <p style={{ opacity: 0.8 }}>Ce livre ne contient pas de texte.</p>
  return (
    <div style={{ minHeight: '45vh', display: 'flex', flexDirection: 'column', justifyContent: PLACE[ancrage] }}>
      <Etiquettes notes={annotations.get(phrase.id) ?? []} onOuvrir={(portee) => onNote(phrase.index, portee)} />
      <button
        type="button"
        aria-current="true"
        data-phrase={phrase.id}
        onClick={() => onToucher(phrase.index)}
        style={{
          background: 'var(--lecture-phrase, #fde68a)',
          color: 'var(--lecture-phrase-texte, #1a1814)',
          outline: '3px solid var(--lecture-contour, #0f6e56)',
          outlineOffset: 1,
          border: 'none',
          borderRadius: 8,
          font: 'inherit',
          fontSize: '1.25em',
          lineHeight: 'inherit',
          textAlign: 'left',
          padding: '0.5em 0.6em',
          minHeight: 44,
          cursor: 'pointer',
        }}
      >
        {phrase.texte}
      </button>
    </div>
  )
}
