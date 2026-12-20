import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projet } from '../../src/core/assemblage'
import type { ApiAtelier } from './api'
import { FournisseurAtelier } from './contexte'
import { EcranExport } from './EcranExport'
import { validerPhrase } from './etat-relecture'
import { projetEssai } from './fixture-projet'

vi.mock('./exporter', async (importer) => ({ ...(await importer<typeof import('./exporter')>()), exporterLivre: vi.fn() }))
import { exporterLivre } from './exporter'
const exporter = vi.mocked(exporterLivre)

let projet: Projet
let api: ApiAtelier & { choisirSortie: ReturnType<typeof vi.fn>; ecrireFichier: ReturnType<typeof vi.fn>; lireFichier: ReturnType<typeof vi.fn> }
beforeEach(async () => {
  projet = await projetEssai()
  api = { choisirSortie: vi.fn(async () => '/sortie/mini-audio-E07.zip'), ecrireFichier: vi.fn(async () => {}), lireFichier: vi.fn(async () => new Uint8Array([1])) } as never
  exporter.mockReset()
  exporter.mockResolvedValue(new Blob([new Uint8Array([7, 8, 9])]))
})

const monter = (p: Projet = projet) => {
  render(<FournisseurAtelier api={api} initial={{ projet: p, dossier: '/p', page: 'export' }}><EcranExport /></FournisseurAtelier>)
  return userEvent.setup()
}
const bouton = () => screen.getByRole('button', { name: 'Exporter' })
const code = () => screen.getByLabelText("Code de l'élève")
const mdp = () => screen.getByLabelText('Mot de passe', { selector: '#export-mdp' })
const mdp2 = () => screen.getByLabelText('Mot de passe (encore une fois)')
const droits = () => screen.getByRole('checkbox', { name: /Je confirme que cet élève remplit la condition d’accès de la bibliothèque/ })

async function toutRemplir(user: ReturnType<typeof userEvent.setup>) {
  await user.type(code(), 'E07')
  await user.type(mdp(), 'motdepasse1')
  await user.type(mdp2(), 'motdepasse1')
  await user.click(droits())
}

describe('EcranExport : annonce des phrases non relues', () => {
  it('donne les nombres et prévient que les élèves verront un avertissement', () => {
    monter(validerPhrase(projet, 'c1-0002'))
    expect(screen.getByText(/7 phrases transcrites, 1 relues, 6 non relues \(dont 3 à relire en priorité\)\. Les élèves verront un avertissement à l’ouverture\./)).toBeInTheDocument()
  })
  it('tout relu : le dit, sans avertissement', () => {
    let p = projet
    for (const id of p.livre.chapitres.flatMap((c) => c.phrases).map((x) => x.id)) p = validerPhrase(p, id)
    monter(p)
    expect(screen.getByText(/Toutes les phrases sont relues/)).toBeInTheDocument()
    expect(screen.queryByText(/avertissement/)).not.toBeInTheDocument()
  })
})

