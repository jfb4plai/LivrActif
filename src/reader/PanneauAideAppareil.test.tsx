import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { PanneauAideAppareil } from './PanneauAideAppareil'

describe('PanneauAideAppareil', () => {
  it('affiche l’aide du système détecté, en étapes numérotées', () => {
    render(<PanneauAideAppareil systemeInitial="ios" onFermer={vi.fn()} />)
    const dialogue = screen.getByRole('dialog', { name: /aide de l.appareil/i })
    expect(within(dialogue).getByLabelText('Mon appareil')).toHaveValue('ios')
    expect(within(dialogue).getAllByRole('list')[0].tagName).toBe('OL')
    // La feuille de style du site retire les puces et les numéros : ils doivent être rétablis explicitement.
    expect((within(dialogue).getAllByRole('list')[0] as HTMLElement).style.listStyleType).toBe('decimal')
    expect(within(dialogue).getAllByText(/VoiceOver/).length).toBeGreaterThan(0)
  })

  it('on peut changer d’appareil à la main (détection imparfaite)', async () => {
    const user = userEvent.setup()
    render(<PanneauAideAppareil systemeInitial="ios" onFermer={vi.fn()} />)
    expect(screen.queryByText(/TalkBack/)).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Mon appareil'), 'android')
    expect(screen.getAllByText(/TalkBack/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Raccourci d’accessibilité/)).not.toBeInTheDocument()
  })

  it('sans indication, détecte le système (ici : autre) et propose les cinq appareils', () => {
    render(<PanneauAideAppareil onFermer={vi.fn()} />)
    const choix = screen.getByLabelText('Mon appareil')
    expect(within(choix).getAllByRole('option')).toHaveLength(5)
    expect(choix).toHaveValue('autre')
  })

  it('prévient que les noms de menus varient et n’ont pas été vérifiés sur tous les appareils', () => {
    render(<PanneauAideAppareil systemeInitial="android" onFermer={vi.fn()} />)
    expect(screen.getByText(/noms des menus peuvent changer/i)).toBeInTheDocument()
    expect(screen.getByText(/mot « Accessibilité »/)).toBeInTheDocument()
  })

  it('le champ a un texte d’aide relié, et Fermer ferme', async () => {
    const onFermer = vi.fn()
    render(<PanneauAideAppareil systemeInitial="ios" onFermer={onFermer} />)
    expect(screen.getByLabelText('Mon appareil')).toHaveAccessibleDescription(/.{25,}/)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onFermer).toHaveBeenCalled()
  })
})
