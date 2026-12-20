import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Projet, ProjetEpub } from '../../src/core/assemblage'
import { enWav16 } from '../../src/core/audio-clip'
import type { ApiAtelier } from './api'
import { Cadre, PageVoix } from './App'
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
    expect(vitesse).toHaveAccessibleDescription('1 = normale ; 0,8 = plus lente. Les pauses entre les phrases suivent la vitesse : plus lente, elles s’allongent. Un changement de vitesse, de modèle ou de locuteur vous sera proposé de refaire tout le livre.')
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

  it('crédit de la voix : celle du projet, avec la licence upmc', async () => {
    monter(faireApi())
    expect(await screen.findByText('Voix : fr_FR-upmc-medium (locuteur 0) — licence CC BY-SA 4.0 (jeu de données UPMC), lecture locale.')).toBeInTheDocument()
  })

  it('autre modèle dans le projet : aucune licence affirmée', async () => {
    const p = { ...projetEpubEssai(TROIS_CHAPITRES), voix: 'fr_FR-siwis-medium (locuteur 0)', reglageVoix: { modele: '/voix/fr_FR-siwis-medium.onnx', locuteur: 0, vitesse: 1 } }
    monter(faireApi(), p)
    expect(await screen.findByText('Voix : fr_FR-siwis-medium — licence du modèle à vérifier, lecture locale.')).toBeInTheDocument()
  })

  it('le crédit suit la voix du projet, pas le réglage actuel de Piper', async () => {
    monter(faireApi({ piper: { ...PIPER_OK, modele: '/voix/fr_FR-siwis-medium.onnx' } }))
    expect(await screen.findByText(/^Voix : fr_FR-upmc-medium \(locuteur 0\) — licence CC BY-SA 4\.0/)).toBeInTheDocument()
    expect(screen.queryByText(/siwis-medium — licence/)).toBeNull()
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

/** Bloque Piper tant que `liberer()` n'est pas appelé ; mémorise chaque appel. */
function piperBloque() {
  const attentes: (() => void)[] = []
  const synth = (t: string[]) => new Promise<Uint8Array[]>((resolve) => { attentes.push(() => resolve(t.map(() => wav()))) })
  return { synth, liberer: () => attentes.splice(0).forEach((f) => f()), nombre: () => attentes.length }
}
const syntheseEnCours = (api: ReturnType<typeof faireApi>) => waitFor(() => expect(api.synthetiserChapitre).toHaveBeenCalled())

function Pilote({ autre }: { autre?: ProjetEpub }) {
  const { changerProjet, ouvrirProjet, projet } = useAtelier()
  const texte = projet?.kind === 'epub' ? projet.livre.chapitres[0].phrases[0].texte : ''
  return (
    <div>
      <p data-testid="texte">{texte}</p>
      <button type="button" onClick={() => projet?.kind === 'epub' && changerProjet({ ...projet, livre: { ...projet.livre, chapitres: projet.livre.chapitres.map((c, i) => (i === 0 ? { ...c, phrases: c.phrases.map((ph, k) => (k === 0 ? { ...ph, texte: 'Texte corrigé en relecture.' } : ph)) } : c)) } })}>Corriger en relecture</button>
      <button type="button" onClick={() => autre && ouvrirProjet('/autre', autre)}>Ouvrir un autre livre</button>
    </div>
  )
}

describe('EcranVoix — la fabrication ne survit pas à la navigation (C1)', () => {
  it('pendant la fabrication, « Modifier les réglages de Piper » est désactivé et expliqué', async () => {
    const api = faireApi({ synth: piperBloque().synth })
    const { user } = monter(api)
    const bouton = await screen.findByRole('button', { name: 'Modifier les réglages de Piper' })
    expect(bouton).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Fabriquer la voix' }))
    await syntheseEnCours(api)
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAccessibleDescription(/Arrêtez la fabrication/)
  })

  it('les boutons des étapes sont désactivés pendant la fabrication, réactivés après l’arrêt', async () => {
    const bloc = piperBloque()
    const api = faireApi({ synth: bloc.synth })
    render(<FournisseurAtelier api={api} initial={{ projet: projetEpubEssai(TROIS_CHAPITRES), dossier: '/p', page: 'voix' }}><Cadre /></FournisseurAtelier>)
    const user = userEvent.setup()
    const nav = await screen.findByRole('navigation', { name: 'Étapes' })
    const boutons = within(nav).getAllByRole('button')
    expect(boutons.every((b) => !(b as HTMLButtonElement).disabled)).toBe(true)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await syntheseEnCours(api)
    expect(boutons.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
    expect(screen.getByText(/étapes sont verrouillées/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Arrêter' }))
    bloc.liberer()
    await waitFor(() => expect(boutons.every((b) => !(b as HTMLButtonElement).disabled)).toBe(true))
  })

  it('un autre livre ouvert pendant le calcul : rien de l’ancien n’est ramené ni écrit dans le dossier du nouveau', async () => {
    const bloc = piperBloque()
    const api = faireApi({ synth: bloc.synth })
    const autre = { ...projetEpubEssai([['Autre livre.']]), livre: { ...projetEpubEssai([['Autre livre.']]).livre, id: 'autre-livre', titre: 'Autre' } }
    render(<FournisseurAtelier api={api} initial={{ projet: projetEpubEssai(TROIS_CHAPITRES), dossier: '/p', page: 'voix' }}><EcranVoix encoder={encoder} /><Pilote autre={autre} /></FournisseurAtelier>)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await syntheseEnCours(api)
    api.sauverProjet.mockClear()
    await user.click(screen.getByRole('button', { name: 'Ouvrir un autre livre' }))
    bloc.liberer()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeEnabled())
    expect(screen.getByTestId('texte')).toHaveTextContent('Autre livre.')
    expect(api.sauverProjet).not.toHaveBeenCalled()
  })

  it('l’écran quitté pendant le calcul : aucune sauvegarde ni changement du projet après coup, et la fabrication reste verrouillée jusqu’à sa fin', async () => {
    const bloc = piperBloque()
    const api = faireApi({ synth: bloc.synth })
    function Hote() {
      const [visible, setVisible] = useState(true)
      return <>{visible && <EcranVoix encoder={encoder} />}<button type="button" onClick={() => setVisible(false)}>Quitter</button><button type="button" onClick={() => setVisible(true)}>Revenir</button><Pilote /></>
    }
    render(<FournisseurAtelier api={api} initial={{ projet: projetEpubEssai(TROIS_CHAPITRES), dossier: '/p', page: 'voix' }}><Hote /></FournisseurAtelier>)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await syntheseEnCours(api)
    api.sauverProjet.mockClear()
    await user.click(screen.getByRole('button', { name: 'Quitter' }))
    await user.click(screen.getByRole('button', { name: 'Corriger en relecture' }))
    await user.click(screen.getByRole('button', { name: 'Revenir' }))
    // Revenu à l'écran Voix avant la fin : une deuxième fabrication est impossible.
    expect(await screen.findByRole('button', { name: 'Fabriquer la voix' })).toBeDisabled()
    bloc.liberer()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeEnabled())
    expect(api.sauverProjet).not.toHaveBeenCalled()
    expect(screen.getByTestId('texte')).toHaveTextContent('Texte corrigé en relecture.')
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(1) // le démontage a arrêté la suite
  })
})

describe('EcranVoix — réglage de voix lié au projet (I1)', () => {
  const PIPER_PIERRE = { ...PIPER_OK, locuteur: 1 }
  const avecReglage = (r: { modele: string; locuteur: number; vitesse: number }, aJour = true): ProjetEpub => ({ ...projetEpubEssai(TROIS_CHAPITRES, aJour), reglageVoix: r })
  const REGLAGE_OK = { modele: '/voix/fr_FR-upmc-medium.onnx', locuteur: 0, vitesse: 1 }

  it('la vitesse proposée est celle du projet', async () => {
    monter(faireApi(), avecReglage({ ...REGLAGE_OK, vitesse: 0.8 }))
    expect(await screen.findByLabelText('Vitesse de lecture')).toHaveValue(0.8)
  })

  it('première fabrication : le réglage et la description de la voix sont inscrits et sauvés avant la synthèse', async () => {
    const api = faireApi({ piper: PIPER_PIERRE })
    const { user } = monter(api)
    const vitesse = await screen.findByLabelText('Vitesse de lecture')
    await user.clear(vitesse)
    await user.type(vitesse, '0.9')
    api.synthetiserChapitre.mockImplementationOnce(async (t: string[]) => {
      // À ce stade, le projet sauvé porte déjà le réglage.
      const sauve = api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub
      expect(sauve.reglageVoix).toEqual({ modele: '/voix/fr_FR-upmc-medium.onnx', locuteur: 1, vitesse: 0.9, nombresBelges: true })
      return t.map(() => wav())
    })
    await user.click(screen.getByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    const dernier = api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub
    expect(dernier.reglageVoix).toEqual({ modele: '/voix/fr_FR-upmc-medium.onnx', locuteur: 1, vitesse: 0.9, nombresBelges: true })
    expect(dernier.voix).toBe('fr_FR-upmc-medium (locuteur 1)')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('même réglage : pas de question, la reprise garde les chapitres à jour', async () => {
    const api = faireApi()
    const p = avecReglage(REGLAGE_OK)
    p.voixAJour.c3 = false
    // c1 et c2 à jour avec leur fichier sur disque
    await api.ecrireAudioChapitre('/p', 0, Uint8Array.of(1))
    await api.ecrireAudioChapitre('/p', 1, Uint8Array.of(1))
    const { user } = monter(api, p)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(1)
  })

  it('la vitesse change : le champ part de la vitesse du projet, une autre valeur déclenche la confirmation', async () => {
    const api = faireApi()
    const p = avecReglage({ ...REGLAGE_OK, vitesse: 0.8 })
    p.voixAJour.c3 = false
    const { user } = monter(api, p)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    expect(screen.queryByRole('alertdialog')).toBeNull() // même vitesse : on reprend
    await waitFor(() => expect(api.synthetiserChapitre).toHaveBeenCalled())
    await screen.findByText(/Voix fabriquée/)
    const vitesse = screen.getByLabelText('Vitesse de lecture')
    await user.clear(vitesse)
    await user.type(vitesse, '1.2')
    await user.click(screen.getByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  })

  it.each([
    ['le locuteur', PIPER_OK, { ...REGLAGE_OK, locuteur: 1 }],
    ['le modèle', PIPER_OK, { ...REGLAGE_OK, modele: '/voix/fr_FR-siwis-medium.onnx' }],
  ])('%s change et un chapitre est à jour : confirmation avant tout, « Annuler » ne touche à rien', async (_nom, piper, ancien) => {
    const api = faireApi({ piper })
    const p = avecReglage(ancien)
    p.voixAJour.c3 = false
    const { user } = monter(api, p)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(/sonneraient différemment/)
    expect(api.synthetiserChapitre).not.toHaveBeenCalled()
    expect(api.sauverProjet).not.toHaveBeenCalled()
    await user.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(api.synthetiserChapitre).not.toHaveBeenCalled()
    expect(api.sauverProjet).not.toHaveBeenCalled()
    expect(screen.getByTestId('sonde')).toHaveTextContent('{"c1":true,"c2":true,"c3":false}')
  })

  it('« Refaire tout le livre avec ce réglage » : tous les chapitres sont refaits avec le nouveau réglage, inscrit dans le projet', async () => {
    const api = faireApi({ piper: PIPER_PIERRE })
    await api.ecrireAudioChapitre('/p', 0, Uint8Array.of(1)) // des fichiers déjà là : ils ne doivent pas faire sauter les chapitres
    await api.ecrireAudioChapitre('/p', 1, Uint8Array.of(1))
    await api.ecrireAudioChapitre('/p', 2, Uint8Array.of(1))
    const { user } = monter(api, avecReglage(REGLAGE_OK))
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Refaire tout le livre avec ce réglage' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(3)
    const dernier = api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub
    expect(dernier.reglageVoix).toEqual({ modele: '/voix/fr_FR-upmc-medium.onnx', locuteur: 1, vitesse: 1 })
    expect(dernier.voix).toBe('fr_FR-upmc-medium (locuteur 1)')
    expect(dernier.voixAJour).toEqual({ c1: true, c2: true, c3: true })
  })

  it('réglage différent mais aucun chapitre à jour : pas de question, le nouveau réglage est inscrit', async () => {
    const api = faireApi({ piper: PIPER_PIERRE })
    const { user } = monter(api, avecReglage(REGLAGE_OK, false))
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).reglageVoix?.locuteur).toBe(1)
  })

  it('projet sans réglage connu (ancien fichier) : pas de question', async () => {
    const api = faireApi({ piper: PIPER_PIERRE })
    const { user } = monter(api, projetEpubEssai(TROIS_CHAPITRES, true))
    await api.ecrireAudioChapitre('/p', 0, Uint8Array.of(1))
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await waitFor(() => expect(api.sauverProjet).toHaveBeenCalled())
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('après un changement de voix, le projet sauvé décrit la nouvelle voix (celle que l’export inscrit)', async () => {
    const api = faireApi({ piper: { ...PIPER_OK, modele: '/voix/fr_FR-siwis-medium.onnx', locuteur: 0 } })
    const { user } = monter(api, avecReglage(REGLAGE_OK))
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Refaire tout le livre avec ce réglage' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).voix).toBe('fr_FR-siwis-medium (locuteur 0)')
    expect(screen.getByText('Voix : fr_FR-siwis-medium — licence du modèle à vérifier, lecture locale.')).toBeInTheDocument()
  })
})

describe('EcranVoix — nombres à la belge', () => {
  const REGLAGE_OK = { modele: '/voix/fr_FR-upmc-medium.onnx', locuteur: 0, vitesse: 1 }
  const NOMBRES = [['Il avait 99 ans en 1975.'], ['Rien ici.'], ['Fin.']]
  const envoyes = (api: ReturnType<typeof faireApi>) => api.synthetiserChapitre.mock.calls.map((c) => c[0] as string[])

  it('projet neuf : case cochée, libellé, aide liée avec exemple ; l’essai et la fabrication lisent à la belge', async () => {
    const api = faireApi()
    const { user } = monter(api, projetEpubEssai(NOMBRES))
    const case_ = await screen.findByLabelText('Lire les nombres à la belge (septante, nonante)')
    expect(case_).toBeChecked()
    expect(case_).toHaveAccessibleDescription(/70 se dit septante, 90 nonante, 80 reste quatre-vingts\. Le texte affiché ne change pas\..*1975 se dit mille neuf cent septante-cinq/)
    await user.click(screen.getByRole('button', { name: 'Écouter un essai' }))
    await waitFor(() => expect(api.synthetiserChapitre).toHaveBeenCalledWith(['Il avait nonante-neuf ans en mille neuf cent septante-cinq.'], 1))
    await user.click(screen.getByRole('button', { name: 'Fabriquer la voix' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect(envoyes(api).some((t) => t[0] === 'Il avait nonante-neuf ans en mille neuf cent septante-cinq.')).toBe(true)
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).reglageVoix?.nombresBelges).toBe(true)
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).livre.chapitres[0].phrases[0].texte).toBe('Il avait 99 ans en 1975.')
  })

  it('ancien projet (réglage sans la clé) : case décochée, voix de France inchangée', async () => {
    const api = faireApi()
    const p: ProjetEpub = { ...projetEpubEssai(NOMBRES, true), reglageVoix: REGLAGE_OK }
    const { user } = monter(api, p)
    expect(await screen.findByLabelText('Lire les nombres à la belge (septante, nonante)')).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Écouter un essai' }))
    await waitFor(() => expect(api.synthetiserChapitre).toHaveBeenCalledWith(['Il avait 99 ans en 1975.'], 1))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('cocher la case sur un projet dont des chapitres sont à jour : confirmation, puis tous les chapitres sont refaits', async () => {
    const api = faireApi()
    await api.ecrireAudioChapitre('/p', 0, Uint8Array.of(1))
    await api.ecrireAudioChapitre('/p', 1, Uint8Array.of(1))
    await api.ecrireAudioChapitre('/p', 2, Uint8Array.of(1))
    const p: ProjetEpub = { ...projetEpubEssai(NOMBRES, true), reglageVoix: REGLAGE_OK }
    const { user } = monter(api, p)
    await user.click(await screen.findByLabelText('Lire les nombres à la belge (septante, nonante)'))
    await user.click(screen.getByRole('button', { name: 'Fabriquer la voix' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(api.synthetiserChapitre).not.toHaveBeenCalled()
    await user.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    expect(api.sauverProjet).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Fabriquer la voix' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Refaire tout le livre avec ce réglage' }))
    expect(await screen.findByText('Voix fabriquée pour 3 chapitres.')).toBeInTheDocument()
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(3)
    expect(envoyes(api)[0]).toEqual(['Il avait nonante-neuf ans en mille neuf cent septante-cinq.'])
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).reglageVoix).toEqual({ ...REGLAGE_OK, nombresBelges: true })
  })
})

describe('EcranVoix — reprise après interruption (I2)', () => {
  it('le projet est sauvé après chaque chapitre terminé, pas seulement à la fin', async () => {
    const bloc = piperBloque()
    const api = faireApi({ synth: bloc.synth })
    const { user } = monter(api)
    await user.click(await screen.findByRole('button', { name: 'Fabriquer la voix' }))
    await syntheseEnCours(api)
    const sauvesAvant = api.sauverProjet.mock.calls.length
    bloc.liberer() // le chapitre 1 finit
    await waitFor(() => expect(api.sauverProjet.mock.calls.length).toBe(sauvesAvant + 1))
    expect((api.sauverProjet.mock.calls.at(-1)![1] as ProjetEpub).voixAJour).toEqual({ c1: true, c2: false, c3: false })
    await user.click(screen.getByRole('button', { name: 'Arrêter' }))
    bloc.liberer()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fabriquer la voix' })).toBeEnabled())
  })
})

describe('EcranVoix — écoute d’un mot du panneau (I4)', () => {
  it('« Écouter » lit ce qui est saisi dans « Se dit », tel quel, sans y réappliquer le dictionnaire', async () => {
    const api = faireApi()
    const p = { ...projetEpubEssai(TROIS_CHAPITRES, true), prononciation: [{ ecrit: 'XIV', dit: 'quatorze' }, { ecrit: 'quatorzième', dit: 'ne doit pas servir' }] }
    const { user } = monter(api, p)
    const ligne = await screen.findByRole('listitem', { name: 'Mot à vérifier : XIV' })
    const champ = within(ligne).getByLabelText(/^Se dit/)
    await user.clear(champ)
    await user.type(champ, 'quatorzième')
    await user.click(within(ligne).getByRole('button', { name: /Écouter/ }))
    await waitFor(() => expect(api.synthetiserChapitre).toHaveBeenCalledWith(['quatorzième'], 1))
  })

  it('une erreur de Piper à l’écoute d’un mot s’affiche dans le panneau', async () => {
    const api = faireApi({ synth: async () => { throw new Error('Piper a échoué : modèle illisible.') } })
    const { user } = monter(api, projetEpubEssai(TROIS_CHAPITRES, true))
    const ligne = await screen.findByRole('listitem', { name: 'Mot à vérifier : XIV' })
    await user.click(within(ligne).getByRole('button', { name: /Écouter/ }))
    expect(await within(screen.getByRole('region', { name: 'Prononciation' })).findByRole('alert')).toHaveTextContent('Piper a échoué : modèle illisible.')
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
