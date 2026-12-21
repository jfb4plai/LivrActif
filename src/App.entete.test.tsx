import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { Bibliotheque } from './reader/bibliotheque'

const sw = vi.hoisted(() => ({ options: undefined as undefined | { onNeedRefresh(): void; onRegisteredSW(url: string, reg?: { update(): Promise<void> }): void }, activer: vi.fn(async (_recharger?: boolean) => {}) }))
vi.mock('virtual:pwa-register', () => ({ registerSW: (o: NonNullable<typeof sw.options>) => { sw.options = o; return sw.activer } }))

let n = 0
async function monter(avecLivre = false) {
  const bib = await Bibliotheque.ouvrir(`app-entete-${++n}`)
  if (avecLivre) await bib.enregistrer({
    format: 1, id: 'entete', titre: 'Le Passeur', auteur: '', langue: 'fr', source: { type: 'daisy-texte' }, audios: ['audio/a.mp3'],
    chapitres: [{ id: 'c1', titre: 'C1', phrases: [{ id: 'p1', texte: 'Une phrase.', type: 'texte', para: 1, audio: 0, debut: 0, fin: 1000, statut: 'source' }] }],
  }, [new Blob([new Uint8Array(3)])])
  render(<App bib={bib} />)
  await screen.findByRole('button', { name: /ajouter un livre/i })
}
const annoncer = () => act(async () => sw.options!.onNeedRefresh())
const BANDEAU = /nouvelle version de LivrActif est prête/

beforeEach(() => sw.activer.mockClear())

describe('en-tête', () => {
  it('porte le seul lien vers le mode d’emploi, ouvert à part', async () => {
    await monter()
    const liens = screen.getAllByRole('link', { name: 'Mode d’emploi' })
    expect(liens).toHaveLength(1)
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Mode d’emploi' })).toBe(liens[0])
    expect(liens[0]).toHaveAttribute('href', '/mode-emploi.html')
    expect(liens[0]).toHaveAttribute('target', '_blank')
    expect(liens[0]).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })
})

describe('titre « LivrActif »', () => {
  it('ramène de la lecture à « Mes livres »', async () => {
    await monter(true)
    const ouvrir = await screen.findByRole('button', { name: 'Ouvrir Le Passeur' })
    await act(async () => void fireEvent.click(ouvrir))
    await screen.findByText('Une phrase.')
    await act(async () => void fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'LivrActif, revenir à mes livres' })))
    expect(await screen.findByRole('button', { name: 'Ouvrir Le Passeur' })).toBeInTheDocument()
    expect(screen.queryByText('Une phrase.')).not.toBeInTheDocument()
  })
})

describe('mise à jour', () => {
  it('ne dit rien tant qu’aucune version n’attend', async () => {
    await monter()
    expect(screen.queryByText(BANDEAU)).not.toBeInTheDocument()
  })

  it('annonce la nouvelle version ; « Mettre à jour » l’active', async () => {
    await monter()
    await annoncer()
    expect(screen.getByRole('alert')).toHaveTextContent('Tes livres et tes notes restent sur cet appareil.')
    expect(sw.activer).not.toHaveBeenCalled()
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' })))
    expect(sw.activer).toHaveBeenCalledWith(true)
  })

  it('« Plus tard » retire le bandeau sans rien activer', async () => {
    await monter()
    await annoncer()
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Plus tard' })))
    expect(screen.queryByText(BANDEAU)).not.toBeInTheDocument()
    expect(sw.activer).not.toHaveBeenCalled()
  })

  it('fenêtre ouverte : ne met pas à jour, demande de la fermer d’abord', async () => {
    await monter()
    await annoncer()
    const fenetre = document.body.appendChild(document.createElement('div'))
    fenetre.setAttribute('role', 'dialog')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' })))
    expect(sw.activer).not.toHaveBeenCalled()
    expect(screen.getByText('Ferme d’abord la fenêtre ouverte.')).toBeInTheDocument()
    fenetre.remove()
  })

  it('cherche une version au retour sur l’application', async () => {
    await monter()
    const update = vi.fn(async () => {})
    act(() => sw.options!.onRegisteredSW('sw.js', { update }))
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(update).toHaveBeenCalled()
  })
})
