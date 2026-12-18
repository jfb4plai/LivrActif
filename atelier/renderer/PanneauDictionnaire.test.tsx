import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projet } from '../../src/core/assemblage'
import type { ApiAtelier } from './api'
import { FournisseurAtelier, useAtelier } from './contexte'
import { projetEssai } from './fixture-projet'
import { PanneauDictionnaire } from './PanneauDictionnaire'

let projet: Projet
let api: Omit<ApiAtelier, 'choisirFichier' | 'lireFichier' | 'sauverProjet'> & Record<'choisirFichier' | 'lireFichier' | 'sauverProjet', ReturnType<typeof vi.fn>>
const CSV = 'Firmin,Fermin,Fermaine\n"Savage, Sam",Sam Sauvage\n'
beforeEach(async () => {
  const p = await projetEssai()
  p.livre.chapitres[0].phrases[0].texte = 'Fermin dort.'
  p.livre.chapitres[0].phrases[1].texte = 'Fermaine rit.'
  p.livre.chapitres[1].phrases[0].texte = 'Fermin dit oui.'
  p.livre.chapitres[1].phrases[0].statut = 'relue'
  projet = p
  api = {
    choisirFichier: vi.fn(async () => '/docs/dico.csv'),
    lireFichier: vi.fn(async () => new TextEncoder().encode(CSV)),
    sauverProjet: vi.fn(async () => {}),
  } as never
})

function Sonde() {
  const { projet: p } = useAtelier()
  return <p data-testid="textes">{p!.livre.chapitres.flatMap((c) => c.phrases).slice(0, 4).map((x) => `${x.texte}[${x.statut}]`).join(' | ')}</p>
}
function monter() {
  render(<FournisseurAtelier api={api as unknown as ApiAtelier} initial={{ projet, dossier: '/p' }}><PanneauDictionnaire onFermer={() => {}} /><Sonde /></FournisseurAtelier>)
  return userEvent.setup()
}

describe('PanneauDictionnaire', () => {
  it('le champ du fichier a label, exemple et aide', () => {
    monter()
    const champ = screen.getByLabelText('Fichier du dictionnaire')
    expect(champ).toHaveAttribute('placeholder', expect.stringMatching(/^ex\. :.*\.csv/))
    expect(champ).toHaveAccessibleDescription(/Firmin,Fermin,Fermaine/)
  })

  it('charge un CSV, montre les entrées et ce qu’il modifierait, sans rien appliquer', async () => {
    const user = monter()
    await user.click(screen.getByRole('button', { name: /Choisir le fichier/ }))
    expect(api.choisirFichier).toHaveBeenCalledWith(expect.any(String), ['csv', 'txt'])
    expect(await screen.findByText(/Firmin ← Fermin, Fermaine/)).toBeInTheDocument()
    expect(screen.getByText(/Savage, Sam ← Sam Sauvage/)).toBeInTheDocument()
    expect(screen.getByText(/2 phrases non relues seraient modifiées/)).toBeInTheDocument()
    expect(screen.getByText(/1 phrase relue sera laissée telle quelle/)).toBeInTheDocument()
    expect(api.sauverProjet).not.toHaveBeenCalled()
  })

  it('applique aux phrases non relues seulement, sans changer les statuts, et sauve', async () => {
    const user = monter()
    await user.click(screen.getByRole('button', { name: /Choisir le fichier/ }))
    await user.click(await screen.findByRole('button', { name: /Appliquer aux phrases non relues/ }))
    expect(screen.getByTestId('textes')).toHaveTextContent('Firmin dort.[a_relire] | Firmin rit.[a_relire] | Fermin dit oui.[relue]')
    expect(api.sauverProjet).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/2 phrases modifiées/)).toBeInTheDocument()
  })

  it('un fichier sans entrée le dit', async () => {
    api.lireFichier.mockResolvedValue(new TextEncoder().encode('\n  \n'))
    const user = monter()
    await user.click(screen.getByRole('button', { name: /Choisir le fichier/ }))
    expect(await screen.findByText(/aucune entrée/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Appliquer/ })).not.toBeInTheDocument()
  })

  it('annuler le choix du fichier ne change rien', async () => {
    api.choisirFichier.mockResolvedValue(null)
    const user = monter()
    await user.click(screen.getByRole('button', { name: /Choisir le fichier/ }))
    expect(api.lireFichier).not.toHaveBeenCalled()
  })
})
