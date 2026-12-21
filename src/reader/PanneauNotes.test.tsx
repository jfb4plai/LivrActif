import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within, waitFor, cleanup } from '@testing-library/react'
import { strFromU8, unzipSync } from 'fflate'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur } from './contexte'
import { EcranLecture } from './EcranLecture'
import * as reglagesModule from './reglages'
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

const URL_D_ORIGINE = { creer: URL.createObjectURL, liberer: URL.revokeObjectURL }
let adresses = 0
beforeEach(() => {
  vi.mocked(telechargerTexte).mockClear()
  // jsdom n'a ni URL d'objet ni lecture audio.
  URL.createObjectURL = vi.fn(() => `blob:${++adresses}`)
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})
afterEach(() => {
  cleanup() // avant de rendre les URL d'origine : le démontage les libère
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  URL.createObjectURL = URL_D_ORIGINE.creer
  URL.revokeObjectURL = URL_D_ORIGINE.liberer
})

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
    expect(within(dialogue()).getByText('Supprimer ce signet ?')).toBeInTheDocument()
    expect(within(dialogue()).getByRole('button', { name: 'Non, garder' })).toHaveFocus()
    await user.click(within(dialogue()).getByRole('button', { name: 'Non, garder' }))
    expect(await bib.annotations('NOT-1')).toHaveLength(1)
    await user.click(within(dialogue()).getByRole('button', { name: 'Supprimer' }))
    await user.click(within(dialogue()).getByRole('button', { name: 'Oui, supprimer' }))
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

  it('groupe par chapitre et sépare le livre de la réflexion', async () => {
    const { user, bib, rendre } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p5', type: 'signet' })
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p2', type: 'note', texte: 'Je pense à l’hiver.' })
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'disparue', type: 'note', texte: 'orpheline' })
    cleanup()
    await rendre()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))

    const titres = within(dialogue()).getAllByRole('heading', { level: 3 })
    expect(titres.map((t) => t.textContent)).toEqual(['Chapitre 1', 'Chapitre 2', 'Passages retirés'])
    for (const t of titres) {
      expect(t.closest('section')).not.toBeNull()
      expect(within(t.closest('section')!).getAllByRole('listitem')).toHaveLength(1)
    }

    const [premiere, signet, retiree] = within(dialogue()).getAllByRole('listitem')
    expect(premiere.querySelector('blockquote')!.textContent).toBe('On était presque en décembre.')
    const reflexion = within(premiere).getByText('Ma réflexion').closest('div')!
    expect(reflexion).toHaveTextContent('Je pense à l’hiver.')
    expect(reflexion.closest('blockquote')).toBeNull()
    expect(reflexion.querySelector('blockquote')).toBeNull()

    expect(signet).toHaveTextContent('Signet')
    expect(signet).not.toHaveTextContent('Ma réflexion')
    expect(retiree.querySelector('blockquote')).toBeNull()
    expect(within(retiree).getByText('Ma réflexion').closest('div')).toHaveTextContent('orpheline')
  })

  it('une note sans texte le dit dans le bloc « Ma réflexion »', async () => {
    const { user, bib, rendre } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note' })
    cleanup()
    await rendre()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(within(dialogue()).getByText('Ma réflexion').closest('div')).toHaveTextContent('Cette note n’a pas de texte.')
  })

  it('exporter propose un fichier .html', async () => {
    const { user, bib } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'à demander' })
    cleanup()
    const faux = fauxLecteur()
    render(<Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}><EcranLecture livreId="NOT-1" onRetour={() => undefined} /></Fournisseur>)
    await screen.findByRole('heading', { name: 'Le Passeur' })
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    await user.click(within(dialogue()).getByRole('button', { name: 'Exporter mes notes' }))
    await waitFor(() => expect(telechargerTexte).toHaveBeenCalledTimes(1))
    const [nom, texte, type] = vi.mocked(telechargerTexte).mock.calls[0]
    expect(nom).toBe('notes-Le-Passeur.docx')
    expect(type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    const document = strFromU8(unzipSync(texte as Uint8Array)['word/document.xml'])
    expect(document).toContain('Le Passeur')
    expect(document).toContain('Il avait peur.')
    expect(document).toContain('à demander')
    expect(within(dialogue()).queryByRole('button', { name: 'Exporter avec ma voix (page web)' })).not.toBeInTheDocument()
  })

  const avecVoix = async (arrayBuffer: () => Promise<ArrayBuffer>) => {
    const { user, bib, rendre } = await monter()
    const lire = vi.spyOn(bib, 'annotations').mockResolvedValue([
      { id: 1, livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'à demander', voix: { type: 'audio/webm', arrayBuffer } as Blob, creeLe: 1 },
    ])
    cleanup()
    await rendre()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const exporter = () => user.click(within(dialogue()).getByRole('button', { name: 'Exporter avec ma voix (page web)' }))
    return { exporter, lire }
  }

  it('signale un enregistrement qui n’a pas pu être mis dans le fichier', async () => {
    const { exporter } = await avecVoix(() => Promise.reject(new Error('illisible')))
    await exporter()
    expect(await within(dialogue()).findByRole('alert')).toHaveTextContent(/un enregistrement n’a pas pu/i)
    expect(vi.mocked(telechargerTexte).mock.calls[0][1]).toContain('à demander')
  })

  it('dit que l’export a échoué, puis retire l’alerte quand il réussit', async () => {
    const { exporter } = await avecVoix(async () => new ArrayBuffer(1))
    vi.mocked(telechargerTexte).mockImplementationOnce(() => { throw new Error('plein') })
    await exporter()
    expect(await within(dialogue()).findByRole('alert')).toHaveTextContent(/pas pu être exportées/)
    await exporter()
    await waitFor(() => expect(within(dialogue()).queryByRole('alert')).not.toBeInTheDocument())
  })

  it('ignore un second appui tant que le fichier se prépare', async () => {
    let finir = (_: ArrayBuffer) => {}
    const lecture = vi.fn(() => new Promise<ArrayBuffer>((r) => { finir = r }))
    const { exporter } = await avecVoix(lecture)
    await exporter()
    await exporter()
    expect(lecture).toHaveBeenCalledTimes(1)
    await act(async () => finir(new ArrayBuffer(1)))
    await waitFor(() => expect(telechargerTexte).toHaveBeenCalledTimes(1))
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
    expect(screen.getByRole('button', { name: 'Ouvrir : Note sur le paragraphe' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const entree = within(dialogue()).getByRole('listitem')
    expect(entree).toHaveTextContent('Note sur le paragraphe')
    expect(entree.querySelector('blockquote')!.textContent).toBe('On était presque en décembre. Il avait peur.')
  })

  it('une note de chapitre se rattache au début du chapitre, sans citer de phrase', async () => {
    const { user, bib } = await monter('p3')
    await noter(user, /chapitre/i, 'à revoir')
    expect(await bib.annotations('NOT-1')).toMatchObject([{ phraseId: 'p1', portee: 'chapitre' }])
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const entree = within(dialogue()).getByRole('listitem')
    expect(entree).toHaveTextContent('Note sur le chapitre')
    expect(entree.querySelector('blockquote')).toBeNull()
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

/** Faux moteur de synthèse de l'appareil, avec ou sans voix française locale. */
function fauxSynthese(avecVoix = true) {
  const moteur = Object.assign(new EventTarget(), {
    getVoices: () => (avecVoix ? [{ name: 'fr', lang: 'fr-FR', localService: true } as SpeechSynthesisVoice] : []),
    speak: vi.fn(),
    cancel: vi.fn(),
  })
  vi.stubGlobal('speechSynthesis', moteur)
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    voice?: SpeechSynthesisVoice
    lang = ''
    constructor(readonly text: string) {}
  })
  return moteur
}

describe('fenêtre de note', () => {
  type Ajout = Parameters<Bibliotheque['ajouterAnnotation']>[0]

  async function avecNotes(...ajouts: Partial<Ajout>[]) {
    const ctx = await monter()
    for (const a of ajouts.length ? ajouts : [{}]) {
      await ctx.bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'Pourquoi a-t-il peur ?', ...a })
    }
    cleanup()
    await ctx.rendre()
    await screen.findAllByRole('button', { name: /^Ouvrir : Note/ })
    return ctx
  }
  const etiquette = (nom = 'Ouvrir : Note') => screen.getByRole('button', { name: nom })
  const fenetre = () => screen.getByRole('dialog', { name: 'Ma note' })

  it('l’étiquette est un bouton voisin de la phrase', async () => {
    await avecNotes()
    const bouton = etiquette()
    expect(bouton).toHaveAttribute('type', 'button')
    expect(bouton.parentElement!.closest('button')).toBeNull()
    expect(bouton.parentElement!.parentElement!.nextElementSibling).toHaveTextContent('Il avait peur.')
  })

  it('au survol, une bulle montre toute la note, et toutes les notes du même passage', async () => {
    const long = 'Une longue note dictée. '.repeat(30).trim()
    const { user } = await avecNotes({ texte: long }, { texte: 'seconde' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    await user.hover(etiquette())
    const bulle = screen.getByRole('tooltip')
    expect(bulle).toHaveTextContent(long)
    expect(bulle).toHaveTextContent('seconde')
    expect(etiquette()).toHaveAttribute('aria-describedby', bulle.id)
    expect(etiquette()).not.toHaveAttribute('title')
    // La souris peut passer sur la bulle pour la faire défiler.
    // relatedTarget précisé à la main : c'est lui qui dit à React où va la souris.
    fireEvent.pointerOut(etiquette(), { relatedTarget: bulle })
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.pointerOut(bulle, { relatedTarget: document.body })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('la bulle se ferme avec Échap et quand la note s’ouvre', async () => {
    const { user } = await avecNotes()
    await user.hover(etiquette())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    await user.unhover(etiquette())
    await user.click(etiquette())
    expect(fenetre()).toBeInTheDocument()
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('toucher l’étiquette ouvre la note, sans lancer le livre', async () => {
    const { user, faux } = await avecNotes()
    faux.pause.mockClear()
    await user.click(etiquette())
    expect(fenetre()).toHaveTextContent('Pourquoi a-t-il peur ?')
    expect(fenetre().querySelector('blockquote')).toHaveTextContent('Il avait peur.')
    expect(faux.lire).not.toHaveBeenCalled()
    expect(faux.pause).toHaveBeenCalled()
  })

  it('une note de paragraphe cite le paragraphe, une note de chapitre ne cite rien', async () => {
    const { user } = await avecNotes(
      { phraseId: 'p2', portee: 'paragraphe', texte: 'résumé' },
      { phraseId: 'p1', portee: 'chapitre', texte: 'à revoir' },
    )
    await user.click(etiquette('Ouvrir : Note sur le paragraphe'))
    expect(fenetre().querySelector('blockquote')).toHaveTextContent('On était presque en décembre. Il avait peur.')
    await user.click(etiquette('Ouvrir : Note sur le chapitre'))
    expect(fenetre()).toHaveTextContent('à revoir')
    expect(fenetre()).not.toHaveTextContent('résumé')
    expect(fenetre().querySelector('blockquote')).toBeNull()
  })

  it('Écouter fait lire la note par la voix de l’appareil, fermer la fait taire', async () => {
    const moteur = fauxSynthese()
    const { user } = await avecNotes()
    await user.click(etiquette())
    await user.click(within(fenetre()).getByRole('button', { name: 'Écouter' }))
    expect(moteur.speak.mock.calls[0][0]).toMatchObject({ text: 'Pourquoi a-t-il peur ?' })
    moteur.cancel.mockClear()
    await user.click(within(fenetre()).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(moteur.cancel).toHaveBeenCalled()
  })

  it('sans voix française locale, une phrase remplace le bouton', async () => {
    fauxSynthese(false)
    const { user } = await avecNotes()
    await user.click(etiquette())
    expect(within(fenetre()).queryByRole('button', { name: 'Écouter' })).not.toBeInTheDocument()
    expect(fenetre()).toHaveTextContent(/aucune voix française/i)
  })

  it('une note sans texte s’ouvre, sans « Écouter » ni info-bulle', async () => {
    fauxSynthese()
    const { user } = await avecNotes({ texte: undefined })
    await user.hover(etiquette())
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    await user.click(etiquette())
    expect(fenetre()).toHaveTextContent('Cette note n’a pas de texte.')
    expect(within(fenetre()).queryByRole('button', { name: 'Écouter' })).not.toBeInTheDocument()
    expect(fenetre()).not.toHaveTextContent(/voix française/i)
  })

  it('Modifier enregistre le nouveau texte et garde la voix', async () => {
    const { user, bib } = await avecNotes({ voix: new Blob(['son']) })
    const modifier = vi.spyOn(bib, 'modifierAnnotation')
    await user.click(etiquette())
    await user.click(within(fenetre()).getByRole('button', { name: 'Modifier' }))
    const champ = within(fenetre()).getByLabelText('Ma note')
    expect(champ).toHaveValue('Pourquoi a-t-il peur ?')
    expect(champ).toHaveAttribute('placeholder', 'ex. : mot à demander à l’enseignant')
    expect(champ).toHaveAccessibleDescription(/reste sur cet appareil/)
    await user.clear(champ)
    await user.type(champ, 'Il a peur de la cérémonie.')
    await user.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(fenetre()).toHaveTextContent('Il a peur de la cérémonie.'))
    expect((await bib.annotations('NOT-1'))[0].texte).toBe('Il a peur de la cérémonie.')
    expect(modifier.mock.calls[0][1].voix).toBeDefined()
    expect((await bib.annotations('NOT-1'))[0].voix).toBeDefined()
  })

  it('Supprimer demande confirmation, puis retire l’étiquette et ferme', async () => {
    const { user, bib } = await avecNotes()
    await user.click(etiquette())
    await user.click(within(fenetre()).getByRole('button', { name: 'Supprimer' }))
    expect(await bib.annotations('NOT-1')).toHaveLength(1)
    await user.click(within(fenetre()).getByRole('button', { name: 'Oui, supprimer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Ouvrir : Note' })).not.toBeInTheDocument()
    expect(await bib.annotations('NOT-1')).toEqual([])
  })

  it('avec deux notes, supprimer l’une laisse la fenêtre ouverte sur l’autre', async () => {
    const { user } = await avecNotes({ texte: 'première' }, { texte: 'seconde' })
    await user.click(etiquette())
    await user.click(within(fenetre()).getAllByRole('button', { name: 'Supprimer' })[0])
    await user.click(within(fenetre()).getByRole('button', { name: 'Oui, supprimer' }))
    await waitFor(() => expect(fenetre()).not.toHaveTextContent('première'))
    expect(fenetre()).toHaveTextContent('seconde')
    expect(etiquette()).toBeInTheDocument()
  })

  const ligne = (nom: string) => {
    const bloc = etiquette(nom).parentElement!.parentElement!
    expect(bloc.style.display).toBe('block')
    return bloc
  }

  it('les étiquettes ont leur propre ligne, juste au-dessus de leur phrase, titre compris', async () => {
    await avecNotes({}, { phraseId: 'p1', portee: 'chapitre' })
    expect(ligne('Ouvrir : Note').nextElementSibling).toBe(screen.getByRole('button', { name: 'Il avait peur.' }))
    const titre = ligne('Ouvrir : Note sur le chapitre')
    expect(titre.closest('h3')).not.toBeNull()
    expect(titre.nextElementSibling).toBe(screen.getByRole('button', { name: 'Chapitre 1' }))
  })

  it('en « une phrase à la fois », l’étiquette est au-dessus de la phrase et ouvre la note', async () => {
    const lus = vi.spyOn(reglagesModule, 'chargerReglages').mockReturnValue({ ...reglagesModule.REGLAGES_DEFAUT, unePhrase: true })
    const { user } = await avecNotes()
    expect(screen.queryByText('On était presque en décembre.')).not.toBeInTheDocument()
    expect(ligne('Ouvrir : Note').nextElementSibling).toBe(screen.getByRole('button', { name: 'Il avait peur.' }))
    await user.click(etiquette())
    expect(fenetre()).toHaveTextContent('Pourquoi a-t-il peur ?')
    lus.mockRestore()
  })

  it('« Écouter » met le livre en pause', async () => {
    fauxSynthese()
    const { user, faux } = await avecNotes()
    await user.click(etiquette())
    faux.pause.mockClear()
    await user.click(within(fenetre()).getByRole('button', { name: 'Écouter' }))
    expect(faux.pause).toHaveBeenCalled()
  })

  it('la voix de synthèse se tait si le livre démarre pendant que la fenêtre est ouverte', async () => {
    const moteur = fauxSynthese()
    const { user, faux } = await avecNotes()
    await user.click(etiquette())
    await user.click(within(fenetre()).getByRole('button', { name: 'Écouter' }))
    moteur.cancel.mockClear()
    act(() => faux.onEtat.mock.lastCall![0]('lecture'))
    expect(moteur.cancel).toHaveBeenCalled()
  })

  it('une autre feuille ferme la note, et la note ferme l’autre feuille', async () => {
    const { user } = await avecNotes()
    for (const [bouton, feuille] of [['Mes notes', 'Mes notes'], ['Annoter', 'Annoter']]) {
      await user.click(etiquette())
      await user.click(screen.getByRole('button', { name: bouton }))
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(screen.getByRole('dialog', { name: feuille })).toHaveFocus()
      await user.click(etiquette())
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(fenetre()).toBeInTheDocument()
    }
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Il avait peur.' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: 'Annoter' })).toBeInTheDocument()
  })

  it('la confirmation donne le focus à « Non, garder » ; « Oui, supprimer » fait taire et rend le focus à la phrase', async () => {
    const moteur = fauxSynthese()
    const { user } = await avecNotes()
    await user.click(etiquette())
    await user.click(within(fenetre()).getByRole('button', { name: 'Supprimer' }))
    expect(within(fenetre()).getByRole('button', { name: 'Non, garder' })).toHaveFocus()
    moteur.cancel.mockClear()
    await user.click(within(fenetre()).getByRole('button', { name: 'Oui, supprimer' }))
    expect(moteur.cancel).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Il avait peur.' })).toHaveFocus())
  })

  it('s’il reste une note après suppression, le focus reste dans la fenêtre', async () => {
    const { user } = await avecNotes({ texte: 'première' }, { texte: 'seconde' })
    await user.click(etiquette())
    await user.click(within(fenetre()).getAllByRole('button', { name: 'Supprimer' })[0])
    await user.click(within(fenetre()).getByRole('button', { name: 'Oui, supprimer' }))
    await waitFor(() => expect(fenetre()).not.toHaveTextContent('première'))
    await waitFor(() => expect(fenetre()).toHaveFocus())
  })

  it('un enregistrement qui échoue affiche une erreur et garde le brouillon', async () => {
    const { user, bib } = await avecNotes()
    vi.spyOn(bib, 'modifierAnnotation').mockRejectedValueOnce(new Error('plein'))
    await user.click(etiquette())
    await user.click(within(fenetre()).getByRole('button', { name: 'Modifier' }))
    const champ = within(fenetre()).getByLabelText('Ma note')
    await user.clear(champ)
    await user.type(champ, 'nouveau')
    await user.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    expect(await within(fenetre()).findByRole('alert')).toHaveTextContent(/n’a pas pu être enregistrée/)
    expect(champ).toHaveValue('nouveau')
    await user.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(within(fenetre()).queryByRole('textbox')).not.toBeInTheDocument())
    expect((await bib.annotations('NOT-1'))[0].texte).toBe('nouveau')
  })
})

/** Faux micro : chaque enregistrement arrêté rend un court son. */
function fauxMicro() {
  const piste = { stop: vi.fn() }
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [piste] }))
  vi.stubGlobal('MediaRecorder', class {
    mimeType = 'audio/webm'
    state = 'inactive'
    ondataavailable: ((e: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable?.({ data: new Blob(['son']) })
        this.onstop?.()
      })
    }
  })
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  return { piste, getUserMedia }
}

/** Faux lecteur d'un enregistrement lancé par « Écouter ». */
function fauxAudio() {
  const joues: { src: string; play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn> }[] = []
  vi.stubGlobal('Audio', class {
    onended: (() => void) | null = null
    play = vi.fn(async () => {})
    pause = vi.fn()
    constructor(readonly src: string) { joues.push(this) }
  })
  return joues
}

describe('note vocale', () => {
  const dansDialogue = (name: string) => within(dialogue()).getByRole('button', { name })
  async function dicter(user: ReturnType<typeof userEvent.setup>) {
    await user.click(dansDialogue('Enregistrer ma voix'))
    await user.click(dansDialogue('Arrêter'))
    await within(dialogue()).findByLabelText('Ma voix')
  }
  async function avecVoixEnBase(texte?: string) {
    const ctx = await monter()
    await ctx.bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', voix: new Blob(['son']), ...(texte && { texte }) })
    cleanup()
    await ctx.rendre()
    await screen.findByRole('button', { name: 'Ouvrir : Note' })
    return ctx
  }

  it('une note vocale sans texte s’enregistre', async () => {
    fauxMicro()
    const { user, bib, faux } = await monter()
    const ajouter = vi.spyOn(bib, 'ajouterAnnotation')
    await ouvrirOptions(user)
    faux.pause.mockClear()
    await dicter(user)
    expect(faux.pause).toHaveBeenCalled()
    await user.click(dansDialogue('Enregistrer la note'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(ajouter.mock.calls[0][0]).toMatchObject({ phraseId: 'p3', type: 'note', texte: '' })
    expect(ajouter.mock.calls[0][0].voix).toBeInstanceOf(Blob)
    expect(ajouter.mock.calls[0][0].voix!.type).toBe('audio/webm')
  })

  it('les deux formulaires attendent la fin de l’enregistrement', async () => {
    fauxMicro()
    const { user } = await avecVoixEnBase('déjà écrit')
    await ouvrirOptions(user)
    await user.type(within(dialogue()).getByLabelText('Ma note'), 'texte')
    await user.click(dansDialogue('Enregistrer ma voix'))
    expect(dansDialogue('Enregistrer la note')).toBeDisabled()
    await user.click(dansDialogue('Arrêter'))
    await waitFor(() => expect(dansDialogue('Enregistrer la note')).toBeEnabled())
    await user.click(dansDialogue('Retirer ma voix'))

    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(dansDialogue('Modifier'))
    await user.click(dansDialogue('Recommencer'))
    expect(dansDialogue('Enregistrer')).toBeDisabled()
    await user.click(dansDialogue('Arrêter'))
    await waitFor(() => expect(dansDialogue('Enregistrer')).toBeEnabled())
  })

  it('l’aide de « Ma note » explique la dictée, dans les deux formulaires', async () => {
    const aide = 'Toi seul vois cette note ; elle reste sur cet appareil. Pour dicter : le micro du clavier sur tablette et téléphone ; sur ordinateur, ton outil de dictée, curseur dans ce champ. La dictée peut envoyer ta voix sur internet : demande à un adulte.'
    const { user } = await avecVoixEnBase('écrit')
    await ouvrirOptions(user)
    expect(within(dialogue()).getByLabelText('Ma note')).toHaveAccessibleDescription(aide)
    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(dansDialogue('Modifier'))
    expect(within(dialogue()).getByLabelText('Ma note')).toHaveAccessibleDescription(aide)
  })

  it('fermer « Annoter » pendant un enregistrement coupe le micro', async () => {
    const { piste } = fauxMicro()
    const { user } = await monter()
    await ouvrirOptions(user)
    await user.click(dansDialogue('Enregistrer ma voix'))
    piste.stop.mockClear()
    await user.click(dansDialogue('Fermer'))
    await user.click(dansDialogue('Oui, le jeter'))
    expect(piste.stop).toHaveBeenCalled()
  })

  it('la fenêtre propose la voix plutôt que la synthèse', async () => {
    const moteur = fauxSynthese()
    const joues = fauxAudio()
    const { user, faux } = await avecVoixEnBase('écrit')
    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    faux.pause.mockClear()
    await user.click(dansDialogue('Écouter'))
    expect(joues).toHaveLength(1)
    expect(joues[0].play).toHaveBeenCalled()
    expect(moteur.speak).not.toHaveBeenCalled()
    expect(faux.pause).toHaveBeenCalled()
    await user.click(dansDialogue('Fermer'))
    expect(joues[0].pause).toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(joues[0].src)
  })

  it('sans voix de synthèse, « Écouter » reste là pour la note vocale, et se tait quand le livre démarre', async () => {
    fauxSynthese(false)
    const joues = fauxAudio()
    const { user, faux } = await avecVoixEnBase()
    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    expect(dialogue()).not.toHaveTextContent(/voix française/i)
    await user.click(dansDialogue('Écouter'))
    act(() => faux.onEtat.mock.lastCall![0]('lecture'))
    expect(joues[0].pause).toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(joues[0].src)
  })

  it('dit quand l’enregistrement ne peut pas être lu', async () => {
    vi.stubGlobal('Audio', class {
      play = () => Promise.reject(new Error('format'))
      pause = vi.fn()
    })
    const { user } = await avecVoixEnBase()
    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(dansDialogue('Écouter'))
    expect(await within(dialogue()).findByRole('alert')).toHaveTextContent(/n’a pas pu être lu/)
  })

  it('retirer la voix d’une note sans texte empêche l’enregistrement', async () => {
    const { user } = await avecVoixEnBase()
    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(dansDialogue('Modifier'))
    expect(dansDialogue('Enregistrer')).toBeEnabled()
    await user.click(dansDialogue('Retirer ma voix'))
    expect(dansDialogue('Enregistrer')).toBeDisabled()
  })

  it('retirer la voix puis enregistrer l’efface vraiment', async () => {
    const { user, bib } = await avecVoixEnBase('écrit')
    await user.click(screen.getByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(dansDialogue('Modifier'))
    await user.click(dansDialogue('Retirer ma voix'))
    await user.click(dansDialogue('Enregistrer'))
    await waitFor(() => expect(within(dialogue()).queryByRole('textbox')).not.toBeInTheDocument())
    expect((await bib.annotations('NOT-1'))[0]).not.toHaveProperty('voix')
  })

  it('une voix ajoutée en modifiant est transmise à la base', async () => {
    fauxMicro()
    const { user, bib } = await monter()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p2', type: 'note', texte: 'écrit' })
    const modifier = vi.spyOn(bib, 'modifierAnnotation')
    cleanup()
    render(<Fournisseur bib={bib} creerLecteur={() => fauxLecteur() as unknown as LecteurAudio}><EcranLecture livreId="NOT-1" onRetour={() => undefined} /></Fournisseur>)
    await user.click(await screen.findByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(dansDialogue('Modifier'))
    await dicter(user)
    await user.click(dansDialogue('Enregistrer'))
    await waitFor(() => expect(modifier).toHaveBeenCalled())
    expect(modifier.mock.calls[0][1].voix).toBeInstanceOf(Blob)
  })

  it('« Mes notes » montre un lecteur audio sous « Ma réflexion » ; il met le livre en pause et se tait quand le livre démarre', async () => {
    const { user, faux } = await avecVoixEnBase('écrit')
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    const lecteur = within(within(dialogue()).getByText('Ma réflexion').closest('div')!).getByLabelText('Ma voix') as HTMLAudioElement
    expect(lecteur.tagName).toBe('AUDIO')
    const adresse = lecteur.getAttribute('src')
    expect(adresse).toMatch(/^blob:/)
    faux.pause.mockClear()
    fireEvent.play(lecteur)
    expect(faux.pause).toHaveBeenCalled()
    expect(lecteur.pause).not.toHaveBeenCalled()
    act(() => faux.onEtat.mock.lastCall![0]('lecture'))
    expect(lecteur.pause).toHaveBeenCalled()
    await user.click(dansDialogue('Fermer'))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(adresse)
  })
})

const GARDE = 'Enregistre ou retire d’abord ton enregistrement.'

describe('un enregistrement n’est jamais perdu', () => {
  const bouton = (name: string) => screen.getByRole('button', { name })
  const dans = (name: string) => within(dialogue()).getByRole('button', { name })

  async function preparer() {
    const micro = fauxMicro()
    const ctx = await monter()
    await ctx.bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'première' })
    cleanup()
    await ctx.rendre()
    await screen.findByRole('button', { name: 'Ouvrir : Note' })
    return { ...ctx, micro }
  }

  /** Tout ce qui ferait perdre l’enregistrement ou démarrer le livre. */
  async function toutEssayer(ctx: Awaited<ReturnType<typeof preparer>>, feuille: string) {
    const { user, faux, micro } = ctx
    const intact = () => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(screen.getByRole('dialog', { name: feuille })).toBeInTheDocument()
      expect(faux.lire).not.toHaveBeenCalled()
      expect(faux.suivante).not.toHaveBeenCalled()
      expect(faux.precedente).not.toHaveBeenCalled()
    }
    micro.piste.stop.mockClear()
    for (const nom of ['Lecture', 'Phrase suivante', 'Phrase précédente', 'Chapitres', 'Rechercher', 'Mes notes', 'Annoter', 'Menu', 'Retour à mes livres', 'Ouvrir : Note']) {
      await user.click(bouton(nom))
      intact()
    }
    const autre = bouton('On était presque en décembre.')
    await user.click(autre)
    intact()
    fireEvent.contextMenu(autre)
    intact()
    vi.useFakeTimers()
    fireEvent.pointerDown(autre)
    act(() => { vi.advanceTimersByTime(700) })
    fireEvent.pointerUp(autre)
    vi.useRealTimers()
    intact()
    expect(screen.getByText(GARDE)).toHaveAttribute('role', 'alert')
  }

  it('« Annoter » : pendant l’enregistrement puis tant que la voix n’est pas enregistrée', async () => {
    const ctx = await preparer()
    await ouvrirOptions(ctx.user)
    await ctx.user.click(dans('Enregistrer ma voix'))
    expect(dans('Écouter cette phrase')).toBeDisabled()
    await toutEssayer(ctx, 'Annoter')
    expect(ctx.micro.piste.stop).not.toHaveBeenCalled()
    await ctx.user.click(dans('Arrêter'))
    await within(dialogue()).findByLabelText('Ma voix')
    await toutEssayer(ctx, 'Annoter')
    for (const nom of ['Écouter cette phrase', 'Poser un signet', 'Surligner en jaune (trait plein)']) {
      const b = within(dialogue()).getByRole('button', { name: new RegExp(nom.split(' (')[0], 'i') })
      await ctx.user.click(b)
      expect(within(dialogue()).getByLabelText('Ma voix')).toBeInTheDocument()
      expect(ctx.faux.lire).not.toHaveBeenCalled()
    }
    expect(await ctx.bib.annotations('NOT-1')).toHaveLength(1)
    await ctx.user.click(dans('Retirer ma voix'))
    expect(screen.queryByText(GARDE)).not.toBeInTheDocument()
    await ctx.user.click(bouton('Mes notes'))
    expect(screen.getByRole('dialog', { name: 'Mes notes' })).toBeInTheDocument()
  })

  it('« Annoter » : après « Enregistrer la note », tout redevient possible', async () => {
    const { user } = await preparer()
    await ouvrirOptions(user)
    await user.click(dans('Enregistrer ma voix'))
    await user.click(dans('Arrêter'))
    await within(dialogue()).findByLabelText('Ma voix')
    await user.click(dans('Enregistrer la note'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(bouton('Chapitres'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('fenêtre de note : même garde en modification, levée par « Enregistrer » ou « Annuler »', async () => {
    const ctx = await preparer()
    await ctx.user.click(bouton('Ouvrir : Note'))
    await ctx.user.click(dans('Modifier'))
    await ctx.user.click(dans('Enregistrer ma voix'))
    await toutEssayer(ctx, 'Ma note')
    await ctx.user.click(dans('Arrêter'))
    await within(dialogue()).findByLabelText('Ma voix')
    await toutEssayer(ctx, 'Ma note')
    await ctx.user.click(dans('Annuler'))
    await ctx.user.click(dans('Oui, le jeter'))
    await ctx.user.click(bouton('Mes notes'))
    expect(screen.getByRole('dialog', { name: 'Mes notes' })).toBeInTheDocument()
  })

  it('une voix déjà enregistrée, non changée, ne bloque rien', async () => {
    const { user, bib, rendre } = await preparer()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', voix: new Blob(['son']) })
    cleanup()
    await rendre()
    await user.click(await screen.findByRole('button', { name: 'Ouvrir : Note' }))
    await user.click(within(dialogue()).getAllByRole('button', { name: 'Modifier' })[1])
    await user.click(bouton('Mes notes'))
    expect(screen.getByRole('dialog', { name: 'Mes notes' })).toBeInTheDocument()
  })

  it('pendant un enregistrement, les autres « Écouter » et enregistreurs de la fenêtre sont désactivés', async () => {
    fauxSynthese()
    const { user, bib, rendre } = await preparer()
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'seconde' })
    await bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', texte: 'troisième' })
    cleanup()
    await rendre()
    await user.click(await screen.findByRole('button', { name: 'Ouvrir : Note' }))
    const modifier = () => within(dialogue()).getAllByRole('button', { name: 'Modifier' })[0]
    await user.click(modifier())
    await user.click(modifier())
    const [a, b] = within(dialogue()).getAllByRole('button', { name: 'Enregistrer ma voix' })
    await user.click(a)
    expect(b).toBeDisabled()
    expect(dans('Écouter')).toBeDisabled()
    await user.click(dans('Arrêter'))
    await waitFor(() => expect(b).toBeEnabled())
    expect(dans('Écouter')).toBeEnabled()
  })
})

describe('une seule feuille', () => {
  it('« Annoter » et les autres feuilles se ferment l’une l’autre', async () => {
    const { user } = await monter()
    for (const nom of ['Mes notes', 'Chapitres', 'Menu', 'Rechercher']) {
      await ouvrirOptions(user)
      await user.click(screen.getByRole('button', { name: nom }))
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(screen.queryByRole('dialog', { name: 'Annoter' })).not.toBeInTheDocument()
    }
    await ouvrirOptions(user)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })
})

describe('échec et « Arrêter »', () => {
  const dans = (name: string) => within(dialogue()).getByRole('button', { name })

  it('« Annoter » : un échec d’enregistrement garde la feuille, le texte et alerte', async () => {
    const { user, bib } = await monter()
    vi.spyOn(bib, 'ajouterAnnotation').mockRejectedValueOnce(new Error('plein'))
    await ouvrirOptions(user)
    await user.type(within(dialogue()).getByLabelText('Ma note'), 'précieux')
    await user.click(dans('Enregistrer la note'))
    expect(await within(dialogue()).findByRole('alert')).toHaveTextContent(/n’a pas pu être enregistrée/)
    expect(within(dialogue()).getByLabelText('Ma note')).toHaveValue('précieux')
    await user.click(dans('Enregistrer la note'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect((await bib.annotations('NOT-1')).map((x) => x.texte)).toEqual(['précieux'])
  })

  async function ecouterNote(voix: boolean) {
    const ctx = await monter()
    await ctx.bib.ajouterAnnotation({ livreId: 'NOT-1', phraseId: 'p3', type: 'note', ...(voix ? { voix: new Blob(['son']) } : { texte: 'écrit' }) })
    cleanup()
    await ctx.rendre()
    await ctx.user.click(await screen.findByRole('button', { name: 'Ouvrir : Note' }))
    await ctx.user.click(dans('Écouter'))
    return ctx
  }

  it('« Arrêter » coupe la voix de synthèse, et « Écouter » revient', async () => {
    const moteur = fauxSynthese()
    const { user } = await ecouterNote(false)
    moteur.cancel.mockClear()
    await user.click(dans('Arrêter'))
    expect(moteur.cancel).toHaveBeenCalled()
    expect(dans('Écouter')).toBeInTheDocument()
  })

  it('la synthèse terminée remet « Écouter »', async () => {
    const moteur = fauxSynthese()
    await ecouterNote(false)
    act(() => (moteur.speak.mock.calls[0][0] as { onend(): void }).onend())
    expect(dans('Écouter')).toBeInTheDocument()
  })

  it('« Arrêter » coupe l’enregistrement écouté ; sa fin remet aussi « Écouter »', async () => {
    const joues = fauxAudio()
    const { user } = await ecouterNote(true)
    await user.click(dans('Arrêter'))
    expect(joues[0].pause).toHaveBeenCalled()
    await user.click(dans('Écouter'))
    act(() => (joues[1] as unknown as { onended(): void }).onended())
    expect(dans('Écouter')).toBeInTheDocument()
  })

  it('une note seulement vocale ne dit pas qu’elle n’a pas de texte, dans la fenêtre comme dans « Mes notes »', async () => {
    fauxAudio()
    const { user } = await ecouterNote(true)
    expect(dialogue()).not.toHaveTextContent('Cette note n’a pas de texte.')
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(dialogue()).not.toHaveTextContent('Cette note n’a pas de texte.')
  })
})
