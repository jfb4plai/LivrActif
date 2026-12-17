import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import { it, expect } from 'vitest'
import { App } from './App'
import { Bibliotheque } from './reader/bibliotheque'

it('affiche le nom et le bouton d’import', async () => {
  const bib = await Bibliotheque.ouvrir('app-test')
  render(<App bib={bib} />)
  expect(screen.getByRole('heading', { name: 'LivrActif' })).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: /ajouter un livre/i })).toBeInTheDocument()
})
