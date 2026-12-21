import { Icone } from './Icone'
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
}

/** Barre du bas, toujours visible : la lecture, puis les accès au livre, chaque pictogramme avec son nom. */
export function BarreAudio({ etat, optionsDisponible, onLecture, onPause, onPrecedente, onSuivante, onChapitres, onRecherche, onOptions, onNotes }: Props) {
  const enLecture = etat === 'lecture'
  return (
    <div data-barre-audio className="barre">
      <div className="barre-transport">
        <button className="barre-bouton" type="button" onClick={onPrecedente}><Icone nom="precedente" />Phrase précédente</button>
        <button className="barre-bouton" type="button" onClick={enLecture ? onPause : onLecture}>
          <span className="barre-rond"><Icone nom={enLecture ? 'pause' : 'lecture'} taille={28} /></span>
          {enLecture ? 'Pause' : 'Lecture'}
        </button>
        <button className="barre-bouton" type="button" onClick={onSuivante}><Icone nom="suivante" />Phrase suivante</button>
      </div>
      <div className="barre-acces">
        <button className="barre-bouton" type="button" onClick={onChapitres}><Icone nom="chapitres" />Chapitres</button>
        <button className="barre-bouton" type="button" onClick={onRecherche}><Icone nom="rechercher" />Rechercher</button>
        <button className="barre-bouton" type="button" disabled={!optionsDisponible} onClick={onOptions}><Icone nom="annoter" />Annoter</button>
        <button className="barre-bouton" type="button" onClick={onNotes}><Icone nom="notes" />Mes notes</button>
      </div>
    </div>
  )
}
