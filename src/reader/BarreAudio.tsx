import type { EtatLecteur } from './lecteur-audio'

interface Props {
  etat: EtatLecteur
  onLecture(): void
  onPause(): void
  onPrecedente(): void
  onSuivante(): void
  onMenu(): void
}

const cible = { minHeight: 48, minWidth: 48 } as const

export function BarreAudio({ etat, onLecture, onPause, onPrecedente, onSuivante, onMenu }: Props) {
  const enLecture = etat === 'lecture'
  return (
    <div
      style={{ position: 'sticky', bottom: 0, background: 'var(--surface)', borderTop: '1px solid var(--border2)', padding: '0.75rem 1rem', color: 'var(--text)' }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onPrecedente}>Phrase précédente</button>
        <button className="plai-btn" type="button" style={{ ...cible, minWidth: 110 }} onClick={enLecture ? onPause : onLecture}>
          {enLecture ? 'Pause' : 'Lecture'}
        </button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onSuivante}>Phrase suivante</button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onMenu}>Menu</button>
      </div>
    </div>
  )
}
