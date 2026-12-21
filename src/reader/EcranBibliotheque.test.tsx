import 'fake-indexeddb/auto'
import { cleanup, render, screen, within, waitFor } from '@testing-library/react'
import { strFromU8, unzipSync } from 'fflate'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur } from './contexte'
import { EcranBibliotheque } from './EcranBibliotheque'
import { construireZip } from '../core/zip'
import { chiffrer } from '../core/conteneur'
import type { Livre } from '../core/format'

vi.mock('./telecharger', () => ({ telechargerTexte: vi.fn() }))
import { telechargerTexte } from './telecharger'

let n = 0
function livre(titre = 'Le Passeur', aRelire = 0): Livre {
  return {
    format: 1, id: `UI-${titre}`, titre, auteur: 'Lois Lowry', langue: 'fr', source: { type: 'daisy-texte' },
    audios: ['audio/a.mp3'],
    chapitres: [{ id: 'c1', titre: 'C1', phrases: [
      { id: 'p1', texte: 'On était presque en décembre.', type: 'texte', para: 1, audio: 0, debut: 0, fin: 3725, statut: aRelire > 0 ? 'a_relire' : 'source' },
      ...Array.from({ length: Math.max(0, aRelire - 1) }, (_, i) => ({ id: `r${i}`, texte: 'Autre.', type: 'texte' as const, para: 1, audio: 0, debut: 3725, fin: 3726 + i, statut: 'a_relire' as const })),
    ] }],
  }
}
const fichierZip = (l: Livre, taille = 2_500_000) => new File([construireZip(l, [new Uint8Array(taille)]) as BlobPart], 'livre.zip', { type: 'application/zip' })

async function monter() {
  const bib = await Bibliotheque.ouvrir(`ui-${++n}`)
  const onOuvrir = vi.fn()
  render(<Fournisseur bib={bib}><EcranBibliotheque onOuvrir={onOuvrir} /></Fournisseur>)
  return { bib, onOuvrir, user: userEvent.setup() }
}
const champ = () => screen.getByLabelText('Fichier du livre (.zip)')

beforeEach(() => vi.mocked(telechargerTexte).mockClear())

async function supprimerLePasseur(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Options de Le Passeur' }))
  await user.click(screen.getByRole('button', { name: 'Supprimer Le Passeur' }))
}

