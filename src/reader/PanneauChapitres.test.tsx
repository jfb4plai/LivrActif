import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { PanneauChapitres } from './PanneauChapitres'

const chapitres = [
  { titre: 'I.', premiere: 0 },
  { titre: 'II.', premiere: 10 },
  { titre: 'III.', premiere: 20 },
  { titre: 'IV.', premiere: -1 },
]

describe('PanneauChapitres', () => {
  it('écrit « Lu » et « En cours » en toutes lettres, pas seulement par la couleur', () => {
    render(<PanneauChapitres chapitres={chapitres} courant={1} lus={new Set([0])} onChoisir={vi.fn()} onFermer={vi.fn()} />)
    expect(screen.getByRole('button', { name: /I\..*Lu/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /II\..*En cours/ })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'III.' })).toBeInTheDocument()
  })

  it('un chapitre en cours déjà lu garde les deux mentions', () => {
    render(<PanneauChapitres chapitres={chapitres} courant={0} lus={new Set([0])} onChoisir={vi.fn()} onFermer={vi.fn()} />)
    expect(screen.getByRole('button', { name: /I\..*En cours.*Lu/ })).toBeInTheDocument()
  })
})
