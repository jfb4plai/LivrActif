import { useState } from 'react'

const CLE = 'livractif-amorce-vue'

function dejaVue(): boolean {
  try {
    return localStorage.getItem(CLE) === '1'
  } catch {
    return false
  }
}

function retenir(): void {
  try {
    localStorage.setItem(CLE, '1')
  } catch {
    /* stockage bloqué : l'amorce restera grande, sans conséquence */
  }
}

const VERBES = [
  ['Écoute', 'la voix lit le livre pour toi.'],
  ['Lis', 'la phrase lue s’allume dans le texte.'],
  ['Cherche', 'retrouve un passage que tu as déjà entendu.'],
  ['Annote', 'surligne, ou écris une note qui reste sur ton appareil.'],
] as const

/** Amorce d'ouverture : grande la première fois, puis réduite à une ligne. Aucune animation. */
export function Amorce() {
  const [grande, setGrande] = useState(() => !dejaVue())

  if (!grande) {
    return <p style={{ margin: '0 0 1rem', color: 'var(--text2)' }}>Écoute, lis, cherche, annote : ton livre, à ta façon.</p>
  }
  return (
    <section style={{ background: 'var(--teal-bg)', border: '1px solid var(--teal-border)', borderRadius: 16, padding: '1.25rem', margin: '0 0 1.25rem' }} aria-labelledby="titre-amorce">
      <h2 id="titre-amorce" style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28, lineHeight: 1.2, margin: 0 }}>Ton livre, à ta façon.</h2>
      <p style={{ margin: '0.5rem 0 1rem' }}>Quatre façons d’entrer dans ton livre. Tu peux en changer quand tu veux.</p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
        {VERBES.map(([verbe, texte]) => (
          <li key={verbe} style={{ background: '#fff', borderRadius: 12, padding: '0.75rem 1rem', lineHeight: 1.4 }}>
            <strong style={{ color: 'var(--teal)' }}>{verbe}</strong>
            <span aria-hidden="true"> : </span>
            <span>{texte}</span>
          </li>
        ))}
      </ul>
      <button
        className="plai-btn"
        type="button"
        style={{ marginTop: '1rem' }}
        onClick={() => {
          retenir()
          setGrande(false)
        }}
      >
        J’ai compris
      </button>
    </section>
  )
}
