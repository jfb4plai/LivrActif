import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur } from './contexte'
import { EcranLecture } from './EcranLecture'
import type { LecteurAudio, EtatLecteur } from './lecteur-audio'
import type { Livre, Phrase } from '../core/format'

/** Chapitres, Rechercher, Mes notes et Annoter sont toujours visibles dans la barre du bas ; Menu porte la vitesse et les réglages. */
async function viaMenu(user: ReturnType<typeof userEvent.setup>, nom: string) {
  await user.click(screen.getByRole('button', { name: 'Menu' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: nom }))
}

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

  it('la phrase lue a un halo et un trait dessous, sans cadre', async () => {
    await monter(livre(), 'p3')
    const el = document.querySelector<HTMLElement>('[aria-current="true"]')!
    expect(el.style.boxShadow).toContain('var(--lecture-contour')
    expect(el.style.outline).toBe('')
  })

  it('un titre de chapitre lu reste un titre : un trait dessous, sans fond de couleur', async () => {
    await monter()
    const titre = within(screen.getByRole('heading', { name: 'Chapitre 1' })).getByRole('button')
    expect(titre).toHaveAttribute('aria-current', 'true')
    expect(titre.getAttribute('style')).not.toContain('var(--lecture-phrase')
    expect(titre.style.boxShadow).toContain('var(--lecture-contour')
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

  it('la barre du bas ne porte plus le curseur de vitesse : il est dans le Menu', async () => {
    await monter()
    expect(screen.queryByLabelText('Vitesse')).not.toBeInTheDocument()
    expect(screen.queryByText(/Ralentit ou accélère/)).not.toBeInTheDocument()
  })

  it('la vitesse se règle dans le Menu, de 0.5 à 1.5, avec une valeur affichée et une aide', async () => {
    const { faux, user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    const curseur = within(screen.getByRole('dialog', { name: 'Menu' })).getByLabelText('Vitesse')
    expect(curseur).toHaveAttribute('min', '0.5')
    expect(curseur).toHaveAttribute('max', '1.5')
    expect(screen.getByText(/Ralentit ou accélère la voix sans la déformer/)).toBeInTheDocument()
    fireEvent.change(curseur, { target: { value: '0.8' } })
    expect(faux.fixerVitesse).toHaveBeenLastCalledWith(0.8)
    expect(screen.getByText(/0,8/)).toBeInTheDocument()
  })

  it('régler la vitesse dans le Menu ne coupe pas la lecture', async () => {
    const { faux, user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Lecture' }))
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    fireEvent.change(within(screen.getByRole('dialog', { name: 'Menu' })).getByLabelText('Vitesse'), { target: { value: '1.2' } })
    expect(faux.pause).not.toHaveBeenCalled()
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

describe('EcranLecture : confort visuel', () => {
  const avecReglages = (r: object) => vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(r), setItem: () => undefined })
  const proto = HTMLElement.prototype as unknown as { scrollIntoView?: unknown }
  let defiler: ReturnType<typeof vi.fn>
  const rect = (top: number, bottom: number) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) })
  const installer = () => { defiler = vi.fn(); proto.scrollIntoView = defiler }
  afterEach(() => { delete proto.scrollIntoView; vi.restoreAllMocks() })

  it('espacements lettres et mots appliqués au texte de lecture', async () => {
    avecReglages({ espLettres: 0.1, espMots: 0.3 })
    await monter()
    const texte = screen.getByRole('article')
    expect(texte.getAttribute('style')).toContain('var(--lecture-lettres)')
    expect(texte.getAttribute('style')).toContain('var(--lecture-mots)')
    // Les boutons et panneaux (barre audio, réglages) ne reçoivent pas l'espacement du texte du livre.
    expect(texte.parentElement!.getAttribute('style')).not.toContain('letter-spacing')
  })

  it('défilement continu : glisse la phrase lue au milieu, ou en haut / en bas selon la position choisie', async () => {
    installer()
    avecReglages({ defilement: 'continu', ancrage: 'milieu' })
    await monter(livre(), 'p3')
    expect(defiler).toHaveBeenLastCalledWith(expect.objectContaining({ block: 'center' }))
  })

  it.each([['haut', 'start'], ['bas', 'end']])('position « %s » : la phrase lue se place en « %s »', async (ancrage, block) => {
    installer()
    avecReglages({ defilement: 'continu', ancrage })
    await monter(livre(), 'p3')
    expect(defiler).toHaveBeenLastCalledWith(expect.objectContaining({ block }))
  })

  it('défilement « aucun » : le texte ne bouge jamais tout seul', async () => {
    installer()
    avecReglages({ defilement: 'aucun' })
    const { faux } = await monter(livre(), 'p3')
    await faux.emettrePhrase(3)
    expect(defiler).not.toHaveBeenCalled()
  })

  it('défilement « par page » : ne bouge pas tant que la phrase reste visible', async () => {
    installer()
    rect(100, 140)
    avecReglages({ defilement: 'page' })
    const { faux } = await monter(livre(), 'p3')
    await faux.emettrePhrase(3)
    expect(defiler).not.toHaveBeenCalled()
  })

  it('défilement « par page » : change d’un coup (sans animation) quand la phrase sort de l’écran', async () => {
    installer()
    rect(5000, 5040)
    avecReglages({ defilement: 'page', ancrage: 'haut' })
    await monter(livre(), 'p3')
    expect(defiler).toHaveBeenLastCalledWith({ block: 'start', behavior: 'auto' })
  })

  it('une phrase à la fois : seule la phrase lue est affichée, et elle suit la voix', async () => {
    avecReglages({ unePhrase: true })
    const { faux } = await monter(livre(), 'p3')
    expect(screen.getByText('Il avait peur.')).toBeInTheDocument()
    expect(screen.queryByText('On était presque en décembre.')).not.toBeInTheDocument()
    expect(screen.queryByText('Un autre paragraphe.')).not.toBeInTheDocument()
    await faux.emettrePhrase(3)
    expect(screen.getByText('Un autre paragraphe.')).toBeInTheDocument()
    expect(screen.queryByText('Il avait peur.')).not.toBeInTheDocument()
  })

  it('une phrase à la fois : toucher la phrase la relit, aria-current reste unique', async () => {
    avecReglages({ unePhrase: true })
    const { faux, user } = await monter(livre(), 'p3')
    await user.click(screen.getByText('Il avait peur.'))
    expect(faux.lire).toHaveBeenCalledWith(2)
    expect(document.querySelectorAll('[aria-current="true"]')).toHaveLength(1)
  })
})

describe('EcranLecture : recherche de réglages et aide de l’appareil', () => {
  async function chercher(texte: string) {
    const m = await monter()
    await m.user.click(screen.getByRole('button', { name: 'Rechercher' }))
    await m.user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), texte)
    return m
  }

  it('« taille » : le bouton ferme la recherche et ouvre les réglages sur la taille', async () => {
    const { user } = await chercher('taille')
    await user.click(screen.getByRole('button', { name: /régler.*taille du texte/i }))
    expect(screen.queryByRole('dialog', { name: 'Recherche' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Réglages de lecture' })).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement?.id).toBe('reg-taille'))
  })

  it('« voiceover » ouvre l’aide de l’appareil', async () => {
    const { user } = await chercher('voiceover')
    await user.click(screen.getByRole('button', { name: /aide de l.appareil/i }))
    expect(screen.getByRole('dialog', { name: /aide de l.appareil/i })).toBeInTheDocument()
  })

  it('« vitesse » ouvre le Menu avec le focus sur le curseur de vitesse', async () => {
    const { user } = await chercher('trop vite')
    await user.click(screen.getByRole('button', { name: /régler.*vitesse/i }))
    expect(screen.queryByRole('dialog', { name: 'Recherche' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement?.id).toBe('vitesse'))
  })

  it('depuis les réglages, un bouton ouvre l’aide de l’appareil', async () => {
    const { user } = await monter()
    await viaMenu(user, 'Réglages')
    await user.click(screen.getByRole('button', { name: /aide de l.appareil/i }))
    expect(screen.getByRole('dialog', { name: /aide de l.appareil/i })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Réglages de lecture' })).not.toBeInTheDocument()
  })

  it('marque un chapitre comme lu quand on atteint sa dernière phrase en avançant de suite', async () => {
    const { faux, user, bib } = await monter(livre(), 'p3')
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    expect(screen.getByText('En cours')).toBeInTheDocument()
    expect(screen.queryByText('Lu')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    faux.emettrePhrase(3)
    await waitFor(async () => expect(await bib.chapitresLus('LEC-1')).toEqual([0]))
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    expect(screen.getByRole('button', { name: /Chapitre 1.*Lu/ })).toBeInTheDocument()
  })

  it('un saut direct vers la fin d’un chapitre ne le marque pas comme lu', async () => {
    const { faux, bib } = await monter(livre(), 'p1')
    faux.emettrePhrase(3)
    await new Promise((r) => setTimeout(r, 30))
    expect(await bib.chapitresLus('LEC-1')).toEqual([])
  })
})

describe('EcranLecture : accès permanents et Menu', () => {
  it('la barre du bas montre en permanence Chapitres, Rechercher, Annoter et Mes notes, et rien de tout cela en haut', async () => {
    await monter()
    const barre = screen.getByRole('button', { name: 'Lecture' }).closest('div[data-barre-audio]') as HTMLElement
    expect(barre).not.toBeNull()
    for (const nom of ['Phrase précédente', 'Lecture', 'Phrase suivante', 'Chapitres', 'Rechercher', 'Annoter', 'Mes notes']) {
      const bouton = within(barre).getByRole('button', { name: nom })
      // Chaque pictogramme est accompagné de son nom écrit.
      expect(bouton, nom).toHaveTextContent(nom)
      expect(bouton.querySelector('svg'), nom).toHaveAttribute('aria-hidden', 'true')
    }
    // Menu, qu'on ouvre de temps en temps, est en haut de l'écran.
    expect(within(barre).queryByRole('button', { name: 'Menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument()
  })

  it('les accès restent là pendant la lecture', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Lecture' }))
    for (const nom of ['Chapitres', 'Rechercher', 'Annoter', 'Mes notes']) expect(screen.getByRole('button', { name: nom }), nom).toBeInTheDocument()
  })

  it('Chapitres, Rechercher et Mes notes ouvrent leur panneau en un seul toucher', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    expect(screen.getByRole('dialog', { name: /chapitres/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    await user.click(screen.getByRole('button', { name: 'Mes notes' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  it('Annoter ouvre le menu de la phrase en cours', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Annoter' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
  })

  it('Menu ne porte plus que la vitesse et les réglages', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    const feuille = screen.getByRole('dialog', { name: 'Menu' })
    expect(within(feuille).getByLabelText('Vitesse')).toBeInTheDocument()
    expect(within(feuille).getAllByRole('button').map((b) => b.textContent).filter((t) => t !== 'Fermer')).toEqual(['Réglages'])
  })

  it('Échap ferme le Menu et rend le focus au bouton Menu', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
  })

  it('« Revenir au passage précédent » reste en haut de l’écran quand un saut a eu lieu', async () => {
    const { user } = await monter(livre(), 'p1')
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    await user.click(screen.getAllByRole('button', { name: /chapitre/i }).find((b) => /Chapitre 2/.test(b.textContent ?? ''))!)
    expect(screen.getByRole('button', { name: /revenir au passage précédent/i })).toBeInTheDocument()
  })
})

class MicroFaux {
  mimeType = 'audio/mp4'
  state: 'inactive' | 'recording' = 'inactive'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: (() => void) | null = null
  start() { this.state = 'recording' }
  stop() {
    this.state = 'inactive'
    queueMicrotask(() => {
      this.ondataavailable?.({ data: new Blob(['son']) })
      this.onstop?.()
    })
  }
}

describe('EcranLecture : enregistrement pas encore sauvé', () => {
  const QUESTION = 'Ton enregistrement n’est pas sauvé. Le jeter ?'
  const coupe = vi.fn()

  function brancherMicro() {
    coupe.mockReset()
    vi.stubGlobal('MediaRecorder', MicroFaux)
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: coupe }] })) } })
    URL.createObjectURL = vi.fn(() => 'blob:voix')
    URL.revokeObjectURL = vi.fn()
  }
  const appuyer = (nom: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name: nom })))
  const echap = () => act(async () => void fireEvent.keyDown(document, { key: 'Escape' }))
  /** Vrai si le navigateur demanderait confirmation avant de quitter la page. */
  const quitterRetenu = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

  async function annoterEtDire() {
    brancherMicro()
    const contexte = await monter()
    await appuyer('Annoter')
    await appuyer('Enregistrer ma voix')
    await appuyer('Arrêter')
    return contexte
  }

  it('« Fermer » demande avant de jeter, et « Non, le garder » garde la voix', async () => {
    await annoterEtDire()
    await appuyer('Fermer')
    expect(screen.getByRole('alert')).toHaveTextContent(QUESTION)
    expect(screen.getByRole('button', { name: 'Non, le garder' })).toHaveFocus()
    await appuyer('Non, le garder')
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retirer ma voix' })).toBeInTheDocument()
  })

  it('Échap ne jette rien, même deux fois ; « Oui, le jeter » ferme', async () => {
    await annoterEtDire()
    await echap()
    await echap()
    expect(screen.getByRole('dialog', { name: 'Annoter' })).toHaveTextContent(QUESTION)
    await appuyer('Oui, le jeter')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('pendant l’enregistrement : « Fermer » demande aussi, « Oui, le jeter » coupe le micro', async () => {
    brancherMicro()
    await monter()
    await appuyer('Annoter')
    await appuyer('Enregistrer ma voix')
    await appuyer('Fermer')
    expect(coupe).not.toHaveBeenCalled()
    await appuyer('Oui, le jeter')
    expect(coupe).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sans enregistrement, « Fermer » ferme aussitôt', async () => {
    await monter()
    await appuyer('Annoter')
    await appuyer('Fermer')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('quitter ou recharger la page est retenu tant que la voix n’est pas sauvée', async () => {
    await annoterEtDire()
    expect(quitterRetenu()).toBe(true)
    await appuyer('Enregistrer la note')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(quitterRetenu()).toBe(false)
  })

  it('dans une note : « Annuler », « Fermer » et Échap demandent avant de jeter', async () => {
    await annoterEtDire()
    await appuyer('Enregistrer la note')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir : Note' })))
    await appuyer('Modifier')
    await appuyer('Recommencer')
    await appuyer('Arrêter')

    await appuyer('Annuler')
    expect(screen.getByRole('alert')).toHaveTextContent(QUESTION)
    await appuyer('Non, le garder')
    expect(screen.getByRole('button', { name: 'Retirer ma voix' })).toBeInTheDocument()

    await echap()
    expect(screen.getByRole('alert')).toHaveTextContent(QUESTION)
    await appuyer('Non, le garder')

    await appuyer('Annuler')
    await appuyer('Oui, le jeter')
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument()

    await appuyer('Modifier')
    await appuyer('Recommencer')
    await appuyer('Arrêter')
    await appuyer('Fermer')
    await appuyer('Oui, le jeter')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('« Annuler » sans nouvel enregistrement ne demande rien', async () => {
    await annoterEtDire()
    await appuyer('Enregistrer la note')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir : Note' })))
    await appuyer('Modifier')
    await appuyer('Annuler')
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument()
  })
})