describe('EcranBibliotheque', () => {
  it('liste vide : explique comment obtenir un livre', async () => {
    await monter()
    expect(await screen.findByText(/pas encore de livre/i)).toBeInTheDocument()
    expect(screen.getByText(/fichier \.zip que ton enseignant t’a remis/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ajouter un livre' })).toBeInTheDocument()
    expect(champ()).toHaveAttribute('accept', expect.stringContaining('.zip'))
  })

  it('importer un zip affiche le livre dans la liste', async () => {
    const { user } = await monter()
    await user.upload(champ(), fichierZip(livre()))
    expect(await screen.findByRole('heading', { name: 'Le Passeur' })).toBeInTheDocument()
    expect(screen.queryByText(/pas encore de livre/i)).not.toBeInTheDocument()
  })

  it('affiche une erreur lisible si le zip est abîmé', async () => {
    const { user } = await monter()
    await user.upload(champ(), new File(['pas un zip'], 'x.zip', { type: 'application/zip' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(/fichier abîmé/)
    expect(screen.queryByRole('heading', { name: 'Le Passeur' })).not.toBeInTheDocument()
  })

  it('affiche une erreur lisible pour une version future du format', async () => {
    const { user } = await monter()
    const futur = { ...livre(), format: 2 } as unknown as Livre
    await user.upload(champ(), fichierZip(futur, 10))
    expect(await screen.findByRole('alert')).toHaveTextContent(/version/)
  })

  it('indique la durée, la taille et le nombre de phrases à relire', async () => {
    const { user } = await monter()
    await user.upload(champ(), fichierZip(livre('Le Passeur', 3)))
    expect(await screen.findByText(/3 phrases à relire/)).toBeInTheDocument()
    expect(screen.getByText(/2,5 Mo/)).toBeInTheDocument()
    expect(screen.getByText(/1 h 02 min/)).toBeInTheDocument()
  })

  it('n’affiche aucun avertissement pour un livre entièrement vérifié', async () => {
    const { user } = await monter()
    await user.upload(champ(), fichierZip(livre()))
    await screen.findByRole('heading', { name: 'Le Passeur' })
    expect(screen.queryByText(/à relire/)).not.toBeInTheDocument()
  })

  it('ouvrir appelle onOuvrir(id)', async () => {
    const { user, onOuvrir } = await monter()
    await user.upload(champ(), fichierZip(livre()))
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Le Passeur' }))
    expect(onOuvrir).toHaveBeenCalledWith('UI-Le Passeur')
  })

  it('supprimer demande confirmation, rappelle que les notes seront perdues et propose de les exporter', async () => {
    const { user, bib } = await monter()
    await user.upload(champ(), fichierZip(livre()))
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await bib.ajouterAnnotation({ livreId: 'UI-Le Passeur', phraseId: 'p1', type: 'note', texte: 'Ma réflexion' })

    await supprimerLePasseur(user)
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(/notes seront perdus/)
    expect(dialogue).toHaveTextContent(/1 note/)
    expect(await bib.livre('UI-Le Passeur')).toBeDefined() // rien n'est supprimé avant la confirmation

    expect(dialogue).toHaveTextContent('Tu choisis à qui donner ces fichiers.')
    await user.click(within(dialogue).getByRole('button', { name: 'Exporter mes notes' }))
    await waitFor(() => expect(telechargerTexte).toHaveBeenCalledTimes(1))
    const [nom, texte] = vi.mocked(telechargerTexte).mock.calls[0]
    expect(nom).toMatch(/\.docx$/)
    const document = strFromU8(unzipSync(texte as Uint8Array)['word/document.xml'])
    expect(document).toContain('Ma réflexion')
    expect(document).toContain('On était presque en décembre.')

    await user.click(within(dialogue).getByRole('button', { name: 'Supprimer définitivement' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Le Passeur' })).not.toBeInTheDocument())
    expect(await bib.livre('UI-Le Passeur')).toBeUndefined()
    expect(await bib.annotations('UI-Le Passeur')).toEqual([])
  })

  it('annuler la suppression garde le livre', async () => {
    const { user, bib } = await monter()
    await user.upload(champ(), fichierZip(livre()))
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await supprimerLePasseur(user)
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await bib.livre('UI-Le Passeur')).toBeDefined()
  })

  it('dit qu’il n’y a rien à exporter quand il n’y a pas de note', async () => {
    const { user } = await monter()
    await user.upload(champ(), fichierZip(livre()))
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await supprimerLePasseur(user)
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Exporter mes notes' }))
    expect(await screen.findByText(/aucune note à exporter/i)).toBeInTheDocument()
    expect(telechargerTexte).not.toHaveBeenCalled()
  })

  async function preparerExport() {
    const rendu = await monter()
    await rendu.user.upload(champ(), fichierZip(livre()))
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await rendu.bib.ajouterAnnotation({ livreId: 'UI-Le Passeur', phraseId: 'p1', type: 'note', texte: 'Ma réflexion' })
    await supprimerLePasseur(rendu.user)
    const dialogue = await screen.findByRole('alertdialog')
    const exporter = () => rendu.user.click(within(dialogue).getByRole('button', { name: 'Exporter mes notes' }))
    return { ...rendu, dialogue, exporter }
  }

  it('signale dans la fenêtre un enregistrement non exporté, sans annoncer une réussite complète', async () => {
    const { bib, dialogue, user } = await preparerExport()
    const voix = { type: 'audio/webm', arrayBuffer: () => Promise.reject(new Error('illisible')) } as Blob
    vi.spyOn(bib, 'annotations').mockResolvedValue([{ id: 1, livreId: 'UI-Le Passeur', phraseId: 'p1', type: 'note', voix, creeLe: 1 }])
    // « Options » est déjà ouvert : « Supprimer » redemande la confirmation.
    await user.click(screen.getByRole('button', { name: 'Supprimer Le Passeur' }))
    await user.click(await screen.findByRole('button', { name: 'Exporter avec ma voix (page web)' }))
    expect(await within(dialogue).findByRole('alert')).toHaveTextContent(/un enregistrement n’a pas pu/i)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('dit que l’export a échoué et efface le message et l’erreur précédents', async () => {
    const { user, bib, dialogue, exporter } = await preparerExport()
    await exporter()
    expect(await screen.findByRole('status')).toHaveTextContent(/enregistrées/)
    await user.upload(champ(), new File(['pas un zip'], 'x.zip', { type: 'application/zip' }))
    await screen.findByText(/fichier abîmé/)
    vi.spyOn(bib, 'livre').mockRejectedValueOnce(new Error('base'))
    await exporter()
    expect(await within(dialogue).findByRole('alert')).toHaveTextContent(/pas pu être exportées/)
    expect(screen.queryByText(/fichier abîmé/)).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('ignore un second appui tant que le fichier se prépare', async () => {
    const { bib, exporter } = await preparerExport()
    let finir = (_: Livre) => {}
    const lire = vi.spyOn(bib, 'livre').mockImplementation(() => new Promise<Livre>((r) => { finir = r }))
    await exporter()
    await exporter()
    expect(lire).toHaveBeenCalledTimes(1)
    finir(livre())
    await waitFor(() => expect(telechargerTexte).toHaveBeenCalledTimes(1))
  })

  it('pendant l’export, ni « Supprimer définitivement » ni « Annuler »', async () => {
    const { bib, dialogue, exporter } = await preparerExport()
    let finir = (_: Livre) => {}
    vi.spyOn(bib, 'livre').mockImplementation(() => new Promise<Livre>((r) => { finir = r }))
    await exporter()
    const supprimer = within(dialogue).getByRole('button', { name: 'Supprimer définitivement' })
    const annuler = within(dialogue).getByRole('button', { name: 'Annuler' })
    expect(supprimer).toBeDisabled()
    expect(annuler).toBeDisabled()
    finir(livre())
    await waitFor(() => expect(supprimer).toBeEnabled())
    expect(annuler).toBeEnabled()
  })

  it('un bouton ouvre l’aide de l’appareil dès l’écran d’accueil, et Fermer la referme', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: /aide de l.appareil/i }))
    const dialogue = screen.getByRole('dialog', { name: /aide de l.appareil/i })
    await user.click(within(dialogue).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  describe('livre protégé par mot de passe', () => {
    const protege = async (l: Livre = livre(), mdp = 'bon mot de passe') =>
      new File([await chiffrer(new Blob([construireZip(l, [new Uint8Array(1000)]) as BlobPart]), mdp)], 'livre-E07.zip')

    it('demande le mot de passe, puis ajoute le livre', async () => {
      const { user } = await monter()
      await user.upload(champ(), await protege())
      expect(await screen.findByRole('dialog', { name: 'Ce livre est protégé' })).toBeInTheDocument()
      await user.type(screen.getByLabelText('Mot de passe du livre'), 'bon mot de passe{Enter}')
      expect(await screen.findByRole('heading', { name: 'Le Passeur' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }, 30_000)

    it('mauvais mot de passe : message, nouvel essai, puis succès', async () => {
      const { user } = await monter()
      await user.upload(champ(), await protege())
      await user.type(await screen.findByLabelText('Mot de passe du livre'), 'faux{Enter}')
      expect(await screen.findByText('Mot de passe incorrect. Réessayer.')).toBeInTheDocument()
      expect(screen.getByText('Essai 2 sur 3')).toBeInTheDocument()
      await user.type(screen.getByLabelText('Mot de passe du livre'), 'bon mot de passe{Enter}')
      expect(await screen.findByRole('heading', { name: 'Le Passeur' })).toBeInTheDocument()
    }, 30_000)

    it('annuler la demande n’affiche aucune erreur et n’ajoute rien', async () => {
      const { user } = await monter()
      await user.upload(champ(), await protege())
      await user.click(await screen.findByRole('button', { name: 'Annuler' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Le Passeur' })).not.toBeInTheDocument()
    })

    it('fichier abîmé : le message dit de demander un nouveau fichier', async () => {
      const { user } = await monter()
      const f = await protege()
      const octets = new Uint8Array(await f.arrayBuffer())
      await user.upload(champ(), new File([octets.subarray(0, octets.length - 25) as BlobPart], 'x.zip'))
      await user.type(await screen.findByLabelText('Mot de passe du livre'), 'bon mot de passe{Enter}')
      expect(await screen.findByRole('alert')).toHaveTextContent('Le fichier est abîmé. Demande-en un nouveau à ton enseignant.')
    }, 30_000)
  })
})

describe('EcranBibliotheque : accueil moderne', () => {
  it('affiche l’amorce d’ouverture', async () => {
    await monter()
    expect(await screen.findByRole('heading', { name: 'Ton livre, à ta façon.' })).toBeInTheDocument()
  })

  it('sans position enregistrée : pas de carte « Reprendre »', async () => {
    const bib = await Bibliotheque.ouvrir(`ui-${++n}`)
    await bib.enregistrer(livre('Sans position'), [new Blob([new Uint8Array(3)])])
    render(<Fournisseur bib={bib}><EcranBibliotheque onOuvrir={vi.fn()} /></Fournisseur>)
    await screen.findByRole('button', { name: 'Ouvrir Sans position' })
    expect(screen.queryByRole('region', { name: /reprendre/i })).not.toBeInTheDocument()
  })

  it('avec une position : carte « Reprendre là où tu t’es arrêté », qui ouvre le livre', async () => {
    const bib = await Bibliotheque.ouvrir(`ui-${++n}`)
    const l = livre('Reprise')
    await bib.enregistrer(l, [new Blob([new Uint8Array(3)])])
    await bib.enregistrerPosition(l.id, 'p1')
    const onOuvrir = vi.fn()
    const user = userEvent.setup()
    render(<Fournisseur bib={bib}><EcranBibliotheque onOuvrir={onOuvrir} /></Fournisseur>)
    const carte = await screen.findByRole('region', { name: /reprendre là où tu t’es arrêté/i })
    expect(within(carte).getByText('Reprise')).toBeInTheDocument()
    expect(within(carte).getByText(/Chapitre 1 · 0 %/)).toBeInTheDocument()
    await user.click(within(carte).getByRole('button', { name: 'Reprendre la lecture de Reprise' }))
    expect(onOuvrir).toHaveBeenCalledWith(l.id)
  })
})

describe('EcranBibliotheque : cartes de livre', () => {
  async function deuxLivres() {
    const bib = await Bibliotheque.ouvrir(`cartes-${++n}`)
    const l = livre()
    await bib.enregistrer(l, [new Blob([new Uint8Array(3)])])
    const rendre = async () => {
      cleanup()
      render(<Fournisseur bib={bib}><EcranBibliotheque onOuvrir={vi.fn()} /></Fournisseur>)
      await screen.findByRole('button', { name: `Ouvrir ${l.titre}` })
    }
    const carte = () => screen.getByRole('button', { name: `Ouvrir ${l.titre}` }).closest('li') as HTMLElement
    return { bib, l, rendre, carte, user: userEvent.setup() }
  }

  it('dit qu’un livre n’est pas commencé, puis montre le chapitre, l’avancement et les notes', async () => {
    const { bib, l, rendre, carte } = await deuxLivres()
    await rendre()
    expect(carte()).toHaveTextContent('Pas encore commencé')
    expect(carte()).not.toHaveTextContent(/note/)
    const phrases = l.chapitres.flatMap((c) => c.phrases)
    await bib.enregistrerPosition(l.id, phrases[phrases.length - 1].id)
    await bib.ajouterAnnotation({ livreId: l.id, phraseId: phrases[0].id, type: 'note', texte: 'a' })
    await bib.ajouterAnnotation({ livreId: l.id, phraseId: phrases[0].id, type: 'signet' })
    await rendre()
    await waitFor(() => expect(carte()).toHaveTextContent(`Chapitre ${l.chapitres.length}`))
    expect(carte()).toHaveTextContent(/\d+ %/)
    expect(carte()).toHaveTextContent('1 note')
    expect(carte()).not.toHaveTextContent('2 notes')
  })

  it('« Supprimer » est rangé sous « Options », qui se referme', async () => {
    const { l, rendre, user } = await deuxLivres()
    await rendre()
    expect(screen.queryByRole('button', { name: `Supprimer ${l.titre}` })).not.toBeInTheDocument()
    const options = screen.getByRole('button', { name: `Options de ${l.titre}` })
    expect(options).toHaveAttribute('aria-expanded', 'false')
    await user.click(options)
    expect(options).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: `Supprimer ${l.titre}` })).toBeInTheDocument()
    await user.click(options)
    expect(screen.queryByRole('button', { name: `Supprimer ${l.titre}` })).not.toBeInTheDocument()
  })

  it('« Ajouter un livre » vient après les livres', async () => {
    const { l, rendre } = await deuxLivres()
    await rendre()
    const ouvrir = screen.getByRole('button', { name: `Ouvrir ${l.titre}` })
    const ajouter = screen.getByRole('button', { name: 'Ajouter un livre' })
    expect(ouvrir.compareDocumentPosition(ajouter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
