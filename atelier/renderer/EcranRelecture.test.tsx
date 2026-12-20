import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projet } from '../../src/core/assemblage'
import type { ApiAtelier } from './api'
import { FournisseurAtelier, useAtelier } from './contexte'
import { EcranRelecture } from './EcranRelecture'
import { projetEssai } from './fixture-projet'
import { projetEpubEssai, TROIS_CHAPITRES } from './fixture-epub'

vi.mock('../../src/core/livre-epub', async (importer) => {
  const reel = await importer<typeof import('../../src/core/livre-epub')>()
  return { ...reel, corrigerPhrase: vi.fn(reel.corrigerPhrase) }
})
import { corrigerPhrase } from '../../src/core/livre-epub'
vi.mock('./lecteur-clip', () => ({ jouerClip: vi.fn(() => ({ arreter: vi.fn() })) }))
import { jouerClip } from './lecteur-clip'

let projet: Projet
let api: ApiAtelier & { sauverProjet: ReturnType<typeof vi.fn>; lireFichier: ReturnType<typeof vi.fn> }
beforeEach(async () => {
  projet = await projetEssai()
  api = { lireFichier: vi.fn(async () => new Uint8Array([9, 9])), sauverProjet: vi.fn(async () => {}) } as never
  vi.mocked(jouerClip).mockClear()
})
afterEach(() => vi.useRealTimers())

function Sonde() {
  const { projet: p } = useAtelier()
  return <p data-testid="sonde">{p!.livre.chapitres.flatMap((c) => c.phrases).filter((x) => x.statut === 'relue').map((x) => x.id).join(',')}</p>
}
function monter(p: Projet = projet, opts?: Parameters<typeof userEvent.setup>[0]) {
  const rendu = render(<FournisseurAtelier api={api} initial={{ projet: p, dossier: '/p', page: 'relecture' }}><EcranRelecture /><Sonde /></FournisseurAtelier>)
  return { user: userEvent.setup(opts), ...rendu }
}
const chapitre = (nom: RegExp) => screen.getByRole('button', { name: nom })
const champ = () => screen.getByLabelText('Texte de la phrase') as HTMLTextAreaElement

describe('EcranRelecture : navigation', () => {
  it('liste les chapitres avec leur décompte', () => {
    monter()
    expect(chapitre(/^Un — 1 à relire en priorité · 1 non relues/)).toBeInTheDocument()
    expect(chapitre(/^Deux — 2 à relire en priorité · 2 non relues/)).toBeInTheDocument()
    expect(chapitre(/^Trois — 0 à relire en priorité · 1 non relues/)).toBeInTheDocument()
  })

  it('filtre par file, signalées d’abord', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    const liste = () => within(screen.getByRole('list', { name: 'Phrases' })).getAllByRole('button').map((b) => b.textContent)
    expect(liste()[0]).toContain('(phrase vide)')
    expect(liste()).toHaveLength(4)
    await user.click(screen.getByRole('button', { name: 'Non relues' }))
    expect(liste()).toHaveLength(2)
    expect(liste()[0]).toContain('Elle rit.')
    await user.click(screen.getByRole('button', { name: 'À relire en priorité' }))
    expect(liste()).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Relues' }))
    expect(screen.queryByRole('list', { name: 'Phrases' })).not.toBeInTheDocument()
    expect(screen.getByText(/Aucune phrase dans cette liste/)).toBeInTheDocument()
  })
})

