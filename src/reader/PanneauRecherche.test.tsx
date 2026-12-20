import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { aplatirPhrases, type Livre } from '../core/format'
import { PanneauRecherche } from './PanneauRecherche'

const ph = (id: string, texte: string) => ({ id, texte, type: 'texte' as const, para: 1, audio: 0, debut: 0, fin: 1, statut: 'source' as const })
const livre: Livre = {
  format: 1, id: 'L', titre: 'Le Passeur', auteur: 'L. Lowry', langue: 'fr', source: { type: 'daisy-texte' }, audios: ['audio/a.mp3'],
  chapitres: [
    { id: 'c1', titre: 'Chapitre 1', phrases: [ph('a', 'Il parla à Jonas hier.'), ph('b', 'Asher et Jonas rirent.'), ph('c', 'Rien ici.'), ph('d', 'Lily vit Asher.')] },
    { id: 'c2', titre: 'Chapitre 2', phrases: [ph('e', 'Plus tard, Lily rejoignit Jonas.'), ph('f', 'Jonas dit non à Asher.'), ph('g', 'Une fin.')] },
  ],
}
const phrases = aplatirPhrases(livre)

function monter(courante: number) {
  const onChoisir = vi.fn()
  const onEcouter = vi.fn()
  const onReglage = vi.fn()
  render(<PanneauRecherche livre={livre} phrases={phrases} courante={courante} onChoisir={onChoisir} onEcouter={onEcouter} onReglage={onReglage} onFermer={vi.fn()} />)
  return { onChoisir, onEcouter, onReglage, user: userEvent.setup() }
}

describe('PanneauRecherche : retrouver un personnage', () => {
  it('propose les noms de la phrase en cours en boutons', () => {
    monter(5) // « Jonas dit non à Asher. »
    const groupe = screen.getByRole('group', { name: /noms de la phrase en cours/i })
    expect(within(groupe).getAllByRole('button').map((b) => b.textContent)).toEqual(['Jonas', 'Asher'])
  })

  it('pas de noms dans la phrase : le dit sans grand texte', () => {
    monter(2) // « Rien ici. »
    expect(screen.queryByRole('group', { name: /noms de la phrase en cours/i })).not.toBeInTheDocument()
    expect(screen.getByText(/aucun nom propre/i)).toBeInTheDocument()
  })

  it('toucher un nom cherche où on l’a entendu : avant la position seulement, le plus proche d’abord', async () => {
    const { user } = monter(5)
    await user.click(screen.getByRole('button', { name: 'Jonas' }))
    expect(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i)).toHaveValue('Jonas')
    expect(screen.getByRole('checkbox', { name: /déjà entendu/i })).toBeChecked()
    const liste = screen.getByRole('list')
    const lignes = within(liste).getAllByRole('listitem').map((li) => li.textContent)
    expect(lignes[0]).toContain('Plus tard, Lily rejoignit Jonas.')
    expect(lignes[1]).toContain('Asher et Jonas rirent.')
    expect(lignes[2]).toContain('Il parla à Jonas hier.')
    expect(lignes).toHaveLength(3)
    expect(screen.getByRole('status')).toHaveTextContent('3 passages')
  })

  it('décocher la case cherche dans tout le livre, la phrase en cours comprise', async () => {
    const { user } = monter(5)
    await user.click(screen.getByRole('button', { name: 'Jonas' }))
    await user.click(screen.getByRole('checkbox', { name: /déjà entendu/i }))
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(4)
  })

  it('par défaut, la recherche ne porte que sur ce qui précède la position : case cochée, rien de la suite', async () => {
    const { user } = monter(4) // « Plus tard, Lily rejoignit Jonas. »
    expect(screen.getByRole('checkbox', { name: /déjà entendu/i })).toBeChecked()
    await user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), 'jonas, lily')
    const lignes = within(screen.getByRole('list')).getAllByRole('listitem').map((li) => li.textContent)
    expect(lignes).toHaveLength(3)
    expect(lignes.join(' ')).not.toContain('Plus tard')
    expect(lignes.join(' ')).not.toContain('Jonas dit non')
  })

  it('décocher la case prévient qu’on peut lire la suite de l’histoire', () => {
    monter(0)
    expect(screen.getByRole('checkbox', { name: /déjà entendu/i })).toHaveAccessibleDescription(/suite/i)
  })

  it('chaque résultat : « Aller là » (sans son) et « Écouter » (lit ce passage)', async () => {
    const { user, onChoisir, onEcouter } = monter(5)
    await user.click(screen.getByRole('button', { name: 'Asher' }))
    const premiere = within(screen.getAllByRole('listitem')[0])
    await user.click(premiere.getByRole('button', { name: /écouter/i }))
    expect(onEcouter).toHaveBeenCalledWith(3)
    await user.click(premiere.getByRole('button', { name: /aller/i }))
    expect(onChoisir).toHaveBeenCalledWith(3)
  })

  it('le bouton Écouter dit quel passage il lit', async () => {
    const { user } = monter(5)
    await user.click(screen.getByRole('button', { name: 'Asher' }))
    expect(screen.getAllByRole('button', { name: /écouter.*Lily vit Asher/i })).toHaveLength(1)
  })

  it('aucun passage avant la position : le dit et indique comment chercher dans la suite', async () => {
    const { user } = monter(0)
    await user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), 'Asher')
    expect(screen.getByRole('status')).toHaveTextContent(/aucun passage trouvé avant votre position/i)
    expect(screen.getByRole('status')).toHaveTextContent(/décochez/i)
  })

  it('case décochée : « aucun passage » ne parle plus de la position', async () => {
    const { user } = monter(0)
    await user.click(screen.getByRole('checkbox', { name: /déjà entendu/i }))
    await user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), 'zzzz zzzz')
    expect(screen.getByRole('status')).toHaveTextContent(/aucun passage trouvé\.?$/i)
    expect(screen.getByRole('status')).not.toHaveTextContent(/avant votre position/i)
  })

  it('l’aide explique les références multiples', () => {
    monter(0)
    expect(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i)).toHaveAccessibleDescription(/virgule/i)
  })

  it('trouve aussi un réglage par son nom ou par une idée, et l’ouvre', async () => {
    const { user, onReglage } = monter(0)
    await user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), 'trop petit')
    const groupe = screen.getByRole('group', { name: /réglages correspondants/i })
    await user.click(within(groupe).getByRole('button', { name: /taille du texte/i }))
    expect(onReglage).toHaveBeenCalledWith('reg-taille')
  })

  it('annonce le nombre de réglages et de passages', async () => {
    const { user } = monter(0)
    await user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), 'trop petit')
    expect(screen.getByRole('status')).toHaveTextContent(/1 réglage/)
    expect(screen.getByRole('status')).toHaveTextContent(/aucun passage trouvé/i)
  })

  it('pas de réglages proposés pour un nom de personnage', async () => {
    const { user } = monter(0)
    await user.type(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i), 'Jonas')
    expect(screen.queryByRole('group', { name: /réglages correspondants/i })).not.toBeInTheDocument()
  })

  it('l’aide explique la dictée par le micro du clavier', () => {
    monter(0)
    expect(screen.getByLabelText(/rechercher dans ce que j.ai déjà lu/i)).toHaveAccessibleDescription(/micro/i)
  })
})
