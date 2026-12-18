import { describe, expect, it, vi } from 'vitest'
import { assemblerLivre } from '../../src/core/assemblage'
import { lireDaisyAudio } from '../../src/core/daisy-audio'
import { fichiersMiniAudio, sourceDe } from '../../src/core/__fixtures__/mini-daisy-audio'
import type { Resultat } from '../../src/core/transcription'
import type { ApiAtelier } from './api'
import { fusionnerProjet, lancerPasse } from './transcrire'

const daisy = () => lireDaisyAudio(sourceDe(fichiersMiniAudio()))
const pk = (id: string, texte: string): Resultat => ({ id, moteur: 'parakeet', texte })
const wh = (id: string, texte: string): Resultat => ({ id, moteur: 'whisper', texte })

describe('fusionnerProjet', () => {
  it('garde les corrections et les phrases relues, complète les phrases encore vides, recalcule les signaux', async () => {
    const d = await daisy()
    const ancien = assemblerLivre(d, [pk('c1-0001', 'Brut un.'), pk('c1-0002', 'Brut deux.')])
    ancien.livre.chapitres[0].phrases[0] = { ...ancien.livre.chapitres[0].phrases[0], texte: 'Corrigé un.', statut: 'relue' }
    ancien.livre.chapitres[0].phrases[1] = { ...ancien.livre.chapitres[0].phrases[1], texte: 'Remplacé deux.' }
    const nouveau = assemblerLivre(d, [pk('c1-0001', 'Brut un.'), pk('c1-0002', 'Brut deux.'), pk('c2-0001', 'Nouveau.'), wh('c1-0002', 'Tout autre texte')])
    const f = fusionnerProjet(ancien, nouveau)
    const ph = f.livre.chapitres.flatMap((c) => c.phrases)
    expect(ph.find((p) => p.id === 'c1-0001')).toMatchObject({ texte: 'Corrigé un.', statut: 'relue' })
    expect(ph.find((p) => p.id === 'c1-0002')).toMatchObject({ texte: 'Remplacé deux.', statut: 'a_relire' })
    expect(ph.find((p) => p.id === 'c2-0001')?.texte).toBe('Nouveau.')
    expect(f.signaux['c1-0002']).toContain('divergence')
    expect(f.alternatives['c1-0002'].whisper).toBe('Tout autre texte')
  })
  it('garde le dossier source', async () => {
    const d = await daisy()
    const f = fusionnerProjet({ ...assemblerLivre(d, []), dossierSource: '/x' }, assemblerLivre(d, []))
    expect(f.dossierSource).toBe('/x')
  })
})

describe('lancerPasse', () => {
  it('transcrit, puis réassemble et sauve le projet', async () => {
    const d = await daisy()
    const projet = { ...assemblerLivre(d, []), dossierSource: '/src' }
    const journal: Resultat[] = []
    const api = {
      lireFichier: vi.fn(async () => new Uint8Array([1])),
      ecrireWav: vi.fn(async () => '/tmp/c.wav'),
      transcrire: vi.fn(async () => 'Une phrase.'),
      journal: () => ({ lire: async () => [...journal], ajouter: async (r: Resultat) => void journal.push(r) }),
      sauverProjet: vi.fn(async () => {}),
    } as unknown as ApiAtelier
    const decoder = async () => ({ echantillons: new Float32Array(16000 * 20), frequence: 16000 })
    const prog = vi.fn()
    const r = await lancerPasse('parakeet', projet, '/p', api, { decoder, progression: prog })
    expect(r.resultat).toMatchObject({ faits: 7, erreurs: 0, interrompu: false })
    expect(api.lireFichier).toHaveBeenCalledWith('/src/a000001.mp3')
    expect(prog).toHaveBeenCalledTimes(7)
    expect(r.projet.livre.chapitres[0].phrases[0].texte).toBe('Une phrase.')
    expect(r.projet.dossierSource).toBe('/src')
    expect(api.sauverProjet).toHaveBeenCalledWith('/p', r.projet)
  })
})