describe('EcranRelecture : une phrase', () => {
  it('le champ de correction est pré-rempli, avec label, exemple et aide', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /Elle rit\./ }))
    expect(champ()).toHaveValue('Elle rit.')
    expect(champ()).toHaveAttribute('placeholder', expect.stringMatching(/^ex\. :/))
    expect(champ()).toHaveAccessibleDescription('Ce que l’élève lira à l’écran. Corrigez ce que la narratrice dit vraiment.')
  })

  it('si Whisper diffère, les deux propositions s’affichent et un clic remplace le texte', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /^Oui\./ }))
    expect(screen.getByRole('button', { name: /Parakeet : Oui\./ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Whisper : Thank you for watching/ }))
    expect(champ()).toHaveValue('Thank you for watching')
    expect(screen.getByTestId('sonde')).toHaveTextContent('')
  })

  it('pas de propositions quand les moteurs s’accordent ou que Whisper manque', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /Elle rit\./ }))
    expect(screen.queryByRole('button', { name: /Whisper :/ })).not.toBeInTheDocument()
  })

  it('Écouter joue le clip de la phrase', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /Elle rit\./ }))
    await user.click(screen.getByRole('button', { name: 'Écouter' }))
    expect(api.lireFichier).toHaveBeenCalledWith('/src/a000002.mp3')
    expect(jouerClip).toHaveBeenCalledWith(new Uint8Array([9, 9]), 0, 2)
  })

  it('Entrée valide la phrase et passe à la suivante de la file', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: 'À relire en priorité' }))
    await user.click(screen.getByRole('button', { name: /phrase vide/ }))
    await user.clear(champ())
    await user.type(champ(), 'Elle pleure.{Enter}')
    expect(screen.getByTestId('sonde')).toHaveTextContent('c2-0004')
    expect(champ()).toHaveValue('Oui.')
  })

  it('le texte est affiché comme texte, jamais comme HTML', async () => {
    const alerte = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const p: Projet = JSON.parse(JSON.stringify(projet))
    p.livre.chapitres[1].phrases[0].texte = '<img src=x onerror=alert(1)>'
    const { user, container } = monter(p)
    await user.click(chapitre(/^Deux/))
    expect(screen.getAllByText('<img src=x onerror=alert(1)>').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: /<img src=x/ }))
    expect(container.querySelector('img')).toBeNull()
    expect(alerte).not.toHaveBeenCalled()
  })
})

describe('EcranRelecture : marquer le chapitre', () => {
  it('demande confirmation en disant combien de phrases n’ont pas été relues une par une', async () => {
    const { user } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /Marquer le chapitre comme relu/ }))
    expect(screen.getByText(/2 phrases non signalées n’ont pas été relues une par une\./)).toBeInTheDocument()
    expect(screen.getByTestId('sonde')).toHaveTextContent('')
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByTestId('sonde')).toHaveTextContent('')
    await user.click(screen.getByRole('button', { name: /Marquer le chapitre comme relu/ }))
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(screen.getByTestId('sonde')).toHaveTextContent('c2-0001,c2-0002,c2-0003,c2-0004')
  })
})

describe('EcranRelecture : enregistrement', () => {
  it('différé de 1 s, sans bloquer la frappe', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { user } = monter(projet, { advanceTimers: vi.advanceTimersByTime })
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /Elle rit\./ }))
    await user.type(champ(), '{Enter}')
    expect(api.sauverProjet).not.toHaveBeenCalled()
    await act(async () => void vi.advanceTimersByTime(1100))
    expect(api.sauverProjet).toHaveBeenCalledTimes(1)
    expect(api.sauverProjet.mock.calls[0][0]).toBe('/p')
  })

  it('forcé à la fermeture de l’écran', async () => {
    const { user, unmount } = monter()
    await user.click(chapitre(/^Deux/))
    await user.click(screen.getByRole('button', { name: /Elle rit\./ }))
    await user.type(champ(), '{Enter}')
    expect(api.sauverProjet).not.toHaveBeenCalled()
    unmount()
    expect(api.sauverProjet).toHaveBeenCalledTimes(1)
  })
})

