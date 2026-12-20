import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { useState } from 'react'
import { waitFor } from '@testing-library/react'
import { Bibliotheque } from './bibliotheque'
import { Fournisseur, useContexte } from './contexte'
import { PanneauReglages } from './PanneauReglages'
import { LIMITES, REGLAGES_DEFAUT, type Reglages } from './reglages'
import { EcranLecture } from './EcranLecture'
import type { LecteurAudio } from './lecteur-audio'
import type { Livre } from '../core/format'

function Hote({ depart = REGLAGES_DEFAUT, onChange = vi.fn() }: { depart?: Reglages; onChange?: (r: Reglages) => void }) {
  const [r, setR] = useState(depart)
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOuvert(true)}>Réglages</button>
      {ouvert && <PanneauReglages reglages={r} onChange={(n) => { setR(n); onChange(n) }} onFermer={() => setOuvert(false)} />}
    </>
  )
}

async function ouvrir(props: Parameters<typeof Hote>[0] = {}) {
  const user = userEvent.setup()
  render(<Hote {...props} />)
  await user.click(screen.getByRole('button', { name: 'Réglages' }))
  return user
}

describe('PanneauReglages', () => {
  it('un contrôle par réglage avec un label et un texte d’aide relié', async () => {
    await ouvrir()
    for (const nom of ['Police', 'Taille du texte', 'Espace entre les lignes', 'Couleur de fond', 'Couleur de la phrase lue', 'Espace entre les lettres', 'Espace entre les mots', 'Défilement du texte', 'Position de la phrase lue', 'Une phrase à la fois']) {
      const c = screen.getByLabelText(nom)
      expect(c).toHaveAccessibleDescription(/.{25,}/)
    }
  })

  it('la couleur de la phrase lue : cinq choix, onChange, aperçu et aide qui parle de contraste', async () => {
    const onChange = vi.fn()
    await ouvrir({ onChange })
    const choix = screen.getByLabelText('Couleur de la phrase lue')
    expect(within(choix).getAllByRole('option')).toHaveLength(6)
    expect(choix).toHaveAccessibleDescription(/contraste|lisible/i)
    expect((choix as HTMLSelectElement).value).toBe('ambre')
    fireEvent.change(choix, { target: { value: 'bleu' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ phrase: 'bleu' }))
    const exemple = document.querySelector('[data-apercu-phrase]') as HTMLElement
    expect(exemple).not.toBeNull()
    expect(exemple.style.background).toMatch(/#bfdbfe|rgb\(191, 219, 254\)/i)
  })

  it('confort visuel : espacements, défilement, position, une phrase à la fois', async () => {
    const onChange = vi.fn()
    await ouvrir({ onChange })
    fireEvent.change(screen.getByLabelText('Espace entre les lettres'), { target: { value: '0.12' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ espLettres: 0.12 }))
    fireEvent.change(screen.getByLabelText('Espace entre les mots'), { target: { value: '0.3' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ espMots: 0.3 }))
    fireEvent.change(screen.getByLabelText('Défilement du texte'), { target: { value: 'page' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ defilement: 'page' }))
    fireEvent.change(screen.getByLabelText('Position de la phrase lue'), { target: { value: 'haut' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ ancrage: 'haut' }))
    await userEvent.setup().click(screen.getByLabelText('Une phrase à la fois'))
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ unePhrase: true }))
    expect(screen.getByLabelText('Défilement du texte')).toHaveAccessibleDescription(/page|fixe|bouge/i)
  })

  it('l’aperçu montre les espacements choisis', async () => {
    await ouvrir({ depart: { ...REGLAGES_DEFAUT, espLettres: 0.1, espMots: 0.3 } })
    const apercu = document.querySelector('[data-apercu]') as HTMLElement
    expect(apercu.style.letterSpacing).toBe('0.1em')
    expect(apercu.style.wordSpacing).toBe('0.3em')
  })

  it('la taille appelle onChange avec une valeur dans les bornes et sur le pas', async () => {
    const onChange = vi.fn()
    await ouvrir({ onChange })
    const taille = screen.getByLabelText('Taille du texte')
    fireEvent.change(taille, { target: { value: '99' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ taille: LIMITES.taille.max }))
    fireEvent.change(taille, { target: { value: '4' } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ taille: LIMITES.taille.min }))
    fireEvent.change(taille, { target: { value: '27' } })
    const t = onChange.mock.lastCall![0].taille as number
    expect(t % LIMITES.taille.pas).toBe(0)
    expect(t).toBeGreaterThanOrEqual(26)
    expect(t).toBeLessThanOrEqual(28)
  })

  it('l’interligne est arrondi au pas sans erreur de virgule flottante', async () => {
    const onChange = vi.fn()
    await ouvrir({ onChange })
    fireEvent.change(screen.getByLabelText('Espace entre les lignes'), { target: { value: '1.83' } })
    expect(onChange.mock.lastCall![0].interligne).toBe(1.8)
  })

  it('la valeur de chaque curseur est lisible à côté', async () => {
    await ouvrir()
    expect(screen.getByText('20 px')).toBeInTheDocument()
    expect(screen.getByText('1,6')).toBeInTheDocument()
  })

  it('changer la police affiche un aperçu avec cette police', async () => {
    const user = await ouvrir()
    await user.selectOptions(screen.getByLabelText('Police'), 'lexend')
    expect(screen.getByText(/aperçu/i).closest('[data-apercu]')).toHaveStyle({ fontFamily: '"Lexend", system-ui, sans-serif' })
  })

  it('la liste des polices ne promet pas de bénéfice et reste honnête', async () => {
    await ouvrir()
    expect(screen.getByLabelText('Police')).toHaveAccessibleDescription(/aucune police/i)
  })

  it('Échap ferme le panneau et rend le focus au bouton Réglages', async () => {
    const user = await ouvrir()
    expect(screen.getByRole('dialog', { name: /réglages de lecture/i })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réglages' })).toHaveFocus()
  })

  it('le bouton Fermer ferme aussi le panneau', async () => {
    const user = await ouvrir()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('« Rétablir les réglages d’origine » remet les valeurs par défaut', async () => {
    const onChange = vi.fn()
    const user = await ouvrir({ depart: { police: 'lexend', taille: 34, interligne: 2.2, fond: 'sombre', phrase: 'rose', espLettres: 0.1, espMots: 0.2, defilement: 'page', ancrage: 'bas', unePhrase: true, vitesse: 0.8 }, onChange })
    await user.click(screen.getByRole('button', { name: /rétablir les réglages d.origine/i }))
    expect(onChange).toHaveBeenLastCalledWith({ ...REGLAGES_DEFAUT, vitesse: 0.8 })
  })
})

describe('réglages dans l’écran de lecture', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('les changements s’appliquent immédiatement au texte (variables CSS sur la racine)', async () => {
    // Node 26 expose un localStorage expérimental inutilisable qui masque celui de jsdom : on injecte un stockage simple.
    const donnees = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => donnees.get(k) ?? null, setItem: (k: string, v: string) => void donnees.set(k, v) })
    const bib = await Bibliotheque.ouvrir('reg-integ')
    const l: Livre = {
      format: 1, id: 'R1', titre: 'Livre R', auteur: '', langue: 'fr', source: { type: 'daisy-texte' }, audios: ['audio/a.mp3'],
      chapitres: [{ id: 'c1', titre: 'C1', phrases: [{ id: 'p1', texte: 'Texte.', type: 'texte', para: 1, audio: 0, debut: 0, fin: 1, statut: 'source' }] }],
    }
    await bib.enregistrer(l, [new Blob([new Uint8Array(1)])])
    const faux = { charger: vi.fn(), onPhrase: vi.fn(), onEtat: vi.fn(), fixerVitesse: vi.fn(), lire: vi.fn(), pause: vi.fn(), suivante: vi.fn(), precedente: vi.fn() }
    function Sonde() { const { reglages } = useContexte(); return <output data-testid="taille">{reglages.taille}</output> }
    render(
      <Fournisseur bib={bib} creerLecteur={() => faux as unknown as LecteurAudio}>
        <EcranLecture livreId="R1" onRetour={() => undefined} />
        <Sonde />
      </Fournisseur>,
    )
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Livre R' })
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Réglages' }))
    fireEvent.change(screen.getByLabelText('Taille du texte'), { target: { value: '30' } })
    expect(document.documentElement.style.getPropertyValue('--lecture-taille')).toBe('30px')
    expect(screen.getByTestId('taille')).toHaveTextContent('30')
    await user.selectOptions(screen.getByLabelText('Couleur de fond'), 'sombre')
    expect(document.documentElement.style.getPropertyValue('--lecture-fond')).toBe('#1a1814')
    expect(JSON.parse(donnees.get('livractif.reglages') ?? 'null')).toMatchObject({ taille: 30, fond: 'sombre' })
  })

  it('s’ouvre sur le réglage demandé : le focus y va', async () => {
    render(<PanneauReglages reglages={REGLAGES_DEFAUT} onChange={vi.fn()} onFermer={vi.fn()} cible="reg-defilement" />)
    await waitFor(() => expect(document.activeElement?.id).toBe('reg-defilement'))
  })

  it('un bouton mène à l’aide de l’appareil', async () => {
    const onAide = vi.fn()
    render(<PanneauReglages reglages={REGLAGES_DEFAUT} onChange={vi.fn()} onFermer={vi.fn()} onAide={onAide} />)
    await userEvent.setup().click(screen.getByRole('button', { name: /aide de l.appareil/i }))
    expect(onAide).toHaveBeenCalled()
  })
})
