import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Projet, ProjetEpub } from '../../src/core/assemblage'
import { enWav16 } from '../../src/core/audio-clip'
import type { ApiAtelier } from './api'
import { PageVoix } from './App'
import { FournisseurAtelier, useAtelier } from './contexte'
import { EcranVoix } from './EcranVoix'
import { projetEpubEssai, TROIS_CHAPITRES } from './fixture-epub'
import { projetEssai } from './fixture-projet'

const wav = () => enWav16({ echantillons: new Float32Array(200).fill(0.1), frequence: 22050 })
const PIPER_OK = { programme: '/opt/piper', modele: '/voix/fr_FR-upmc-medium.onnx', locuteur: 0, essais: ['/opt/piper'] }

type FauxMocks = 'piper' | 'synthetiserChapitre' | 'ecrireAudioChapitre' | 'lireAudioChapitre' | 'sauverProjet' | 'dossierDe'
function faireApi(o: { piper?: unknown; synth?: (t: string[], v: number, signal?: AbortSignal) => Promise<Uint8Array[]> } = {}) {
  const disque = new Map<number, Uint8Array>()
  return {
    piper: vi.fn(async () => o.piper ?? PIPER_OK),
    synthetiserChapitre: vi.fn(o.synth ?? (async (t: string[]) => t.map(() => wav()))),
    ecrireAudioChapitre: vi.fn(async (_d: string, i: number, m: Uint8Array) => { disque.set(i, m) }),
    lireAudioChapitre: vi.fn(async (_d: string, i: number) => disque.get(i) ?? null),
    sauverProjet: vi.fn(async () => {}),
    dossierDe: vi.fn(async (id: string) => `/projets/${id}`),
  } as unknown as Omit<ApiAtelier, FauxMocks> & Record<FauxMocks, ReturnType<typeof vi.fn>> & ApiAtelier
}

function Sonde() {
  const { projet, page } = useAtelier()
  return <p data-testid="sonde">{page}|{projet?.kind === 'epub' ? JSON.stringify(projet.voixAJour) : ''}</p>
}
const encoder = () => Uint8Array.of(1, 2, 3)
function monter(api: ApiAtelier, projet: ProjetEpub = projetEpubEssai(TROIS_CHAPITRES), jouer = vi.fn(() => ({ arreter() {} }))) {
  render(<FournisseurAtelier api={api} initial={{ projet, dossier: '/p', page: 'voix' }}><EcranVoix jouer={jouer} encoder={encoder} /><Sonde /></FournisseurAtelier>)
  return { user: userEvent.setup(), jouer }
}

