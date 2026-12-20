import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { Amorce } from './Amorce'

// Node 26 expose un localStorage expérimental inutilisable qui masque celui de jsdom : on injecte un stockage simple.
beforeEach(() => {
  const donnees = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => donnees.get(k) ?? null, setItem: (k: string, v: string) => void donnees.set(k, v) })
})
afterEach(() => vi.unstubAllGlobals())

describe('Amorce d’ouverture', () => {
  it('la première fois : grande, avec les quatre verbes expliqués', () => {
    render(<Amorce />)
    expect(screen.getByRole('heading', { name: 'Ton livre, à ta façon.' })).toBeInTheDocument()
    for (const verbe of ['Écoute', 'Lis', 'Cherche', 'Annote']) {
      expect(screen.getByText(verbe, { selector: 'strong' })).toBeInTheDocument()
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'J’ai compris' })).toBeInTheDocument()
  })

  it('« J’ai compris » la réduit à une ligne, sans bouton, et le retient', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Amorce />)
    await user.click(screen.getByRole('button', { name: 'J’ai compris' }))
    expect(screen.queryByRole('button', { name: 'J’ai compris' })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByText('Écoute, lis, cherche, annote : ton livre, à ta façon.')).toBeInTheDocument()
    unmount()
    render(<Amorce />)
    expect(screen.queryByRole('button', { name: 'J’ai compris' })).not.toBeInTheDocument()
    expect(screen.getByText('Écoute, lis, cherche, annote : ton livre, à ta façon.')).toBeInTheDocument()
  })

  it('stockage bloqué : reste grande et ne plante pas, même au clic', async () => {
    const bloque = () => { throw new Error('bloqué') }
    vi.stubGlobal('localStorage', { getItem: bloque, setItem: bloque })
    const user = userEvent.setup()
    render(<Amorce />)
    expect(screen.getByRole('heading', { name: 'Ton livre, à ta façon.' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'J’ai compris' }))
    expect(screen.getByText('Écoute, lis, cherche, annote : ton livre, à ta façon.')).toBeInTheDocument()
  })

  it('aucune animation automatique : pas de classe ni de style d’animation', () => {
    const { container } = render(<Amorce />)
    expect(container.innerHTML).not.toMatch(/animation|transition/i)
  })
})
