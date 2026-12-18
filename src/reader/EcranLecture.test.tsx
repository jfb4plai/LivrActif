import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur } from './contexte'
import { EcranLecture } from './EcranLecture'
import type { LecteurAudio, EtatLecteur } from './lecteur-audio'
import type { Livre, Phrase } from '../core/format'

let n = 0
const ph = (id: string, texte: string, para: number, extra: Partial<Phrase> = {}): Phrase =>
  ({ id, texte, type: 'texte', para, audio: 0, debut: 0, fin: 1, statut: 'source', ...extra })

function livre(extra: Partial<Livre> = {}): Livre {
  return {
    format: 1, id: 'LEC-1', titre: 'Le Passeur', auteur: 'Lois Lowry', langue: 'fr', source: { type: 'daisy-texte' },
    audios: ['audio/a.mp3'],
    chapitres: [
      { id: 'c1', titre: 'Chapitre 1', phrases: [
        ph('p1', 'Chapitre 1', 0, { type: 'titre' }), ph('p2', 'On était presque en décembre.', 1), ph('p3', 'Il avait peur.', 1), ph('p4', 'Un autre paragraphe.', 2),
      ] },
      { id: 'c2', titre: 'Chapitre 2', phrases: [ph('p5', 'Chapitre 2', 0, { type: 'titre' }), ph('p6', 'La neige tombait.', 1)] },
      { id: 'c3', titre: 'Chapitre 3', phrases: [] },
    ],
    ...extra,
  }
}

function fauxLecteur() {
  let surPhrase: (i: number) => void = () => undefined
  let surEtat: (e: EtatLecteur, m?: string) => void = () => undefined
  const f = {
    charger: vi.fn(),
    onPhrase: vi.fn((cb) => { surPhrase = cb }),
    onEtat: vi.fn((cb) => { surEtat = cb }),
    fixerVitesse: vi.fn(),
    lire: vi.fn(async (i: number) => { surPhrase(i); surEtat('lecture') }),
    pause: vi.fn(() => surEtat('pause')),
    suivante: vi.fn(async () => undefined),
    precedente: vi.fn(async () => undefined),
    emettrePhrase: (i: number) => act(() => surPhrase(i)),
    emettreEtat: (e: EtatLecteur, m?: string) => act(() => surEtat(e, m)),
  }
  return f
}

async function monter(l: Livre = livre(), position?: string) {
  const bib = await Bibliotheque.ouvrir(`lec-${++n}`)
  await bib.enregistrer(l, [new Blob([new Uint8Array(3)])])
  if (position) await bib.enregistrerPosition(l.id, position)
  const faux = fauxLecteur()
  const onRetour = vi.fn()
  const rendu = render(
    <Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}>
      <EcranLecture livreId={l.id} onRetour={onRetour} />
    </Fournisseur>,
  )
  await screen.findByRole('heading', { name: l.titre })
  return { bib, faux, onRetour, rendu, user: userEvent.setup() }
}

afterEach(() => vi.unstubAllGlobals())

