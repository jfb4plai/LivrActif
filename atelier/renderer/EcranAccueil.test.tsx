import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { assemblerLivre, titreDuProjet } from '../../src/core/assemblage'
import { lireDaisyAudio } from '../../src/core/daisy-audio'
import { construireMiniEpub } from '../../src/core/__fixtures__/mini-epub'
import { construireLivreEpub } from '../../src/core/livre-epub'
import { lireEpub } from '../../src/core/epub'
import { fichiersMiniAudio, sourceDe, type OptionsMiniAudio } from '../../src/core/__fixtures__/mini-daisy-audio'
import type { ApiAtelier } from './api'
import { FournisseurAtelier, useAtelier } from './contexte'
import { EcranAccueil } from './EcranAccueil'

const DOSSIER = '/livres/mini'

function faireApi(o: { epub?: Uint8Array | null; piper?: { programme: string | null; modele: string | null; locuteur: number }; handy?: string | null; fichiers?: Map<string, Uint8Array>; projets?: { id: string; titre: string; dossier: string }[]; option?: OptionsMiniAudio } = {}) {
  const fichiers = o.fichiers ?? fichiersMiniAudio(o.option)
  const src = sourceDe(fichiers)
  let handy = o.handy === undefined ? '/Applications/Handy.app/Contents/MacOS/handy' : o.handy
  const api = {
    choisirDossier: vi.fn(async () => DOSSIER),
    choisirFichier: vi.fn(async () => '/Volumes/Handy/Handy.app/Contents/MacOS/handy'),
    lireFichier: vi.fn((c: string) => src.lire(c.replace(`${DOSSIER}/`, ''))),
    choisirEpub: vi.fn(async () => (o.epub === null ? null : { nom: 'livre.epub', octets: o.epub ?? construireMiniEpub() })),
    piper: vi.fn(async () => ({ ...(o.piper ?? { programme: null, modele: null, locuteur: 0 }), essais: ['/opt/piper/bin/piper'] })),
    definirPiper: vi.fn(async () => {}),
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

describe('EcranAccueil : ouvrir un EPUB', () => {
  const ouvrir = async (api: ApiAtelier) => {
    const user = monter(api)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un EPUB' }))
    return user
  }
  const attendu = () => {
    const p = construireLivreEpub(lireEpub(construireMiniEpub()), 'x')
    const phrases = p.livre.chapitres.flatMap((c) => c.phrases)
    return { chapitres: p.livre.chapitres.length, phrases: phrases.length, caracteres: phrases.reduce((n, f) => n + f.texte.length, 0), titre: p.livre.titre, auteur: p.livre.auteur }
  }

  it('affiche titre, auteur, chapitres, phrases, caractères et avertissements ; ne crée rien avant le clic', async () => {
    const api = faireApi({ epub: construireMiniEpub({ chapitreVide: true }) })
    await ouvrir(api)
    const a = (() => {
      const p = construireLivreEpub(lireEpub(construireMiniEpub({ chapitreVide: true })), 'x')
      const ph = p.livre.chapitres.flatMap((c) => c.phrases)
      return { p, n: ph.length, car: ph.reduce((n, f) => n + f.texte.length, 0) }
    })()
    const carte = await screen.findByRole('region', { name: 'Résumé du livre' })
    expect(carte).toHaveTextContent(a.p.livre.titre)
    expect(carte).toHaveTextContent(a.p.livre.auteur)
    expect(carte).toHaveTextContent(`${a.p.livre.chapitres.length} chapitres`)
    expect(carte).toHaveTextContent(`${a.n} phrases`)
    expect(carte).toHaveTextContent(`${a.car} caractères`)
    for (const av of a.p.epub.avertissements) expect(carte).toHaveTextContent(av)
    expect(a.p.epub.avertissements.length).toBeGreaterThan(0)
    expect(api.sauverProjet).not.toHaveBeenCalled()
  })

  it('« Créer le projet » : dossier via dossierDe(id), sauvegarde, projet ouvert, page Relire', async () => {
    const api = faireApi()
    const user = await ouvrir(api)
    await screen.findByRole('region', { name: 'Résumé du livre' })
    const a = attendu()
    expect(screen.getByRole('region', { name: 'Résumé du livre' })).toHaveTextContent(`${a.phrases} phrases`)
    await user.click(screen.getByRole('button', { name: 'Créer le projet' }))
    await waitFor(() => expect(screen.getByTestId('sonde')).toHaveTextContent(`projet:${a.titre}|relecture`))
    const [dossier, projet] = (api.sauverProjet as ReturnType<typeof vi.fn>).mock.calls[0]
    const id = construireLivreEpub(lireEpub(construireMiniEpub()), 'x').livre.id
    expect(api.dossierDe).toHaveBeenCalledWith(id)
    expect(dossier).toBe(`/projets/${id}`)
    expect(projet.kind).toBe('epub')
    expect(projet.livre.source).toEqual({ type: 'epub', voix: expect.stringContaining('fr_FR-upmc-medium') })
    expect(JSON.stringify(projet)).not.toContain('UEsDB') // les octets de l'EPUB ne sont pas gardés
  })

  describe('choix des chapitres à lire à voix haute', () => {
    const casesChapitres = () => screen.getAllByRole('checkbox', { name: /^Inclure dans la voix/ })

    it('chaque chapitre a une case cochée par défaut, avec son titre et son nombre de phrases, et une aide', async () => {
      await ouvrir(faireApi())
      const attenduChapitres = attendu().chapitres
      const cases = casesChapitres()
      expect(cases).toHaveLength(attenduChapitres)
      for (const c of cases) {
        expect(c).toBeChecked()
        expect(c).toHaveAccessibleName(/ \(\d+ phrases?\)$/)
      }
      expect(screen.getByRole('group', { name: /Chapitres à lire à voix haute/ })).toHaveAccessibleDescription(/Décochez ce qui ne doit pas être lu : licence, préface, table des matières/)
    })

    it('décocher un chapitre l’écarte du résumé et du projet créé, qui reste cohérent', async () => {
      const api = faireApi()
      const user = await ouvrir(api)
      await screen.findByRole('region', { name: 'Résumé du livre' })
      const total = attendu()
      const [premiere] = casesChapitres()
      await user.click(premiere)
      expect(premiere).not.toBeChecked()
      const carte = screen.getByRole('region', { name: 'Résumé du livre' })
      expect(carte).toHaveTextContent(`${total.chapitres - 1} chapitres`)
      expect(carte).not.toHaveTextContent(`${total.phrases} phrases`)
      await user.click(screen.getByRole('button', { name: 'Créer le projet' }))
      await waitFor(() => expect(api.sauverProjet).toHaveBeenCalled())
      const projet = (api.sauverProjet as ReturnType<typeof vi.fn>).mock.calls[0][1]
      expect(projet.livre.chapitres).toHaveLength(total.chapitres - 1)
      expect(projet.livre.chapitres.map((c: { id: string }) => c.id)).toEqual(Array.from({ length: total.chapitres - 1 }, (_, i) => `c${i + 1}`))
      expect(projet.livre.audios).toHaveLength(total.chapitres - 1)
      expect(Object.keys(projet.voixAJour)).toHaveLength(total.chapitres - 1)
    })

    it('aucun chapitre coché : message en français et aucune création', async () => {
      const api = faireApi()
      const user = await ouvrir(api)
      await screen.findByRole('region', { name: 'Résumé du livre' })
      for (const c of casesChapitres()) await user.click(c)
      expect(screen.getByRole('alert')).toHaveTextContent('Choisissez au moins un chapitre à lire à voix haute.')
      await user.click(screen.getByRole('button', { name: 'Créer le projet' }))
      expect(api.sauverProjet).not.toHaveBeenCalled()
      expect(screen.getByTestId('sonde')).toHaveTextContent('aucun')
    })
  })

  it('un EPUB protégé : message de ErreurEpub en alerte, rien de créé', async () => {
    const api = faireApi({ epub: construireMiniEpub({ drm: 'adobe' }) })
    await ouvrir(api)
    expect(await screen.findByRole('alert')).toHaveTextContent(/protégé \(DRM\)/)
    expect(screen.queryByRole('button', { name: 'Créer le projet' })).not.toBeInTheDocument()
    expect(api.sauverProjet).not.toHaveBeenCalled()
    expect(screen.getByTestId('sonde')).toHaveTextContent('aucun')
  })

  it('annuler le dialogue ne change rien', async () => {
    const api = faireApi({ epub: null })
    await ouvrir(api)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Résumé du livre' })).not.toBeInTheDocument()
  })

  it('un projet du même identifiant : reprise proposée, aucune sauvegarde sans choix', async () => {
    const existant = construireLivreEpub(lireEpub(construireMiniEpub()), 'fr_FR-upmc-medium')
    const api = faireApi({ projets: [{ id: existant.livre.id, titre: existant.livre.titre, dossier: '/projets/ex' }] })
    ;(api.lireProjet as ReturnType<typeof vi.fn>).mockResolvedValue(existant)
    const user = await ouvrir(api)
    expect(await screen.findByText(/a déjà un projet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Créer le projet' })).not.toBeInTheDocument()
    expect(api.sauverProjet).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Reprendre le projet existant' }))
    await waitFor(() => expect(screen.getByTestId('sonde')).toHaveTextContent(`projet:${existant.livre.titre}|relecture`))
    expect(api.lireProjet).toHaveBeenCalledWith('/projets/ex')
    expect(api.sauverProjet).not.toHaveBeenCalled()
  })
})

describe('EcranAccueil : Piper, selon le type de livre', () => {
  it('avant tout choix : Handy visible, Piper absent', () => {
    monter(faireApi())
    expect(screen.getByLabelText('Emplacement de Handy')).toBeInTheDocument()
    expect(screen.queryByLabelText('Chemin du programme Piper')).not.toBeInTheDocument()
  })

  it('pour un EPUB : Piper visible avec label, exemple et aide ; Handy absent', async () => {
    const api = faireApi({ piper: { programme: '/opt/piper/bin/piper', modele: null, locuteur: 1 } })
    const user = monter(api)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un EPUB' }))
    const prog = await screen.findByLabelText('Chemin du programme Piper')
    const modele = screen.getByLabelText('Chemin du modèle de voix (.onnx)')
    const loc = screen.getByLabelText('Locuteur (0 = Jessica, 1 = Pierre)')
    expect(prog).toHaveAttribute('placeholder', expect.stringContaining('/Users/prenom/livractif-piper/venv312/bin/piper'))
    expect(modele).toHaveAttribute('placeholder', expect.stringContaining('/Users/prenom/livractif-piper/voix/fr_FR-upmc-medium.onnx'))
    for (const c of [prog, modele, loc]) expect(c).toHaveAccessibleDescription(/.{25,}/)
    expect(prog).toHaveAccessibleDescription(/cet ordinateur/)
    expect(prog).toHaveValue('/opt/piper/bin/piper')
    expect(loc).toHaveValue(1)
    expect(screen.queryByLabelText('Emplacement de Handy')).not.toBeInTheDocument()
  })

  it('l’aide du modèle et du locuteur ne promet que ce que l’atelier fait', async () => {
    const user = monter(faireApi())
    await user.click(screen.getByRole('button', { name: 'Ouvrir un EPUB' }))
    const modele = await screen.findByLabelText('Chemin du modèle de voix (.onnx)')
    const loc = screen.getByLabelText('Locuteur (0 = Jessica, 1 = Pierre)')
    for (const c of [modele, loc]) expect(c).toHaveAccessibleDescription(/l’écran Voix vous proposera de refaire tout le livre/)
    expect(modele).toHaveAccessibleDescription(/Il décide de la langue et du timbre/)
  })

  it('Enregistrer appelle definirPiper avec les valeurs saisies', async () => {
    const api = faireApi()
    const user = monter(api)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un EPUB' }))
    await user.type(await screen.findByLabelText('Chemin du programme Piper'), '/p/piper')
    await user.type(screen.getByLabelText('Chemin du modèle de voix (.onnx)'), '/p/voix.onnx')
    await user.clear(screen.getByLabelText('Locuteur (0 = Jessica, 1 = Pierre)'))
    await user.type(screen.getByLabelText('Locuteur (0 = Jessica, 1 = Pierre)'), '1')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(api.definirPiper).toHaveBeenCalledWith('/p/piper', '/p/voix.onnx', 1)
  })

  it('un chemin vide : erreur en français sous le champ, rien d’enregistré', async () => {
    const api = faireApi()
    const user = monter(api)
    await user.click(screen.getByRole('button', { name: 'Ouvrir un EPUB' }))
    await user.type(await screen.findByLabelText('Chemin du programme Piper'), '/p/piper')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(api.definirPiper).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Chemin du modèle de voix (.onnx)')).toHaveAccessibleDescription(/Indiquez le chemin du modèle/)
    expect(screen.getAllByRole('alert').some((a) => /modèle/.test(a.textContent ?? ''))).toBe(true)
  })

  it('pour un DAISY ouvert : Handy visible, Piper absent', async () => {
    const user = monter(faireApi())
    await user.click(screen.getByRole('button', { name: 'Ouvrir un livre DAISY' }))
    await screen.findByText(/Livre ouvert/)
    expect(screen.getByLabelText('Emplacement de Handy')).toBeInTheDocument()
    expect(screen.queryByLabelText('Chemin du programme Piper')).not.toBeInTheDocument()
  })
})
