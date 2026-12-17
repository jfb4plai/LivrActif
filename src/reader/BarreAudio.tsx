import { LIMITES } from './reglages'
import type { EtatLecteur } from './lecteur-audio'

interface Props {
  etat: EtatLecteur
  vitesse: number
  onLecture(): void
  onPause(): void
  onPrecedente(): void
  onSuivante(): void
  onVitesse(v: number): void
  onReglages(): void
}

const cible = { minHeight: 48, minWidth: 48 } as const

export function BarreAudio({ etat, vitesse, onLecture, onPause, onPrecedente, onSuivante, onVitesse, onReglages }: Props) {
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
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onReglages}>Réglages</button>
      </div>
      <div style={{ marginTop: 10, maxWidth: 420, marginInline: 'auto' }}>
        <label htmlFor="vitesse" className="plai-label">
          Vitesse : <strong>{vitesse.toLocaleString('fr-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×</strong>
        </label>
        <input
          id="vitesse"
          type="range"
          min={LIMITES.vitesse.min}
          max={LIMITES.vitesse.max}
          step={LIMITES.vitesse.pas}
          value={vitesse}
          onChange={(e) => onVitesse(Number(e.target.value))}
          style={{ width: '100%', minHeight: 44 }}
          aria-label="Vitesse"
        />
        <p style={{ color: 'var(--text2)', fontSize: 16 }}>Ralentit ou accélère la voix sans la déformer.</p>
      </div>
    </div>
  )
}
