import { useEffect, useRef } from 'react'
import type { PhraseIndexee } from '../core/format'

interface Props {
  phrases: PhraseIndexee[]
  courante: number
  onToucher(index: number): void
}

const resetBouton = { background: 'none', border: 'none', font: 'inherit', color: 'inherit', textAlign: 'inherit', padding: 0, cursor: 'pointer' } as const

export function TexteChapitre({ phrases, courante, onToucher }: Props) {
  const refCourante = useRef<HTMLButtonElement>(null)

  // La phrase lue reste visible. Pas d'animation pour qui a demandé de réduire les mouvements.
  useEffect(() => {
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    refCourante.current?.scrollIntoView?.({ block: 'center', behavior: reduit ? 'auto' : 'smooth' })
  }, [courante])

  if (phrases.length === 0) {
    return <p style={{ color: 'inherit', opacity: 0.8 }}>Ce chapitre ne contient pas de texte.</p>
  }

  // Les phrases consécutives de même rang de paragraphe forment un paragraphe ; un titre est seul.
  const blocs: PhraseIndexee[][] = []
  for (const p of phrases) {
    const dernier = blocs[blocs.length - 1]
    if (dernier && p.type === 'texte' && dernier[0].type === 'texte' && dernier[0].para === p.para) dernier.push(p)
    else blocs.push([p])
  }

  const bouton = (p: PhraseIndexee) => {
    const estCourante = p.index === courante
    return (
      <button
        key={p.id}
        ref={estCourante ? refCourante : undefined}
        type="button"
        aria-current={estCourante ? 'true' : undefined}
        onClick={() => onToucher(p.index)}
        style={{
          ...resetBouton,
          // Surlignage de la phrase lue : texte sombre sur fond ambre, lisible quel que soit le fond choisi.
          ...(estCourante ? { background: '#fde68a', color: '#1a1814', borderRadius: 4 } : {}),
          minHeight: 44,
        }}
      >
        {p.texte}
      </button>
    )
  }

  return (
    <div>
      {blocs.map((bloc) =>
        bloc[0].type === 'titre' ? (
          <h3 key={bloc[0].id} style={{ fontFamily: "'DM Serif Display', serif", fontSize: '1.4em', lineHeight: 1.3, margin: '1.2em 0 0.6em' }}>
            {bouton(bloc[0])}
          </h3>
        ) : (
          <p key={bloc[0].id} style={{ margin: '0 0 1em' }}>
            {bloc.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ' '}
                {bouton(p)}
              </span>
            ))}
          </p>
        ),
      )}
    </div>
  )
}
