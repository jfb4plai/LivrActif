import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projet } from '../../src/core/assemblage'
import type { ApiAtelier } from './api'
import { FournisseurAtelier, useAtelier } from './contexte'
import { corriger } from './etat-relecture'
import { projetEssai } from './fixture-projet'
import { PanneauRemplacer } from './PanneauRemplacer'

let projet: Projet
let api: ApiAtelier & { sauverProjet: ReturnType<typeof vi.fn> }
beforeEach(async () => {
  const p = await projetEssai()
  // Phrases sur lesquelles on remplace : « Fermin » (entier), « Ferminal » (mot plus long), une phrase déjà relue.
  p.livre.chapitres[0].phrases[0].texte = 'Fermin dort.'
  p.livre.chapitres[0].phrases[1].texte = 'Ferminal dort.'
  p.livre.chapitres[1].phrases[0].texte = 'Dit Fermin. Fermin rit.'
  p.livre.chapitres[1].phrases[1].texte = 'fermin pleure.'
  p.livre.chapitres[1].phrases[1].statut = 'relue'
  projet = p
  api = { sauverProjet: vi.fn(async () => {}) } as never
})

function Sonde() {
  const { projet: p, changerProjet } = useAtelier()
  const textes = p!.livre.chapitres.flatMap((c) => c.phrases).slice(0, 5).map((x) => x.texte).join(' | ')
  return <><p data-testid="textes">{textes}</p><button onClick={() => changerProjet(corriger(p!, 'c1-0002', 'Autre.'))}>corriger ailleurs</button></>
}
function monter() {
  render(<FournisseurAtelier api={api} initial={{ projet, dossier: '/p' }}><PanneauRemplacer onFermer={() => {}} /><Sonde /></FournisseurAtelier>)
  return userEvent.setup()
}
const ancien = () => screen.getByLabelText('Mot ou expression à remplacer')
const nouveau = () => screen.getByLabelText('Remplacer par')

describe('PanneauRemplacer', () => {
  it('chaque champ a un exemple et une aide, et le mot entier est coché par défaut', () => {
    monter()
    expect(ancien()).toHaveAttribute('placeholder', 'ex. : Fermin')
    expect(nouveau()).toHaveAttribute('placeholder', 'ex. : Firmin')
    expect(ancien()).toHaveAccessibleDescription(/.{25,}/)
    expect(nouveau()).toHaveAccessibleDescription(/.{25,}/)
    expect(screen.getByLabelText('Mot entier')).toBeChecked()
    expect(screen.getByText(/Seuls les mots entiers sont remplacés/)).toBeInTheDocument()
  })

  it('affiche le nombre de phrases touchées avant d’appliquer, avec un aperçu, sans rien modifier', async () => {
    const user = monter()
    await user.type(ancien(), 'Fermin')
    await user.type(nouveau(), 'Firmin')
    expect(screen.getByText(/3 phrases seront modifiées/)).toBeInTheDocument()
    expect(screen.getByText(/dont 1 déjà relue/)).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Aperçu' })).getByText(/Dit Fermin\. Fermin rit\./)).toBeInTheDocument()
    expect(screen.getByTestId('textes')).toHaveTextContent('Fermin dort.')
    expect(api.sauverProjet).not.toHaveBeenCalled()
  })

  it('applique, sauve, laisse le statut et le mot plus long ; puis propose d’annuler', async () => {
    const user = monter()
    await user.type(ancien(), 'Fermin')
    await user.type(nouveau(), 'Firmin')
    await user.click(screen.getByRole('button', { name: /^Remplacer partout/ }))
    expect(screen.getByTestId('textes')).toHaveTextContent('Firmin dort. | Ferminal dort. | Dit Firmin. Firmin rit. | Firmin pleure.')
    expect(screen.getByText(/3 phrases modifiées/)).toBeInTheDocument()
    expect(api.sauverProjet).toHaveBeenCalledTimes(1)
    expect(api.sauverProjet.mock.calls[0][1].livre.chapitres[1].phrases[1].statut).toBe('relue')
    await user.click(screen.getByRole('button', { name: 'Annuler ce remplacement' }))
    expect(screen.getByTestId('textes')).toHaveTextContent('Fermin dort. | Ferminal dort. | Dit Fermin. Fermin rit. | fermin pleure.')
    expect(api.sauverProjet).toHaveBeenCalledTimes(2)
  })

  it('l’annulation disparaît dès qu’une correction est faite ailleurs', async () => {
    const user = monter()
    await user.type(ancien(), 'Fermin')
    await user.type(nouveau(), 'Firmin')
    await user.click(screen.getByRole('button', { name: /^Remplacer partout/ }))
    expect(screen.getByRole('button', { name: 'Annuler ce remplacement' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'corriger ailleurs' }))
    expect(screen.queryByRole('button', { name: 'Annuler ce remplacement' })).not.toBeInTheDocument()
  })

  it('un remplacement qui ne touche aucune phrase le dit et ne propose pas d’appliquer', async () => {
    const user = monter()
    await user.type(ancien(), 'Introuvable')
    await user.type(nouveau(), 'x')
    expect(screen.getByText(/Aucune phrase ne correspond/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Remplacer partout/ })).toBeDisabled()
  })

  it('décocher « Mot entier » touche aussi l’intérieur des mots', async () => {
    const user = monter()
    await user.type(ancien(), 'Fermin')
    await user.type(nouveau(), 'Firmin')
    await user.click(screen.getByLabelText('Mot entier'))
    expect(screen.getByText(/4 phrases seront modifiées/)).toBeInTheDocument()
  })

  it('les caractères spéciaux sont pris tels quels', async () => {
    const user = monter()
    await user.type(ancien(), '.*')
    await user.type(nouveau(), 'x')
    expect(screen.getByText(/Aucune phrase ne correspond/)).toBeInTheDocument()
  })
})
