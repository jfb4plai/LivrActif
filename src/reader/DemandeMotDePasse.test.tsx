import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DemandeMotDePasse } from './DemandeMotDePasse'

function monter(props: Partial<React.ComponentProps<typeof DemandeMotDePasse>> = {}) {
  const onValider = vi.fn()
  const onAnnuler = vi.fn()
  render(<DemandeMotDePasse essai={1} onValider={onValider} onAnnuler={onAnnuler} {...props} />)
  return { onValider, onAnnuler, user: userEvent.setup() }
}

describe('DemandeMotDePasse', () => {
  it('est une boîte de dialogue nommée, avec champ, exemple et aide', () => {
    monter()
    expect(screen.getByRole('dialog', { name: 'Ce livre est protégé' })).toBeInTheDocument()
    const champ = screen.getByLabelText('Mot de passe du livre')
    expect(champ).toHaveAttribute('type', 'password')
    expect(champ).toHaveAttribute('placeholder', 'ex. : le mot de passe donné par votre enseignant')
    expect(champ).toHaveAccessibleDescription(/Votre enseignant ou votre famille vous l’a donné/)
    expect(champ).toHaveFocus()
  })

  it('« Ouvrir » reste désactivé tant que le champ est vide, puis transmet le mot de passe', async () => {
    const { onValider, user } = monter()
    expect(screen.getByRole('button', { name: 'Ouvrir' })).toBeDisabled()
    await user.type(screen.getByLabelText('Mot de passe du livre'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Ouvrir' }))
    expect(onValider).toHaveBeenCalledWith('secret123')
  })

  it('la touche Entrée valide', async () => {
    const { onValider, user } = monter()
    await user.type(screen.getByLabelText('Mot de passe du livre'), 'secret123{Enter}')
    expect(onValider).toHaveBeenCalledWith('secret123')
  })

  it('affiche l’erreur du dernier essai et le numéro d’essai', () => {
    monter({ essai: 2, erreur: 'Mot de passe incorrect. Réessayer.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Mot de passe incorrect. Réessayer.')
    expect(screen.getByText('Essai 2 sur 3')).toBeInTheDocument()
  })

  it('« Annuler » et la touche Échap ferment sans mot de passe', async () => {
    const { onAnnuler, user } = monter()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await user.keyboard('{Escape}')
    expect(onAnnuler).toHaveBeenCalledTimes(2)
  })

  it('l’aide dit que le mot de passe ne sert qu’à ouvrir le fichier', () => {
    monter()
    expect(screen.getByText(/Il ne sert qu’à ouvrir le fichier/)).toBeInTheDocument()
  })
})
