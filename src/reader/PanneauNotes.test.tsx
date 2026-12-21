import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur } from './contexte'
import { EcranLecture } from './EcranLecture'
import type { LecteurAudio } from './lecteur-audio'
import type { Livre, Phrase } from '../core/format'

vi.mock('./telecharger', () => ({ telechargerTexte: vi.fn() }))
import { telechargerTexte } from './telecharger'

let n = 0
const ph = (id: string, texte: string, para: number, type: Phrase['type'] = 'texte'): Phrase =>
  ({ id, texte, type, para, audio: 0, debut: 0, fin: 1, statut: 'source' })
const LIVRE: Livre = {
  format: 1, id: 'NOT-1', titre: 'Le Passeur', auteur: 'Lois Lowry', langue: 'fr', source: { type: 'daisy-texte' }, audios: ['audio/a.mp3'],
  chapitres: [
    { id: 'c1', titre: 'Chapitre 1', phrases: [ph('p1', 'Chapitre 1', 0, 'titre'), ph('p2', 'On était presque en décembre.', 1), ph('p3', 'Il avait peur.', 1)] },
    { id: 'c2', titre: 'Chapitre 2', phrases: [ph('p4', 'Chapitre 2', 0, 'titre'), ph('p5', 'La neige tombait doucement.', 1)] },
  ],
}

function fauxLecteur() {
  return { charger: vi.fn(), onPhrase: vi.fn(), onEtat: vi.fn(), fixerVitesse: vi.fn(), lire: vi.fn(), pause: vi.fn(), suivante: vi.fn(), precedente: vi.fn() }
}

async function monter(position = 'p3') {
  const bib = await Bibliotheque.ouvrir(`notes-${++n}`)
  await bib.enregistrer(LIVRE, [new Blob([new Uint8Array(1)])])
  await bib.enregistrer({ ...LIVRE, id: 'AUTRE', titre: 'Autre livre' }, [new Blob([new Uint8Array(1)])])
  await bib.enregistrerPosition('NOT-1', position)
  const faux = fauxLecteur()
  const rendre = async () => {
    render(
      <Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}>
        <EcranLecture livreId="NOT-1" onRetour={() => undefined} />
      </Fournisseur>,
    )
    await screen.findByRole('heading', { name: 'Le Passeur' })
  }
  await rendre()
  return { bib, faux, rendre, user: userEvent.setup() }
}

beforeEach(() => vi.mocked(telechargerTexte).mockClear())
afterEach(() => vi.useRealTimers())

const ouvrirOptions = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Annoter' }))
const dialogue = () => screen.getByRole('dialog')

describe('surlignage', () => {
  it('colore la phrase avec la couleur choisie, avec un motif, et le garde au rechargement', async () => {
    const { user, rendre } = await monter()
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: /rose/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const phrase = screen.getByText('Il avait peur.')
    expect(phrase).toHaveAttribute('data-surlignage', 'rose')
    expect(phrase).toHaveAttribute('data-motif', 'dashed') // la couleur n'est jamais seule : un motif la double

    cleanup()
    await rendre()
    // Les annotations se relisent dans la base : l'attente évite un échec quand la machine est chargée.
    await waitFor(() => expect(screen.getByText('Il avait peur.')).toHaveAttribute('data-surlignage', 'rose'))
  })

  it('une autre couleur remplace la précédente, « Retirer » l’enlève', async () => {
    const { user, bib } = await monter()
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: /jaune/i }))
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: /bleu/i }))
    await waitFor(() => expect(screen.getByText('Il avait peur.')).toHaveAttribute('data-surlignage', 'bleu'))
    expect((await bib.annotations('NOT-1')).filter((a) => a.type === 'surlignage')).toHaveLength(1)
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: /retirer le surlignage/i }))
    await waitFor(() => expect(screen.getByText('Il avait peur.')).not.toHaveAttribute('data-surlignage'))
  })

  it('un appui long ouvre les options de la phrase touchée', async () => {
    const { faux } = await monter()
    vi.useFakeTimers()
    const phrase = screen.getByText('On était presque en décembre.')
    fireEvent.pointerDown(phrase)
    act(() => { vi.advanceTimersByTime(700) })
    fireEvent.pointerUp(phrase)
    fireEvent.click(phrase)
    expect(screen.getByRole('dialog', { name: 'Annoter' })).toHaveTextContent('On était presque en décembre.')
    expect(faux.lire).not.toHaveBeenCalled()
  })
})

