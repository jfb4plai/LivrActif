import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assemblerLivre, type ProjetDaisy } from '../../src/core/assemblage'
import { lireDaisyAudio } from '../../src/core/daisy-audio'
import { ErreurHandy } from '../../src/core/handy'
import { fichiersMiniAudio, sourceDe } from '../../src/core/__fixtures__/mini-daisy-audio'
import type { Resultat, Progression } from '../../src/core/transcription'
import type { ApiAtelier } from './api'
import { FournisseurAtelier, useAtelier } from './contexte'
import { EcranTranscription } from './EcranTranscription'

vi.mock('./transcrire', () => ({ lancerPasse: vi.fn() }))
import { lancerPasse } from './transcrire'
const lancer = vi.mocked(lancerPasse)

let projet: ProjetDaisy
beforeEach(async () => {
  projet = { ...assemblerLivre(await lireDaisyAudio(sourceDe(fichiersMiniAudio())), []), dossierSource: '/src' }
  lancer.mockReset()
})
afterEach(() => vi.restoreAllMocks())

function faireApi(journal: Resultat[] = []) {
  return { journal: () => ({ lire: async () => journal, ajouter: async () => {} }) } as unknown as ApiAtelier
}
function Sonde() {
  const { page, projet: p } = useAtelier()
  return <p data-testid="sonde">{page}|{p?.livre.chapitres[0].phrases[0].texte}</p>
}
function monter(journal: Resultat[] = []) {
  render(<FournisseurAtelier api={faireApi(journal)} initial={{ projet, dossier: '/p', page: 'transcription' }}><EcranTranscription /><Sonde /></FournisseurAtelier>)
  return userEvent.setup()
}
const prog = (faits: number, total = 4592, moteur: 'parakeet' | 'whisper' = 'parakeet'): Progression => ({ moteur, faits, total, erreurs: 0, fichier: 'a.mp3' })
const BOUTON_PARAKEET = /1\. Transcrire avec Parakeet \(le texte du livre\)/
const BOUTON_WHISPER = /2\. Second avis avec Whisper \(facultatif\)/

describe('EcranTranscription', () => {
  it('deux boutons distincts ; le second reste désactivé tant que Parakeet n’a pas terminé', async () => {
    monter()
    expect(await screen.findByRole('button', { name: BOUTON_PARAKEET })).toBeEnabled()
    expect(screen.getByRole('button', { name: BOUTON_WHISPER })).toBeDisabled()
  })

  it('le second avis est possible quand tous les clips ont un résultat Parakeet au journal', async () => {
    monter(projet.daisy.clips.map((c) => ({ id: c.id, moteur: 'parakeet' as const, texte: 'x' })))
    await waitFor(() => expect(screen.getByRole('button', { name: BOUTON_WHISPER })).toBeEnabled())
  })

  it('affiche la progression en <progress> et en texte, pendant la passe', async () => {
    let fin!: () => void
    lancer.mockImplementation(async (_m, p, _d, _a, o) => {
      o?.progression?.(prog(1204))
      await new Promise<void>((r) => (fin = r))
      return { projet: p, resultat: { faits: 1204, erreurs: 0, interrompu: true } }
    })
    const user = monter()
    await user.click(await screen.findByRole('button', { name: BOUTON_PARAKEET }))
    expect(await screen.findByText(/1\s204 sur 4\s592 phrases/)).toBeInTheDocument()
    const barre = screen.getByRole('progressbar')
    expect(barre).toHaveAttribute('value', '1204')
    expect(barre).toHaveAttribute('max', '4592')
    expect(screen.getByRole('button', { name: BOUTON_PARAKEET })).toBeDisabled()
    await act(async () => fin())
  })

  it('Arrêter abandonne la passe par AbortSignal et rassure : rien n’est perdu', async () => {
    let signal: AbortSignal | undefined
    let fin!: () => void
    lancer.mockImplementation(async (_m, p, _d, _a, o) => {
      signal = o?.signal
      await new Promise<void>((r) => (fin = r))
      return { projet: p, resultat: { faits: 3, erreurs: 0, interrompu: true } }
    })
    const user = monter()
    await user.click(await screen.findByRole('button', { name: BOUTON_PARAKEET }))
    await user.click(await screen.findByRole('button', { name: 'Arrêter' }))
    expect(signal?.aborted).toBe(true)
    expect(screen.getByText(/rien n’est perdu, la reprise continue où l’arrêt est survenu/i)).toBeInTheDocument()
    await act(async () => fin())
    expect(await screen.findByText(/interrompue/i)).toBeInTheDocument()
  })

  it('à la fin de la passe : le projet réassemblé est en place et un bouton mène à la relecture', async () => {
    const reassemble: ProjetDaisy = JSON.parse(JSON.stringify(projet))
    reassemble.livre.chapitres[0].phrases[0].texte = 'Texte transcrit.'
    lancer.mockResolvedValue({ projet: reassemble, resultat: { faits: 7, erreurs: 1, interrompu: false } })
    const user = monter()
    await user.click(await screen.findByRole('button', { name: BOUTON_PARAKEET }))
    expect(await screen.findByText(/passe terminée/i)).toBeInTheDocument()
    expect(screen.getByText(/1 phrase en erreur/)).toBeInTheDocument()
    expect(screen.getByTestId('sonde')).toHaveTextContent('Texte transcrit.')
    await user.click(screen.getByRole('button', { name: /passer à la relecture/i }))
    expect(screen.getByTestId('sonde')).toHaveTextContent('relecture')
  })

  it('Handy introuvable : message clair, pas de texte vide produit', async () => {
    lancer.mockRejectedValue(new ErreurHandy('absent', 'introuvable'))
    const user = monter()
    await user.click(await screen.findByRole('button', { name: BOUTON_PARAKEET }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Handy ne répond plus. Si l’image Handy est éjectée, montez-la puis reprenez.')
    expect(screen.getByRole('button', { name: BOUTON_PARAKEET })).toBeEnabled()
  })

  it('la durée restante n’est jamais inventée : rien avant 20 clips, puis calculée sur le temps observé', async () => {
    let t = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => t)
    let progression!: (p: Progression) => void
    let fin!: () => void
    lancer.mockImplementation(async (_m, p, _d, _a, o) => {
      progression = o!.progression!
      await new Promise<void>((r) => (fin = r))
      return { projet: p, resultat: { faits: 0, erreurs: 0, interrompu: true } }
    })
    const user = monter()
    await user.click(await screen.findByRole('button', { name: BOUTON_PARAKEET }))
    t += 19_000
    act(() => progression(prog(19, 1000)))
    expect(screen.queryByText(/restant/i)).not.toBeInTheDocument()
    t += 1_000 // 20 clips en 20 s : 1 s par clip, 980 clips restants
    act(() => progression(prog(20, 1000)))
    expect(screen.getByText(/environ 16 min restantes/)).toBeInTheDocument()
    await act(async () => fin())
  })
})
