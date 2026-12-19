import { Feuille } from './Feuille'

export interface EntreeChapitre {
  titre: string
  /** Index global de la première phrase, ou -1 si le chapitre est vide. */
  premiere: number
}

export function PanneauChapitres({ chapitres, courant, lus, onChoisir, onFermer }: {
  chapitres: EntreeChapitre[]
  courant: number
  /** Index des chapitres lus de suite jusqu'au bout. */
  lus: ReadonlySet<number>
  onChoisir(indexPhrase: number): void
  onFermer(): void
}) {
  return (
    <Feuille titre="Chapitres" onFermer={onFermer}>
      <ol style={{ listStyle: 'none' }}>
        {chapitres.map((c, i) => (
          <li key={i} style={{ marginBottom: 6 }}>
            <button
              type="button"
              className="plai-btn-ghost"
              style={{ width: '100%', textAlign: 'left', fontWeight: i === courant ? 700 : 400, borderColor: i === courant ? 'var(--teal)' : undefined }}
              aria-current={i === courant ? 'true' : undefined}
              disabled={c.premiere < 0}
              onClick={() => onChoisir(c.premiere)}
            >
              {c.titre}{c.premiere < 0 ? ' (sans texte)' : ''}
              {i === courant && <span style={{ marginLeft: 8, fontWeight: 700, color: 'var(--teal)' }}> En cours</span>}
              {lus.has(i) && <span style={{ marginLeft: 8, fontWeight: 700, color: 'var(--teal)' }}> Lu</span>}
            </button>
          </li>
        ))}
      </ol>
    </Feuille>
  )
}