describe('notes', () => {
  it('le champ a un label, un exemple et une aide', async () => {
    const { user } = await monter()
    await ouvrirOptions(user)
    const champ = within(dialogue()).getByLabelText('Ma note')
    expect(champ).toHaveAttribute('placeholder', 'ex. : mot à demander à l’enseignant')
    expect(champ).toHaveAccessibleDescription(/Toi seul vois cette note ; elle reste sur cet appareil/)
  })

  it('enregistre une note, la signale sur la phrase et la liste dans le panneau', async () => {
    const { user, bib } = await monter()
    await ouvrirOptions(user)
    expect(within(dialogue()).getByRole('button', { name: 'Enregistrer la note' })).toBeDisabled()
    await user.type(within(dialogue()).getByLabelText('Ma note'), 'Pourquoi a-t-il peur ?')
    await user.click(within(dialogue()).getByRole('button', { name: 'Enregistrer la note' }))
    expect((await bib.annotations('NOT-1')).map((a) => a.texte)).toEqual(['Pourquoi a-t-il peur ?'])
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(within(dialogue()).getByText('Pourquoi a-t-il peur ?')).toBeInTheDocument()
    expect(within(dialogue()).getByText('Il avait peur.')).toBeInTheDocument()
  })

  it('une note contenant du HTML est affichée littéralement', async () => {
    const { user, bib } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: '<img src=x onerror=alert(1)> <b>gras</b>' })
    cleanup()
    const faux = fauxLecteur()
    render(<Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}><EcranLecture livreId="NOT-1" onRetour={() => undefined} /></Fournisseur>)
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(within(dialogue()).getByText('<img src=x onerror=alert(1)> <b>gras</b>')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
    expect(dialogue().querySelector('b')).toBeNull()
  })
})

describe('signets et panneau', () => {
  it('un signet apparaît dans la liste et ramène à la phrase', async () => {
    const { user } = await monter('p3')
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: 'Poser un signet' }))
    await waitFor(() => expect(screen.getByText('Il avait peur.').parentElement).toHaveTextContent('Signet'))
    // on s'éloigne, puis on revient par le signet
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    await user.click(within(dialogue()).getByRole('button', { name: 'Chapitre 2' }))
    expect(screen.getByText('La neige tombait doucement.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const entree = within(dialogue()).getByText('Il avait peur.').closest('li')!
    expect(entree).toHaveTextContent('Signet')
    await user.click(within(entree as HTMLElement).getByRole('button', { name: 'Aller au passage' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Il avait peur.')).toHaveAttribute('aria-current', 'true')
  })

  it('un second appui retire le signet', async () => {
    const { user, bib } = await monter()
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: 'Poser un signet' }))
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('button', { name: 'Retirer le signet' }))
    expect(await bib.annotations('NOT-1')).toEqual([])
  })

  it('supprimer retire l’annotation', async () => {
    const { user, bib } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p2', type: 'signet' })
    cleanup()
    const faux = fauxLecteur()
    render(<Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}><EcranLecture livreId="NOT-1" onRetour={() => undefined} /></Fournisseur>)
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    await user.click(within(dialogue()).getByRole('button', { name: 'Supprimer' }))
    await waitFor(async () => expect(await bib.annotations('NOT-1')).toEqual([]))
    expect(within(dialogue()).getByText(/aucune note, aucun signet/i)).toBeInTheDocument()
  })

  it('le panneau liste surlignages, notes et signets du livre courant seulement', async () => {
    const { user, bib } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p2', type: 'surlignage', couleur: 'vert' })
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'ma note' })
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p5', type: 'signet' })
    await bib.ajouterAnnotation({ livreId: 'AUTRE', phraseId: 'p2', type: 'note', texte: 'note de l’autre livre' })
    cleanup()
    const faux = fauxLecteur()
    render(<Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}><EcranLecture livreId="NOT-1" onRetour={() => undefined} /></Fournisseur>)
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const liste = within(dialogue()).getAllByRole('listitem')
    expect(liste).toHaveLength(3)
    expect(liste[0]).toHaveTextContent(/Surlignage vert/)
    expect(liste[1]).toHaveTextContent('ma note')
    expect(liste[2]).toHaveTextContent('Signet')
    expect(dialogue()).not.toHaveTextContent('autre livre')
  })

  it('exporter appelle exporterNotes et propose un fichier .txt', async () => {
    const { user, bib } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'à demander' })
    cleanup()
    const faux = fauxLecteur()
    render(<Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}><EcranLecture livreId="NOT-1" onRetour={() => undefined} /></Fournisseur>)
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    await user.click(within(dialogue()).getByRole('button', { name: 'Exporter mes notes' }))
    await waitFor(() => expect(telechargerTexte).toHaveBeenCalledTimes(1))
    const [nom, texte] = vi.mocked(telechargerTexte).mock.calls[0]
    expect(nom).toBe('notes-Le-Passeur.txt')
    expect(texte).toContain('Le Passeur')
    expect(texte).toContain('Il avait peur.')
    expect(texte).toContain('à demander')
  })

  it('l’export est désactivé et expliqué quand il n’y a aucune note', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(within(dialogue()).getByRole('button', { name: 'Exporter mes notes' })).toBeDisabled()
    expect(within(dialogue()).getByText(/aucune note, aucun signet/i)).toBeInTheDocument()
  })
})