describe('EcranRelecture : outils du livre', () => {
  it('ouvre « Remplacer partout » et « Dictionnaire du livre » depuis l’écran', async () => {
    const { user } = monter()
    await user.click(screen.getByRole('button', { name: 'Remplacer partout' }))
    expect(screen.getByRole('region', { name: 'Remplacer partout' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dictionnaire du livre' }))
    expect(screen.getByRole('region', { name: 'Dictionnaire du livre' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Remplacer partout' })).not.toBeInTheDocument()
    await user.click(within(screen.getByRole('region', { name: 'Dictionnaire du livre' })).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('region', { name: 'Dictionnaire du livre' })).not.toBeInTheDocument()
  })
})

describe('EcranRelecture : livre EPUB', () => {
  function SondeEpub() {
    const { projet: p } = useAtelier()
    const e = p as import('../../src/core/assemblage').ProjetEpub
    return <p data-testid="a-jour">{Object.entries(e.voixAJour).map(([k, v]) => `${k}:${v}`).join(',')}</p>
  }
  function monterEpub() {
    const p = projetEpubEssai(TROIS_CHAPITRES, true)
    render(<FournisseurAtelier api={api} initial={{ projet: p, dossier: '/p', page: 'relecture' }}><EcranRelecture /><SondeEpub /></FournisseurAtelier>)
    return userEvent.setup()
  }
  beforeEach(() => { vi.mocked(corrigerPhrase).mockClear() })

  it('corriger une phrase appelle corrigerPhrase et affiche « voix à refaire pour ce chapitre » à côté du seul chapitre touché', async () => {
    const user = monterEpub()
    expect(screen.queryByText(/voix à refaire pour ce chapitre/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Sous Louis XIV/ }))
    await user.clear(champ())
    await user.type(champ(), 'Sous Louis XV, la cour.')
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(corrigerPhrase).toHaveBeenCalledWith(expect.anything(), 'c1-p1', 'Sous Louis XV, la cour.')
    expect(screen.getByRole('button', { name: /^Chapitre 1 — voix à refaire pour ce chapitre — / })).toBeInTheDocument()
    expect(screen.getAllByText(/voix à refaire pour ce chapitre/)).toHaveLength(1)
    expect(screen.getByTestId('a-jour')).toHaveTextContent('c1:false,c2:true,c3:true')
  })

  it('valider sans changer le texte marque la phrase relue sans périmer la voix', async () => {
    const user = monterEpub()
    await user.click(screen.getByRole('button', { name: /^Sous Louis XIV/ }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    expect(corrigerPhrase).not.toHaveBeenCalled()
    expect(screen.getByTestId('a-jour')).toHaveTextContent('c1:true,c2:true,c3:true')
  })

  it('« Marquer le chapitre comme relu » ne périme pas la voix', async () => {
    const user = monterEpub()
    await user.click(screen.getByRole('button', { name: 'Marquer le chapitre comme relu' }))
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(screen.getByTestId('a-jour')).toHaveTextContent('c1:true,c2:true,c3:true')
  })

  it('aucune écoute de clip DAISY, aucun signal ni proposition de moteur', async () => {
    const user = monterEpub()
    await user.click(screen.getByRole('button', { name: /^Sous Louis XIV/ }))
    expect(screen.queryByRole('button', { name: 'Écouter' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Whisper|Parakeet/ })).not.toBeInTheDocument()
    expect(champ()).toHaveAccessibleDescription(/Modifier le texte oblige à refaire la voix du chapitre/)
  })

  it('« Remplacer partout » ne périme que les chapitres dont le texte a changé', async () => {
    const user = monterEpub()
    await user.click(screen.getByRole('button', { name: 'Remplacer partout' }))
    await user.type(screen.getByLabelText('Mot ou expression à remplacer'), 'Louis')
    await user.type(screen.getByLabelText('Remplacer par'), 'Léon')
    await user.click(screen.getByRole('button', { name: /^Remplacer partout \(2\)/ }))
    await waitFor(() => expect(screen.getByTestId('a-jour')).toHaveTextContent('c1:false,c2:true,c3:false'))
  })
})
