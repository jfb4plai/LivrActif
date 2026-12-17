import { useEffect, useRef, type ReactNode } from 'react'

/** Feuille en bas d'écran : le focus y entre à l'ouverture, Échap la ferme, le focus revient au bouton d'origine. */
export function Feuille({ titre, onFermer, children, hauteur = '60vh' }: { titre: string; onFermer(): void; children: ReactNode; hauteur?: string }) {
  const panneau = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null
    panneau.current?.focus()
    return () => avant?.focus()
  }, [])

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer()
    }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [onFermer])

  return (
    <div
      ref={panneau}
      role="dialog"
      aria-label={titre}
      tabIndex={-1}
      style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, maxHeight: hauteur, overflowY: 'auto',
        background: 'var(--surface)', color: 'var(--text)', borderTop: '2px solid var(--teal)', padding: '1rem 1.25rem 1.5rem',
        fontFamily: "'DM Sans', sans-serif", fontSize: 16, lineHeight: 1.5, boxShadow: '0 -4px 16px rgba(0,0,0,0.15)',
      }}
    >
      <div style={{ maxWidth: 560, marginInline: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 22 }}>{titre}</h2>
          <button className="plai-btn-ghost" type="button" onClick={onFermer}>Fermer</button>
        </div>
        {children}
      </div>
    </div>
  )
}
