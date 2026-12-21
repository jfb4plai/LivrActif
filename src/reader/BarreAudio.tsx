import type { EtatLecteur } from './lecteur-audio'

interface Props {
  etat: EtatLecteur
  /** Annoter agit sur la phrase en cours : indisponible dans un livre sans phrase. */
  optionsDisponible: boolean
  onLecture(): void
  onPause(): void
  onPrecedente(): void
  onSuivante(): void
  onChapitres(): void
  onRecherche(): void
  onOptions(): void
  onNotes(): void
  onMenu(): void
}

const cible = { minHeight: 48, paddingInline: 4, lineHeight: 1.25, borderRadius: 12 } as const

/** Barre du bas, toujours visible : la lecture, puis les accès au livre. La vitesse et les réglages sont dans Menu. */
export function BarreAudio({ etat, optionsDisponible, onLecture, onPause, onPrecedente, onSuivante, onChapitres, onRecherche, onOptions, onNotes, onMenu }: Props) {
  const enLecture = etat === 'lecture'
  return (
    <div
      data-barre-audio
      style={{ position: 'sticky', bottom: 0, background: 'var(--surface)', borderTop: '1px solid var(--border2)', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: '0.5rem 0.5rem', color: 'var(--text)' }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, maxWidth: 560, marginInline: 'auto' }}>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onPrecedente}>Phrase précédente</button>
        <button className="plai-btn" type="button" style={cible} onClick={enLecture ? onPause : onLecture}>
          {enLecture ? 'Pause' : 'Lecture'}
        </button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onSuivante}>Phrase suivante</button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onChapitres}>Chapitres</button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onRecherche}>Rechercher</button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onNotes}>Mes notes</button>
        <button className="plai-btn-ghost" type="button" style={cible} disabled={!optionsDisponible} onClick={onOptions}>Annoter</button>
        <button className="plai-btn-ghost" type="button" style={cible} onClick={onMenu}>Menu</button>
      </div>
    </div>
  )
}
