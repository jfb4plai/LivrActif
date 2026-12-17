import 'fake-indexeddb/auto'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur } from './contexte'
import { EcranLecture } from './EcranLecture'
import type { LecteurAudio } from './lecteur-audio'
import type { Livre, Phrase } from '../core/format'

let n = 0
const ph = (id: string, texte: string, para: number, type: Phrase['type'] = 'texte'): Phrase =>
  ({ id, texte, type, para, audio: 0, debut: 0, fin: 1, statut: 'source' })
const LIVRE: Livre = {
  format: 1, id: 'REC-1', titre: 'Le Passeur', auteur: '', langue: 'fr', source: { type: 'daisy-texte' }, audios: ['audio/a.mp3'],
  chapitres: [
    { id: 'c1', titre: 'Chapitre 1', phrases: [ph('p1', 'Chapitre 1', 0, 'titre'), ph('p2', 'Toute la communauté était réunie.', 1), ph('p3', 'Il avait peur.', 1)] },
    { id: 'c2', titre: 'Chapitre 2', phrases: [ph('p4', 'Chapitre 2', 0, 'titre'), ph('p5', 'La neige tombait doucement.', 1)] },
    { id: 'c3', titre: 'Chapitre 3', phrases: [] },
  ],
}

async function monter(position?: string) {
  const bib = await Bibliotheque.ouvrir(`rech-${++n}`)
  await bib.enregistrer(LIVRE, [new Blob([new Uint8Array(1)])])
  if (position) await bib.enregistrerPosition('REC-1', position)
  const faux = { charger: vi.fn(), onPhrase: vi.fn(), onEtat: vi.fn(), fixerVitesse: vi.fn(), lire: vi.fn(), pause: vi.fn(), suivante: vi.fn(), precedente: vi.fn() }
  render(
    <Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}>
      <EcranLecture livreId="REC-1" onRetour={() => undefined} />
    </Fournisseur>,
  )
  await screen.findByRole('heading', { name: 'Le Passeur' })
  return { bib, user: userEvent.setup() }
}

describe('recherche dans le livre', () => {
  it('le champ a un label, un exemple et une aide', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    const champ = screen.getByLabelText('Rechercher dans le livre')
    expect(champ).toHaveAttribute('placeholder', 'ex. : élargis')
    expect(champ).toHaveAccessibleDescription(/Cherche dans tout le livre, sans tenir compte des accents/)
  })

  it('moins de 3 lettres : invite à en taper davantage, sans résultat', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    await user.type(screen.getByLabelText('Rechercher dans le livre'), 'ne')
    expect(screen.getAllByText(/au moins 3 lettres/i).length).toBeGreaterThan(0)
    expect(screen.queryByText('La neige tombait doucement.', { selector: 'button span' })).not.toBeInTheDocument()
  })

  it('aucun résultat : le dit', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    await user.type(screen.getByLabelText('Rechercher dans le livre'), 'dragon')
    expect(screen.getByText('Aucun passage trouvé.')).toBeInTheDocument()
  })

  it('choisir un résultat saute à la phrase et ferme la recherche', async () => {
    const { user, bib } = await monter()
    await user.click(screen.getByRole('button', { name: 'Rechercher' }))
    await user.type(screen.getByLabelText('Rechercher dans le livre'), 'NEIGE')
    const dialogue = screen.getByRole('dialog')
    await user.click(within(dialogue).getByRole('button', { name: /La neige tombait doucement/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('La neige tombait doucement.')).toHaveAttribute('aria-current', 'true')
    expect(await bib.position('REC-1')).toBe('p5')
  })
})

describe('chapitres et retour', () => {
  it('la liste des chapitres marque le chapitre courant et désactive un chapitre vide', async () => {
    const { user } = await monter('p5')
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    const dialogue = screen.getByRole('dialog', { name: 'Chapitres' })
    expect(within(dialogue).getByRole('button', { name: 'Chapitre 2' })).toHaveAttribute('aria-current', 'true')
    expect(within(dialogue).getByRole('button', { name: 'Chapitre 1' })).not.toHaveAttribute('aria-current')
    expect(within(dialogue).getByRole('button', { name: /Chapitre 3/ })).toBeDisabled()
  })

  it('choisir un chapitre affiche son texte', async () => {
    const { user } = await monter()
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chapitre 2' }))
    expect(screen.getByText('La neige tombait doucement.')).toBeInTheDocument()
    expect(screen.queryByText('Il avait peur.')).not.toBeInTheDocument()
  })

  it('« Revenir au passage précédent » ramène à la phrase de départ, puis disparaît', async () => {
    const { user } = await monter('p3')
    expect(screen.queryByRole('button', { name: 'Revenir au passage précédent' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Chapitres' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chapitre 2' }))
    await user.click(screen.getByRole('button', { name: 'Revenir au passage précédent' }))
    expect(screen.getByText('Il avait peur.')).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByRole('button', { name: 'Revenir au passage précédent' })).not.toBeInTheDocument()
  })
})