describe('EcranLecture', () => {
  it('affiche le chapitre de la dernière position', async () => {
    await monter(livre(), 'p6')
    expect(screen.getByText('La neige tombait.')).toBeInTheDocument()
    expect(screen.queryByText('Il avait peur.')).not.toBeInTheDocument()
  })

  it('ouvre au début quand il n’y a pas de position', async () => {
    await monter()
    expect(screen.getByText('Il avait peur.')).toBeInTheDocument()
  })

  it('la phrase courante a aria-current, une seule', async () => {
    await monter(livre(), 'p3')
    const courantes = document.querySelectorAll('[aria-current="true"]')
    expect(courantes).toHaveLength(1)
    expect(courantes[0]).toHaveTextContent('Il avait peur.')
  })

  it('la phrase lue prend sa couleur et son contour dans les réglages (variables CSS)', async () => {
    await monter(livre(), 'p3')
    const style = document.querySelector('[aria-current="true"]')!.getAttribute('style') ?? ''
    expect(style).toContain('var(--lecture-phrase')
    expect(style).toContain('var(--lecture-contour')
  })

  it('regroupe les phrases en paragraphes et met les titres en titre', async () => {
    await monter()
    expect(screen.getByText('On était presque en décembre.').closest('p')).toBe(screen.getByText('Il avait peur.').closest('p'))
    expect(screen.getByText('Un autre paragraphe.').closest('p')).not.toBe(screen.getByText('Il avait peur.').closest('p'))
    expect(screen.getByRole('heading', { name: 'Chapitre 1' })).toBeInTheDocument()
  })

  it('toucher une phrase appelle lire(index)', async () => {
    const { faux, user } = await monter()
    await user.click(screen.getByText('Il avait peur.'))
    expect(faux.lire).toHaveBeenCalledWith(2)
  })

  it('suit la phrase courante annoncée par le lecteur, y compris dans un autre chapitre', async () => {
    const { faux } = await monter()
    faux.emettrePhrase(2)
    expect(screen.getByText('Il avait peur.')).toHaveAttribute('aria-current', 'true')
    faux.emettrePhrase(5)
    expect(await screen.findByText('La neige tombait.')).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByText('Il avait peur.')).not.toBeInTheDocument()
  })

  it('le bouton lecture/pause bascule et son nom change', async () => {
    const { faux, user } = await monter(livre(), 'p3')
    await user.click(screen.getByRole('button', { name: 'Lecture' }))
    expect(faux.lire).toHaveBeenCalledWith(2)
    const pause = await screen.findByRole('button', { name: 'Pause' })
    await user.click(pause)
    expect(faux.pause).toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Lecture' })).toBeInTheDocument()
  })

  it('phrase précédente et suivante', async () => {
    const { faux, user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Phrase suivante' }))
    await user.click(screen.getByRole('button', { name: 'Phrase précédente' }))
    expect(faux.suivante).toHaveBeenCalledTimes(1)
    expect(faux.precedente).toHaveBeenCalledTimes(1)
  })

  it('la vitesse se règle de 0.5 à 1.5 avec une valeur affichée et une aide', async () => {
    const { faux } = await monter()
    const curseur = screen.getByLabelText('Vitesse')
    expect(curseur).toHaveAttribute('min', '0.5')
    expect(curseur).toHaveAttribute('max', '1.5')
    expect(screen.getByText(/Ralentit ou accélère la voix sans la déformer/)).toBeInTheDocument()
    fireEvent.change(curseur, { target: { value: '0.8' } })
    expect(faux.fixerVitesse).toHaveBeenLastCalledWith(0.8)
    expect(screen.getByText(/0,8/)).toBeInTheDocument()
  })

  it('la position est enregistrée à chaque changement de phrase', async () => {
    const { faux, bib } = await monter()
    faux.emettrePhrase(3)
    await waitFor(async () => expect(await bib.position('LEC-1')).toBe('p4'))
    faux.emettrePhrase(1)
    await waitFor(async () => expect(await bib.position('LEC-1')).toBe('p2'))
  })

  it('bandeau « N phrases n’ont pas été relues » quand il y en a', async () => {
    const l = livre()
    l.chapitres[0].phrases[1].statut = 'a_relire'
    l.chapitres[0].phrases[2].statut = 'a_relire'
    await monter(l)
    expect(screen.getByText(/2 phrases n.ont pas été relues/)).toBeInTheDocument()
  })

  it('pas de bandeau quand tout est relu', async () => {
    await monter()
    expect(screen.queryByText(/pas été relue/)).not.toBeInTheDocument()
  })

  it('un message d’erreur audio s’affiche sans masquer le texte', async () => {
    const { faux } = await monter()
    faux.emettreEtat('erreur', 'Le navigateur a bloqué la lecture du son. Appuyez de nouveau sur lecture.')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Appuyez de nouveau sur lecture/)
    expect(screen.getByText('Il avait peur.')).toBeVisible()
  })

  it('un texte contenant du HTML est affiché littéralement', async () => {
    const l = livre()
    l.chapitres[0].phrases[1].texte = '<img src=x onerror=alert(1)> et &amp; <b>gras</b>'
    const { rendu } = await monter(l)
    expect(rendu.container.querySelector('img')).toBeNull()
    expect(rendu.container.querySelector('b')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)> et &amp; <b>gras</b>')).toBeInTheDocument()
  })

  it('un chapitre sans phrase ne plante pas', async () => {
    const { faux } = await monter(livre(), 'p6')
    faux.emettrePhrase(5)
    expect(screen.getByText('La neige tombait.')).toBeInTheDocument()
  })

  it('un livre sans aucune phrase ne plante pas', async () => {
    const vide = livre({ chapitres: [{ id: 'c1', titre: 'Vide', phrases: [] }] })
    await monter(vide)
    expect(screen.getByText(/ne contient pas de texte/i)).toBeInTheDocument()
  })

  it('n’appelle jamais fetch pendant la session', async () => {
    const espion = vi.fn()
    vi.stubGlobal('fetch', espion)
    const { faux, user } = await monter()
    await user.click(screen.getByText('Il avait peur.'))
    faux.emettrePhrase(5)
    expect(espion).not.toHaveBeenCalled()
  })

  it('le retour appelle onRetour et met la lecture en pause', async () => {
    const { user, onRetour, faux } = await monter()
    await user.click(screen.getByRole('button', { name: /retour à mes livres/i }))
    expect(onRetour).toHaveBeenCalled()
    expect(faux.pause).toHaveBeenCalled()
  })

  it('un livre absent affiche un message', async () => {
    const bib = await Bibliotheque.ouvrir(`lec-${++n}`)
    render(<Fournisseur bib={bib}><EcranLecture livreId="inconnu" onRetour={() => undefined} /></Fournisseur>)
    expect(await screen.findByRole('alert')).toHaveTextContent(/introuvable/i)
  })
})
