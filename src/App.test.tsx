import { render, screen } from '@testing-library/react'
import { it, expect } from 'vitest'
import { App } from './App'

it('affiche le nom et le bouton d’import', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'LivrActif' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ajouter un livre/i })).toBeInTheDocument()
})
