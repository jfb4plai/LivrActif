import { nomNote, type Annotation, type Portee } from './annotations'

export const badge = { display: 'inline-block', marginRight: 6, padding: '0 6px', border: '1px solid #0f6e56', borderRadius: 4, background: '#e1f5ee', color: '#0f6e56', fontSize: 16, fontWeight: 700 } as const

/** Les étiquettes de note d'une phrase, sur leur propre ligne juste au-dessus d'elle : une par portée. */
export function Etiquettes({ notes, onOuvrir }: { notes: Annotation[]; onOuvrir(portee: Portee): void }) {
  const ecrites = notes.filter((a) => a.type === 'note')
  if (ecrites.length === 0) return null
  const portees = [...new Set(ecrites.map((a): Portee => a.portee ?? 'phrase'))]
  return (
    <span style={{ display: 'block' }}>
      {portees.map((portee) => {
        const nom = nomNote({ portee })
        const apercu = ecrites.find((a) => (a.portee ?? 'phrase') === portee && a.texte)?.texte?.slice(0, 80)
        return (
          <button
            key={portee}
            type="button"
            aria-label={`Ouvrir : ${nom}`}
            title={apercu}
            onClick={() => onOuvrir(portee)}
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 16, minHeight: 44, minWidth: 44 }}
          >
            <span style={badge}>{nom}</span>
          </button>
        )
      })}
    </span>
  )
}
