import type { PhraseIndexee } from '../core/format'
import type { Ancrage } from './reglages'

const PLACE: Record<Ancrage, string> = { haut: 'flex-start', milieu: 'center', bas: 'flex-end' }

/** Mode « une phrase à la fois » : seule la phrase lue, grande, toujours au même endroit. */
export function PhraseSeule({ phrase, ancrage, onToucher }: { phrase: PhraseIndexee | undefined; ancrage: Ancrage; onToucher(index: number): void }) {
  if (!phrase) return <p style={{ opacity: 0.8 }}>Ce livre ne contient pas de texte.</p>
  return (
    <div style={{ minHeight: '45vh', display: 'flex', flexDirection: 'column', justifyContent: PLACE[ancrage] }}>
      <button
        type="button"
        aria-current="true"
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