describe('EcranVoix — essai', () => {
  it('phrase d’essai préremplie, label, exemple et aide ; « Écouter un essai » synthétise une phrase et la joue', async () => {
    const api = faireApi()
    const { user, jouer } = monter(api)
    const champ = await screen.findByLabelText('Phrase d’essai')
    expect(champ).toHaveValue('Sous Louis XIV, la cour.')
    expect(champ).toHaveAttribute('placeholder', 'Le quatorzième siècle commence à Liège.')
    expect(champ).toHaveAccessibleDescription('Piper lit cette phrase sur cet ordinateur. Rien n’est enregistré dans le livre.')
    await user.clear(champ)
    await user.type(champ, 'Bonjour Liège.')
    await user.click(screen.getByRole('button', { name: 'Écouter un essai' }))
    await waitFor(() => expect(jouer).toHaveBeenCalledTimes(1))
    expect(api.synthetiserChapitre).toHaveBeenCalledWith(['Bonjour Liège.'], 1)
  })

  it('applique la prononciation et la vitesse choisie', async () => {
    const api = faireApi()
    const p = { ...projetEpubEssai(TROIS_CHAPITRES), prononciation: [{ ecrit: 'XIV', dit: 'quatorze' }] }
    const { user } = monter(api, p)
    const vitesse = await screen.findByLabelText('Vitesse de lecture')
    expect(vitesse).toHaveValue(1)
    expect(vitesse).toHaveAccessibleDescription('1 = normale ; 0,8 = plus lente. Appliquée à tout le livre.')
    await user.clear(vitesse)
    await user.type(vitesse, '0.8')
    await user.click(screen.getByRole('button', { name: 'Écouter un essai' }))
    await waitFor(() => expect(api.synthetiserChapitre).toHaveBeenCalledWith(['Sous Louis quatorze, la cour.'], 0.8))
  })

  it('vitesse hors de 0,5 à 1,5 : message et boutons désactivés', async () => {
    const { user } = monter(faireApi())
    const vitesse = await screen.findByLabelText('Vitesse de lecture')
    await user.clear(vitesse)
    await user.type(vitesse, '3')
    expect(screen.getByRole('alert')).toHaveTextContent(/entre 0,5 et 1,5/)
    expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeDisabled()
  })

  it('une erreur de Piper s’affiche en français dans une alerte', async () => {
    const api = faireApi({ synth: async () => { throw new Error('Piper a échoué : modèle illisible.') } })
    const { user } = monter(api)
    await user.click(await screen.findByRole('button', { name: 'Écouter un essai' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Piper a échoué : modèle illisible.')
  })
})

describe('EcranVoix — Piper', () => {
  it('affiche le réglage courant et mène à l’accueil', async () => {
    const { user } = monter(faireApi())
    const bloc = await screen.findByRole('region', { name: 'Voix de lecture' })
    expect(bloc).toHaveTextContent('/opt/piper')
    expect(bloc).toHaveTextContent('fr_FR-upmc-medium.onnx')
    await user.click(within(bloc).getByRole('button', { name: 'Modifier les réglages de Piper' }))
    expect(screen.getByTestId('sonde')).toHaveTextContent(/^accueil\|/)
  })

  it('Piper introuvable : boutons désactivés, emplacements essayés nommés', async () => {
    const api = faireApi({ piper: { programme: null, modele: null, locuteur: 0, essais: ['/opt/homebrew/bin/piper', '/usr/local/bin/piper'] } })
    monter(api)
    expect(await screen.findByText(/Piper est introuvable/)).toHaveTextContent('/opt/homebrew/bin/piper')
    expect(screen.getByText(/Piper est introuvable/)).toHaveTextContent('/usr/local/bin/piper')
    expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Écouter un essai' })).toBeDisabled()
  })

  it('modèle non réglé : boutons désactivés avec explication', async () => {
    monter(faireApi({ piper: { ...PIPER_OK, modele: null } }))
    expect(await screen.findByText(/modèle de voix n’est pas indiqué/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeDisabled()
  })

  it('crédit de la voix', async () => {
    monter(faireApi())
    expect(await screen.findByText('Voix : fr_FR-upmc-medium — licence CC BY-SA 4.0 (jeu de données UPMC), lecture locale.')).toBeInTheDocument()
  })

  it('autre modèle : aucune licence affirmée', async () => {
    monter(faireApi({ piper: { ...PIPER_OK, modele: '/voix/fr_FR-siwis-medium.onnx' } }))
    expect(await screen.findByText('Voix : fr_FR-siwis-medium — licence du modèle à vérifier, lecture locale.')).toBeInTheDocument()
  })
})

describe('EcranVoix — fabrication', () => {
  it('le message d’arrêt cite le dernier chapitre terminé dans cette exécution', async () => {
    let appels = 0
    let liberer: () => void = () => {}
    const api = faireApi({
      synth: (t) => {
        if (++appels === 1) return Promise.resolve(t.map(() => wav()))
        return new Promise((resolve) => { liberer = () => resolve(t.map(() => wav())) })
      },
    })
    const p = projetEpubEssai(TROIS_CHAPITRES)
    p.voixAJour.c3 = true // à jour dans le projet, mais sans fichier : refait ; on le marque aussi fini plus tard
    const { user } = monter(api, p)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Chapitre 2 sur 3'))
    await user.click(screen.getByRole('button', { name: 'Arrêter' }))
    liberer()
    expect(await screen.findByText('Arrêté après le chapitre 1. Reprenez quand vous voulez.')).toBeInTheDocument()
  })

  it('compte les chapitres à fabriquer', async () => {
    const p = projetEpubEssai(TROIS_CHAPITRES)
    p.voixAJour.c2 = true
    monter(faireApi(), p)
    expect(await screen.findByText('2 chapitres à fabriquer sur 3')).toBeInTheDocument()
  })

  it('fabrique, sauvegarde et annonce la fin', async () => {
    const api = faireApi()
    const { user } = monter(api)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect(api.ecrireAudioChapitre).toHaveBeenCalledTimes(3)
    expect(api.ecrireAudioChapitre.mock.calls.map((c) => c[0])).toEqual(['/p', '/p', '/p'])
    const dernier = api.sauverProjet.mock.calls.at(-1)!
    expect(dernier[0]).toBe('/p')
    expect((dernier[1] as ProjetEpub).voixAJour).toEqual({ c1: true, c2: true, c3: true })
    expect(screen.getByTestId('sonde')).toHaveTextContent('{"c1":true,"c2":true,"c3":true}')
    expect(screen.getByText('0 chapitre à fabriquer sur 3')).toBeInTheDocument()
  })

  it('montre la progression et « Arrêter » interrompt, garde les chapitres finis', async () => {
    let appels = 0
    let liberer: () => void = () => {}
    const api = faireApi({
      synth: (t) => {
        appels++
        if (appels === 1) return Promise.resolve(t.map(() => wav()))
        return new Promise((resolve) => { liberer = () => resolve(t.map(() => wav())) })
      },
    })
    const { user } = monter(api)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Chapitre 2 sur 3'))
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.getByText('L’arrêt prend effet à la fin du chapitre en cours.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Arrêter' }))
    liberer()
    expect(await screen.findByText('Arrêté après le chapitre 1. Reprenez quand vous voulez.')).toBeInTheDocument()
    expect(api.ecrireAudioChapitre).toHaveBeenCalledTimes(1)
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).voixAJour).toEqual({ c1: true, c2: false, c3: false })
    expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeEnabled()
  })

  it('ErreurSynthese : sauve les chapitres finis et affiche le message', async () => {
    let appels = 0
    const api = faireApi({ synth: async (t) => { if (++appels === 2) throw new Error('disque plein'); return t.map(() => wav()) } })
    const { user } = monter(api)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chapitre 2 (Chapitre 2) : disque plein')
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).voixAJour).toEqual({ c1: true, c2: false, c3: false })
    expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeEnabled()
  })

  it('valider une prononciation met à jour et sauvegarde le projet', async () => {
    const api = faireApi()
    const p = projetEpubEssai(TROIS_CHAPITRES, true)
    const { user } = monter(api, p)
    const ligne = await screen.findByRole('listitem', { name: 'Mot à vérifier : XIV' })
    await user.type(within(ligne).getByLabelText(/^Se dit/), 'quatorze')
    await user.click(within(ligne).getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(api.sauverProjet).toHaveBeenCalled())
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).prononciation).toEqual([{ ecrit: 'XIV', dit: 'quatorze' }])
    expect(screen.getByTestId('sonde')).toHaveTextContent('{"c1":false,"c2":true,"c3":false}')
  })
})

describe('Page Voix (App)', () => {
  const monterPage = (projet?: Projet) => render(<FournisseurAtelier api={faireApi()} initial={projet ? { projet, dossier: '/p', page: 'voix' } : undefined}><PageVoix /><Sonde /></FournisseurAtelier>)

  it('projet DAISY : message neutre et retour à l’accueil', async () => {
    monterPage(await projetEssai())
    expect(screen.getByText(/L’écran Voix concerne les livres venant d’un EPUB/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retour à l’accueil' }))
    expect(screen.getByTestId('sonde')).toHaveTextContent(/^accueil\|/)
  })
  it('sans projet : même message', () => {
    monterPage()
    expect(screen.getByRole('button', { name: 'Retour à l’accueil' })).toBeInTheDocument()
  })
  it('projet EPUB : écran Voix', async () => {
    monterPage(projetEpubEssai(TROIS_CHAPITRES))
    expect(await screen.findByRole('button', { name: 'Fabriquer la voix' })).toBeInTheDocument()
  })
})
