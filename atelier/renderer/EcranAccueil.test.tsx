import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { assemblerLivre, titreDuProjet } from '../../src/core/assemblage'
import { lireDaisyAudio } from '../../src/core/daisy-audio'
import { fichiersMiniAudio, sourceDe, type OptionsMiniAudio } from '../../src/core/__fixtures__/mini-daisy-audio'
import type { ApiAtelier } from './api'
import { FournisseurAtelier, useAtelier } from './contexte'
import { EcranAccueil } from './EcranAccueil'

const DOSSIER = '/livres/mini'

function faireApi(o: { handy?: string | null; fichiers?: Map<string, Uint8Array>; projets?: { id: string; titre: string; dossier: string }[]; option?: OptionsMiniAudio } = {}) {
  const fichiers = o.fichiers ?? fichiersMiniAudio(o.option)
  const src = sourceDe(fichiers)
  let handy = o.handy === undefined ? '/Applications/Handy.app/Contents/MacOS/handy' : o.handy
  const api = {
    choisirDossier: vi.fn(async () => DOSSIER),
    choisirFichier: vi.fn(async () => '/Volumes/Handy/Handy.app/Contents/MacOS/handy'),
    lireFichier: vi.fn((c: string) => src.lire(c.replace(`${DOSSIER}/`, ''))),
    existe: vi.fn((c: string) => src.existe(c.replace(`${DOSSIER}/`, ''))),
    handy: vi.fn(async () => ({ chemin: handy, essais: ['/Volumes/Handy/Handy.app/Contents/MacOS/handy', '/Applications/Handy.app/Contents/MacOS/handy'] })),
    definirHandy: vi.fn(async (c: string) => void (handy = c)),
    projets: vi.fn(async () => o.projets ?? []),
    dossierDe: vi.fn(async (id: string) => `/projets/${id}`),
    lireProjet: vi.fn(async () => null),
    sauverProjet: vi.fn(async () => {}),
  } as unknown as ApiAtelier & Record<string, ReturnType<typeof vi.fn>>
  return api
}

function Sonde() {
  const { projet, page } = useAtelier()
  return <p data-testid="sonde">{projet ? `projet:${titreDuProjet(projet)}` : 'aucun'}|{page}</p>
}
const monter = (api: ApiAtelier) => {
  render(<FournisseurAtelier api={api}><EcranAccueil /><Sonde /></FournisseurAtelier>)
  return userEvent.setup()
}

describe('EcranAccueil : Handy', () => {
  it('Handy introuvable : message, emplacements essayés, bouton pour le choisir', async () => {
    const api = faireApi({ handy: null })
    const user = monter(api)
    expect(await screen.findByText(/Handy n’est pas trouvé/)).toBeInTheDocument()
    expect(screen.getByText('/Applications/Handy.app/Contents/MacOS/handy')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Choisir Handy/ }))
    expect(api.choisirFichier).toHaveBeenCalled()
    expect(api.definirHandy).toHaveBeenCalledWith('/Volumes/Handy/Handy.app/Contents/MacOS/handy')
    expect(await screen.findByText(/Handy est prêt/)).toBeInTheDocument()
  })

  it('le chemin de Handy peut aussi être saisi : champ avec label, exemple et aide', async () => {
    const api = faireApi({ handy: null })
    const user = monter(api)
    const champ = await screen.findByLabelText('Emplacement de Handy')
    expect(champ).toHaveAttribute('placeholder', expect.stringMatching(/Handy/))
    expect(champ).toHaveAccessibleDescription(/.{25,}/)
    await user.type(champ, '/chez/moi/handy')
    await user.click(screen.getByRole('button', { name: /Enregistrer ce chemin/ }))
    expect(api.definirHandy).toHaveBeenCalledWith('/chez/moi/handy')
  })

  it('Handy trouvé : affiche son chemin', async () => {
    monter(faireApi())
    expect(await screen.findByText(/Handy est prêt/)).toBeInTheDocument()
    expect(screen.getByLabelText('Emplacement de Handy')).toHaveValue('/Applications/Handy.app/Contents/MacOS/handy')
  })
})

describe('EcranAccueil : ouvrir un DAISY', () => {
  it('le bouton est actif même sans Handy, mais l’étape Transcrire annonce que Handy manque', async () => {
    const user = monter(faireApi({ handy: null }))
    await screen.findByText(/Handy n’est pas trouvé/)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un livre DAISY' }))
    expect(await screen.findByText(/Livre ouvert/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Transcrire/ })).toBeDisabled()
    expect(screen.getByText(/Handy manque/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Relire/ })).toBeEnabled()
  })

  it('ouvre un DAISY audio : crée le projet, le sauve et passe à l’étape suivante possible', async () => {
    const api = faireApi()
    const user = monter(api)
    await screen.findByText(/Handy est prêt/)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un livre DAISY' }))
    await waitFor(() => expect(screen.getByTestId('sonde')).toHaveTextContent('projet:Mini audio'))
    expect(api.dossierDe).toHaveBeenCalledWith('FR-MINI-AUDIO-1')
    const [dossier, projet] = (api.sauverProjet as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(dossier).toBe('/projets/FR-MINI-AUDIO-1')
    expect(projet.dossierSource).toBe(DOSSIER)
    expect(screen.getByRole('button', { name: /Transcrire/ })).toBeEnabled()
    expect(screen.getByText(/7 phrases/)).toBeInTheDocument()
  })

  it('un DAISY qui a déjà son texte : message de lireDaisyAudio', async () => {
    const user = monter(faireApi({ option: { multimediaType: 'audioFullText' } }))
    await user.click(screen.getByRole('button', { name: 'Ouvrir un livre DAISY' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/déjà son texte/)
    expect(screen.getByTestId('sonde')).toHaveTextContent('aucun')
  })

  it('un dossier sans ncc.html : erreur lisible', async () => {
    const f = fichiersMiniAudio()
    f.delete('ncc.html')
    const user = monter(faireApi({ fichiers: f }))
    await user.click(screen.getByRole('button', { name: 'Ouvrir un livre DAISY' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/ncc\.html/)
  })

  it('un projet existant (même identifiant) est proposé en reprise, pas recréé', async () => {
    const daisy = await lireDaisyAudio(sourceDe(fichiersMiniAudio()))
    const existant = { ...assemblerLivre(daisy, [{ id: 'c1-0001', moteur: 'parakeet' as const, texte: 'Déjà fait.' }]), dossierSource: DOSSIER }
    const api = faireApi({ projets: [{ id: 'FR-MINI-AUDIO-1', titre: 'Mini audio', dossier: '/projets/FR-MINI-AUDIO-1' }] })
    ;(api.lireProjet as ReturnType<typeof vi.fn>).mockResolvedValue(existant)
    const user = monter(api)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un livre DAISY' }))
    expect(await screen.findByText(/a déjà un projet/)).toBeInTheDocument()
    expect(api.sauverProjet).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Reprendre/ }))
    await waitFor(() => expect(screen.getByTestId('sonde')).toHaveTextContent('projet:Mini audio'))
    expect(api.sauverProjet).not.toHaveBeenCalled()
  })

  it('le champ du dossier a label, exemple et aide', async () => {
    monter(faireApi())
    const champ = screen.getByLabelText('Dossier du livre DAISY')
    expect(champ).toHaveAttribute('placeholder', expect.stringContaining('Firmin_-_Autobiographie_d_un_grignoteur_de_livre'))
    expect(champ).toHaveAccessibleDescription('Le dossier qui contient le fichier ncc.html.')
  })
})