describe('portée d’une note', () => {
  async function noter(user: ReturnType<typeof userEvent.setup>, portee: RegExp, texte: string) {
    await ouvrirOptions(user)
    await user.click(within(dialogue()).getByRole('radio', { name: portee }))
    await user.type(within(dialogue()).getByLabelText('Ma note'), texte)
    await user.click(within(dialogue()).getByRole('button', { name: 'Enregistrer la note' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  }

  it('propose la phrase par défaut', async () => {
    const { user } = await monter()
    await ouvrirOptions(user)
    expect(within(dialogue()).getByRole('radio', { name: /cette phrase/i })).toBeChecked()
  })

  it('une note de paragraphe se rattache à la première phrase du paragraphe', async () => {
    const { user, bib } = await monter('p3')
    await noter(user, /paragraphe/i, 'résumé')
    expect(await bib.annotations('NOT-1')).toMatchObject([{ phraseId: 'p2', portee: 'paragraphe', texte: 'résumé' }])
    expect(screen.getByText('On était presque en décembre.')).toHaveTextContent('Note sur le paragraphe')
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const entree = within(dialogue()).getByRole('listitem')
    expect(entree).toHaveTextContent('Note sur le paragraphe, Chapitre 1')
    expect(entree).toHaveTextContent('On était presque en décembre.')
  })

  it('une note de chapitre se rattache au début du chapitre, sans citer de phrase', async () => {
    const { user, bib } = await monter('p3')
    await noter(user, /chapitre/i, 'à revoir')
    expect(await bib.annotations('NOT-1')).toMatchObject([{ phraseId: 'p1', portee: 'chapitre' }])
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const entree = within(dialogue()).getByRole('listitem')
    expect(entree).toHaveTextContent('Note sur le chapitre, Chapitre 1')
    expect(entree.querySelector('q')).toBeNull()
  })

  it('sur un titre, le paragraphe n’est pas proposé', async () => {
    const { user } = await monter('p1')
    await ouvrirOptions(user)
    expect(within(dialogue()).queryByRole('radio', { name: /paragraphe/i })).not.toBeInTheDocument()
  })

  it('« Mes notes » vide explique comment créer une note', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(dialogue()).toHaveTextContent(/touche Annoter/)
  })
})
