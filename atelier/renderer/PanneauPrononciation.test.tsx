import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ProjetEpub } from '../../src/core/assemblage'
import { projetEpubEssai, TROIS_CHAPITRES } from './fixture-epub'
import { PanneauPrononciation } from './PanneauPrononciation'

function monter(initial: ProjetEpub, ecouter = vi.fn(async () => {})) {
  const vus: ProjetEpub[] = []
  function Hote() {
    const [p, setP] = useState(initial)
    return <PanneauPrononciation projet={p} ecouter={ecouter} onChange={(n) => { vus.push(n); setP(n) }} />
  }
  render(<Hote />)
  return { user: userEvent.setup(), vus, ecouter }
}
const ligne = (mot: string) => screen.getByRole('listitem', { name: `Mot à vérifier : ${mot}` })

describe('PanneauPrononciation', () => {
  it('liste les mots à vérifier triés par occurrences, avec nature et nombre', () => {
    monter(projetEpubEssai(TROIS_CHAPITRES, true))
    const lignes = within(screen.getByRole('list', { name: 'Mots à vérifier' })).getAllByRole('listitem')
    expect(lignes[0]).toHaveAccessibleName('Mot à vérifier : XIV')
    expect(lignes[0]).toHaveTextContent('2 occurrences')
    expect(lignes[0]).toHaveTextContent(/chiffre romain/i)
    expect(screen.getByRole('listitem', { name: 'Mot à vérifier : XIVe' })).toBeInTheDocument()
  })

  it('le champ « Se dit » a label, exemple et aide', () => {
    monter(projetEpubEssai(TROIS_CHAPITRES, true))
    const champ = within(ligne('XIV')).getByLabelText(/^Se dit/)
    expect(champ).toHaveAttribute('placeholder', expect.stringContaining('quatorzième'))
    expect(champ).toHaveAccessibleDescription('Ne change que la voix, pas le texte affiché.')
  })

  it('« Écouter » appelle ecouter avec le mot', async () => {
    const { user, ecouter } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
    await user.click(within(ligne('XIV')).getByRole('button', { name: /Écouter/ }))
    expect(ecouter).toHaveBeenCalledWith('XIV')
  })

  it('« Écouter » fait entendre ce qui vient d’être saisi dans « Se dit », pas l’entrée enregistrée', async () => {
    const p = { ...projetEpubEssai(TROIS_CHAPITRES, true), prononciation: [{ ecrit: 'XIV', dit: 'quatorze' }] }
    const { user, ecouter } = monter(p)
    const champ = within(ligne('XIV')).getByLabelText(/^Se dit/)
    await user.clear(champ)
    await user.type(champ, '  quatorzième ')
    await user.click(within(ligne('XIV')).getByRole('button', { name: /Écouter/ }))
    expect(ecouter).toHaveBeenCalledTimes(1)
    expect(ecouter).toHaveBeenCalledWith('quatorzième')
  })

  it('« Écouter » avec un champ vidé retombe sur le mot lui-même', async () => {
    const { user, ecouter } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
    await user.click(within(ligne('XIVe')).getByRole('button', { name: /Écouter/ }))
    expect(ecouter).toHaveBeenCalledWith('XIVe')
  })

  it('une erreur de Piper à l’écoute s’affiche dans le panneau', async () => {
    const { user } = monter(projetEpubEssai(TROIS_CHAPITRES, true), vi.fn(async () => { throw new Error('Piper a échoué : modèle illisible.') }))
    await user.click(within(ligne('XIV')).getByRole('button', { name: /Écouter/ }))
    const alerte = await within(screen.getByRole('region', { name: 'Prononciation' })).findByRole('alert')
    expect(alerte).toHaveTextContent('Piper a échoué : modèle illisible.')
  })

  it('valider ajoute l’entrée et périme seulement les chapitres 1 et 3, sans toucher au texte', async () => {
    const p = projetEpubEssai(TROIS_CHAPITRES, true)
    const { user, vus } = monter(p)
    await user.type(within(ligne('XIV')).getByLabelText(/^Se dit/), 'quatorze')
    await user.click(within(ligne('XIV')).getByRole('button', { name: 'Valider' }))
    expect(vus).toHaveLength(1)
    expect(vus[0].prononciation).toEqual([{ ecrit: 'XIV', dit: 'quatorze' }])
    expect(vus[0].voixAJour).toEqual({ c1: false, c2: true, c3: false })
    expect(vus[0].livre).toBe(p.livre)
    expect(p.prononciation).toEqual([])
  })

  it('revalider un mot déjà présent remplace l’entrée', async () => {
    const p = { ...projetEpubEssai(TROIS_CHAPITRES, true), prononciation: [{ ecrit: 'XIV', dit: 'x' }] }
    const { user, vus } = monter(p)
    const champ = within(ligne('XIV')).getByLabelText(/^Se dit/)
    expect(champ).toHaveValue('x')
    await user.clear(champ)
    await user.type(champ, 'quatorze')
    await user.click(within(ligne('XIV')).getByRole('button', { name: 'Valider' }))
    expect(vus[0].prononciation).toEqual([{ ecrit: 'XIV', dit: 'quatorze' }])
    expect(vus[0].voixAJour).toEqual({ c1: false, c2: true, c3: false })
  })

  it('vide le brouillon après Valider et après Retirer', async () => {
    const { user } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
    await user.type(within(ligne('XIV')).getByLabelText(/^Se dit/), 'quatorze')
    await user.click(within(ligne('XIV')).getByRole('button', { name: 'Valider' }))
    await user.click(within(screen.getByRole('listitem', { name: 'Entrée : XIV' })).getByRole('button', { name: /Retirer/ }))
    expect(within(ligne('XIV')).getByLabelText(/^Se dit/)).toHaveValue('')
  })

  it('refuse un « Se dit » vide', async () => {
    const { user, vus } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
    expect(within(ligne('XIV')).getByRole('button', { name: 'Valider' })).toBeDisabled()
    expect(vus).toHaveLength(0)
    void user
  })

  it('« Retirer » supprime l’entrée et périme les chapitres qui contiennent le mot', async () => {
    const p = { ...projetEpubEssai(TROIS_CHAPITRES, true), prononciation: [{ ecrit: 'XIV', dit: 'quatorze' }] }
    const { user, vus } = monter(p)
    await user.click(within(screen.getByRole('listitem', { name: 'Entrée : XIV' })).getByRole('button', { name: /Retirer/ }))
    expect(vus[0].prononciation).toEqual([])
    expect(vus[0].voixAJour).toEqual({ c1: false, c2: true, c3: false })
  })

  it('pagine par 50 : 120 mots distincts', async () => {
    const mots = Array.from({ length: 120 }, (_, i) => String(i + 1))
    const { user } = monter(projetEpubEssai([[mots.map((m) => `Il y a ${m} chats.`).join(' ')], mots.map((m) => `Il y a ${m} chats.`)], true))
    const liste = () => within(screen.getByRole('list', { name: 'Mots à vérifier' })).getAllByRole('listitem')
    expect(liste()).toHaveLength(50)
    expect(screen.getByText(/Page 1 sur 3/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Précédent' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(screen.getByText(/Page 2 sur 3/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(liste()).toHaveLength(20)
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Précédent' }))
    expect(liste()).toHaveLength(50)
  })

  describe('import CSV', () => {
    const fichier = (contenu: string, nom = 'prononciation.csv') => new File([contenu], nom, { type: 'text/csv' })

    it('importe, fusionne par écrit, compte et périme les chapitres touchés', async () => {
      const p = { ...projetEpubEssai(TROIS_CHAPITRES, true), prononciation: [{ ecrit: 'IV', dit: 'quatre' }, { ecrit: 'XIVe', dit: 'quatorzième' }] }
      const { user, vus } = monter(p)
      const champ = screen.getByLabelText('Importer un CSV')
      expect(champ).toHaveAttribute('accept', '.csv,.txt')
      expect(champ).toHaveAccessibleDescription(/écrit;dit/)
      await user.upload(champ, fichier('ecrit;dit\nXIV;quatorze\nIV;quatre\nXIVe;quatorzième\n'))
      expect(await screen.findByText('3 entrées importées.')).toBeInTheDocument()
      // IV et XIVe inchangés, XIV nouveau
      expect(vus[0].prononciation).toEqual([{ ecrit: 'IV', dit: 'quatre' }, { ecrit: 'XIVe', dit: 'quatorzième' }, { ecrit: 'XIV', dit: 'quatorze' }])
      expect(vus[0].voixAJour).toEqual({ c1: false, c2: true, c3: false })
    })

    it('une entrée modifiée périme le chapitre, une identique non', async () => {
      const p = { ...projetEpubEssai(TROIS_CHAPITRES, true), prononciation: [{ ecrit: 'IV', dit: 'quatre' }] }
      const { user, vus } = monter(p)
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier('IV;quatre\n'))
      expect(await screen.findByText('1 entrée importée.')).toBeInTheDocument()
      expect(vus[0].voixAJour).toEqual({ c1: true, c2: true, c3: true })
    })

    it('ignore les lignes sans prononciation et le dit', async () => {
      const { user, vus } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier('XIV;quatorze\nUne phrase collée sans point-virgule\nIV;\n'))
      expect(await screen.findByText(/1 entrée importée/)).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('2 lignes ignorées : pas de prononciation après le point-virgule')
      expect(vus[0].prononciation).toEqual([{ ecrit: 'XIV', dit: 'quatorze' }])
    })

    it('rien de valide : erreur, projet inchangé', async () => {
      const { user, vus } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier('du texte\nencore du texte\n'))
      expect(await screen.findByRole('alert')).toHaveTextContent(/Aucune entrée/)
      expect(vus).toHaveLength(0)
    })

    it('refuse un fichier de plus de 200 Ko', async () => {
      const { user, vus } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier('XIV;' + 'a'.repeat(205 * 1024)))
      expect(await screen.findByRole('alert')).toHaveTextContent(/200 Ko/)
      expect(vus).toHaveLength(0)
    })

    it('refuse plus de 2 000 entrées', async () => {
      const { user, vus } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
      const csv = Array.from({ length: 2001 }, (_, i) => `m${i};d${i}`).join('\n')
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier(csv))
      expect(await screen.findByRole('alert')).toHaveTextContent(/2 000 entrées/)
      expect(vus).toHaveLength(0)
    })

    it('vide le brouillon d’un mot importé', async () => {
      const { user } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
      await user.type(within(ligne('XIV')).getByLabelText(/^Se dit/), 'brouillon')
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier('XIV;quatorze\n'))
      await screen.findByText(/1 entrée importée/)
      expect(within(ligne('XIV')).getByLabelText(/^Se dit/)).toHaveValue('quatorze')
    })

    it('un fichier sans entrée donne une erreur en français', async () => {
      const { user, vus } = monter(projetEpubEssai(TROIS_CHAPITRES, true))
      await user.upload(screen.getByLabelText('Importer un CSV'), fichier('\n\n'))
      expect(await screen.findByRole('alert')).toHaveTextContent(/Aucune entrée/)
      expect(vus).toHaveLength(0)
    })
  })
})
