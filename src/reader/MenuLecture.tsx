import { Feuille } from './Feuille'

export type AccesMenu = 'chapitres' | 'recherche' | 'notes' | 'phrase' | 'reglages'

const accès: { cle: AccesMenu; nom: string; aide: string }[] = [
  { cle: 'chapitres', nom: 'Chapitres', aide: 'Aller à un chapitre.' },
  { cle: 'recherche', nom: 'Rechercher', aide: 'Retrouver un nom ou un passage déjà entendu.' },
  { cle: 'notes', nom: 'Mes notes', aide: 'Vos notes, signets et surlignages.' },
  { cle: 'phrase', nom: 'Cette phrase', aide: 'Surligner, noter ou marquer la phrase en cours.' },
  { cle: 'reglages', nom: 'Réglages', aide: 'Taille du texte, police, couleurs, défilement.' },
]

/** Menu de lecture : grands boutons nommés, dans la zone du pouce (feuille en bas d'écran). */
export function MenuLecture({ phraseDisponible, onChoisir, onFermer }: { phraseDisponible: boolean; onChoisir(a: AccesMenu): void; onFermer(): void }) {
  return (
    <Feuille titre="Menu" onFermer={onFermer} hauteur="75vh">
      <ul style={{ listStyle: 'none', display: 'grid', gap: 10 }}>
        {accès.map((a) => (
          <li key={a.cle}>
            <button
              type="button"
              className="plai-btn-ghost"
              style={{ width: '100%', minHeight: 56, textAlign: 'left', display: 'block', height: 'auto', padding: '10px 14px' }}
              disabled={a.cle === 'phrase' && !phraseDisponible}
              onClick={() => onChoisir(a.cle)}
              aria-describedby={`aide-menu-${a.cle}`}
            >
              {a.nom}
            </button>
            <span id={`aide-menu-${a.cle}`} style={{ display: 'block', color: 'var(--text2)', fontSize: 16, marginTop: 2, paddingInline: 4 }}>{a.aide}</span>
          </li>
        ))}
      </ul>
    </Feuille>
  )
}
