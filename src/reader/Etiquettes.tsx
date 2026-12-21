import { useEffect, useId, useState } from 'react'
import { nomNote, type Annotation, type Portee } from './annotations'

export const badge = { display: 'inline-block', marginRight: 6, padding: '0 6px', border: '1px solid #0f6e56', borderRadius: 4, background: '#e1f5ee', color: '#0f6e56', fontSize: 16, fontWeight: 700 } as const

/** Les étiquettes de note d'une phrase, sur leur propre ligne juste au-dessus d'elle : une par portée. */
export function Etiquettes({ notes, onOuvrir }: { notes: Annotation[]; onOuvrir(portee: Portee): void }) {
  const ecrites = notes.filter((a) => a.type === 'note')
  if (ecrites.length === 0) return null
  const portees = [...new Set(ecrites.map((a): Portee => a.portee ?? 'phrase'))]
  return (
    <span style={{ display: 'block' }}>
      {portees.map((portee) => (
        <Etiquette key={portee} portee={portee} textes={ecrites.filter((a) => (a.portee ?? 'phrase') === portee && a.texte)} onOuvrir={onOuvrir} />
      ))}
    </span>
  )
}

/** Au survol de la souris, une bulle montre les notes en entier. Au doigt ou au clavier, on ouvre la note. */
function Etiquette({ portee, textes, onOuvrir }: { portee: Portee; textes: Annotation[]; onOuvrir(portee: Portee): void }) {
  // La bulle s'ouvre vers le haut quand l'étiquette est dans le bas de l'écran.
  const [bulle, setBulle] = useState<'dessous' | 'dessus'>()
  const id = useId()
  const nom = nomNote({ portee })
  const visible = bulle !== undefined && textes.length > 0

  useEffect(() => {
    if (!visible) return
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBulle(undefined)
    }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [visible])

  return (
    <span
      style={{ display: 'inline-block', position: 'relative' }}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return
        setBulle(e.currentTarget.getBoundingClientRect().top > window.innerHeight / 2 ? 'dessus' : 'dessous')
      }}
      onPointerLeave={() => setBulle(undefined)}
    >
      <button
        type="button"
        aria-label={`Ouvrir : ${nom}`}
        aria-describedby={visible ? id : undefined}
        onClick={() => {
          setBulle(undefined)
          onOuvrir(portee)
        }}
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 16, minHeight: 44, minWidth: 44 }}
      >
        <span style={badge}>{nom}</span>
      </button>
      {visible && (
        <span
          id={id}
          role="tooltip"
          style={{
            position: 'absolute', left: 0, ...(bulle === 'dessus' ? { bottom: '100%' } : { top: '100%' }), zIndex: 40,
            display: 'block', width: 'max-content', maxWidth: 'min(480px, 80vw)', maxHeight: '50vh', overflowY: 'auto',
            padding: '8px 12px', background: 'var(--surface)', color: 'var(--text)', border: '2px solid #0f6e56', borderRadius: 8,
            boxShadow: '0 4px 16px rgba(0,0,0,0.15)', fontSize: 'max(16px, 0.9em)', fontWeight: 400, textAlign: 'left',
          }}
        >
          {textes.map((a) => (
            <span key={a.id} style={{ display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginBlock: 4 }}>{a.texte}</span>
          ))}
        </span>
      )}
    </span>
  )
}