describe('EcranExport : DAISY audio, export protégé', () => {
  it('« Exporter » reste désactivé tant que manquent le code, le mot de passe (2 fois, 8 caractères) et la case des droits', async () => {
    const user = monter()
    expect(bouton()).toBeDisabled()
    await user.type(code(), 'E07')
    expect(bouton()).toBeDisabled()
    await user.type(mdp(), 'court')
    await user.type(mdp2(), 'court')
    await user.click(droits())
    expect(bouton()).toBeDisabled()
    expect(screen.getByText(/au moins 8 caractères/i)).toBeInTheDocument()
    await user.clear(mdp())
    await user.clear(mdp2())
    await user.type(mdp(), 'motdepasse1')
    await user.type(mdp2(), 'motdepasse2')
    expect(bouton()).toBeDisabled()
    expect(screen.getByText(/ne sont pas identiques/i)).toBeInTheDocument()
    await user.clear(mdp2())
    await user.type(mdp2(), 'motdepasse1')
    expect(bouton()).toBeEnabled()
    await user.click(droits())
    expect(bouton()).toBeDisabled()
  })

  it('chaque champ a un exemple et une aide ; le texte d’aide dit ce que protège le mot de passe', () => {
    monter()
    expect(code()).toHaveAttribute('placeholder', 'ex. : E07')
    expect(code()).toHaveAccessibleDescription('Un code, jamais un nom. Il sert à retrouver à qui le fichier est destiné.')
    expect(mdp()).toHaveAccessibleDescription(/À transmettre à l’élève ou à sa famille par un autre canal que le fichier\./)
    expect(screen.getByText(/protège le fichier pendant son transfert/)).toBeInTheDocument()
    expect(screen.getByText(/pas la copie une fois importée|sans mot de passe/)).toBeInTheDocument()
    expect(screen.getByText(/L’application n’enregistre aucun diagnostic\./)).toBeInTheDocument()
  })

  it('exporte : nom proposé, destinataire et mot de passe transmis, fichier écrit', async () => {
    const user = monter()
    await toutRemplir(user)
    await user.click(bouton())
    await waitFor(() => expect(api.ecrireFichier).toHaveBeenCalled())
    expect(api.choisirSortie).toHaveBeenCalledWith('mini-audio-E07.zip')
    const arg = exporter.mock.calls[0][0]
    expect(arg.destinataire).toBe('E07')
    expect(arg.motDePasse).toBe('motdepasse1')
    expect(arg.projet).toBe(projet)
    await arg.lireAudio('a000001.mp3')
    expect(api.lireFichier).toHaveBeenCalledWith('/src/a000001.mp3')
    expect(api.ecrireFichier).toHaveBeenCalledWith('/sortie/mini-audio-E07.zip', new Uint8Array([7, 8, 9]))
    expect(await screen.findByText(/Livre enregistré/)).toBeInTheDocument()
    expect(code()).toHaveValue('E07')
    expect(mdp()).toHaveValue('')
  })

  it('annuler le choix du fichier n’écrit rien', async () => {
    api.choisirSortie.mockResolvedValue(null)
    const user = monter()
    await toutRemplir(user)
    await user.click(bouton())
    await waitFor(() => expect(api.choisirSortie).toHaveBeenCalled())
    expect(exporter).not.toHaveBeenCalled()
    expect(api.ecrireFichier).not.toHaveBeenCalled()
  })

  it('l’export ne bloque pas l’écran : progression par fichier audio', async () => {
    let terminer!: (b: Blob) => void
    exporter.mockImplementation(async (o) => {
      o.progression?.(1, 2)
      return new Promise<Blob>((r) => (terminer = r))
    })
    const user = monter()
    await toutRemplir(user)
    await user.click(bouton())
    expect(await screen.findByText(/Fichier audio 1 sur 2/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '1')
    expect(bouton()).toBeDisabled()
    terminer(new Blob([new Uint8Array([1])]))
    expect(await screen.findByText(/Livre enregistré/)).toBeInTheDocument()
  })

  it('une erreur d’export est dite clairement', async () => {
    exporter.mockRejectedValue(new Error('Le fichier audio a000002.mp3 n’a pas pu être lu (absent).'))
    const user = monter()
    await toutRemplir(user)
    await user.click(bouton())
    expect(await screen.findByRole('alert')).toHaveTextContent('a000002.mp3')
    expect(api.ecrireFichier).not.toHaveBeenCalled()
  })

  it('un code élève avec des espaces est nettoyé, un code vide ne passe pas', async () => {
    const user = monter()
    await user.type(code(), '  ')
    expect(bouton()).toBeDisabled()
  })
})

describe('EcranExport : où le fichier est enregistré', () => {
  const synchro = '/Users/jf/Library/CloudStorage/OneDrive-Personnel/livres/mini-audio-E07.zip'
  const montrerBoutons = (user: ReturnType<typeof userEvent.setup>) => user.click(bouton())

  it('prévient avant d’écrire dans un dossier synchronisé, sans rien écrire tant que l’enseignant n’a pas décidé', async () => {
    api.choisirSortie.mockResolvedValueOnce(synchro)
    const user = monter()
    await toutRemplir(user)
    await montrerBoutons(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/OneDrive/)
    expect(screen.getByRole('alert')).toHaveTextContent(/rien n’est envoyé sur Internet/i)
    expect(api.ecrireFichier).not.toHaveBeenCalled()
  })

  it('« Enregistrer quand même » écrit dans ce dossier', async () => {
    api.choisirSortie.mockResolvedValueOnce(synchro)
    const user = monter()
    await toutRemplir(user)
    await montrerBoutons(user)
    await user.click(await screen.findByRole('button', { name: 'Enregistrer quand même' }))
    await waitFor(() => expect(api.ecrireFichier).toHaveBeenCalledWith(synchro, expect.any(Uint8Array)))
  })

  it('« Choisir un autre dossier » rouvre le choix et écrit dans le nouveau dossier', async () => {
    api.choisirSortie.mockResolvedValueOnce(synchro).mockResolvedValueOnce('/Volumes/CLE/mini-audio-E07.zip')
    const user = monter()
    await toutRemplir(user)
    await montrerBoutons(user)
    await user.click(await screen.findByRole('button', { name: 'Choisir un autre dossier' }))
    await waitFor(() => expect(api.ecrireFichier).toHaveBeenCalledWith('/Volumes/CLE/mini-audio-E07.zip', expect.any(Uint8Array)))
    expect(api.choisirSortie).toHaveBeenCalledTimes(2)
  })

  it('un dossier ordinaire s’enregistre sans avertissement', async () => {
    const user = monter()
    await toutRemplir(user)
    await montrerBoutons(user)
    await waitFor(() => expect(api.ecrireFichier).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Enregistrer quand même' })).not.toBeInTheDocument()
  })

  it('après l’export, « Ouvrir le dossier » montre le fichier dans le Finder ou l’Explorateur', async () => {
    const ouvrirDossier = vi.fn(async () => {})
    ;(api as unknown as { ouvrirDossier: typeof ouvrirDossier }).ouvrirDossier = ouvrirDossier
    const user = monter()
    await toutRemplir(user)
    await montrerBoutons(user)
    await user.click(await screen.findByRole('button', { name: 'Ouvrir le dossier' }))
    expect(ouvrirDossier).toHaveBeenCalledWith('/sortie/mini-audio-E07.zip')
  })
})

