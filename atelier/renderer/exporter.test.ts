// @vitest-environment node
import 'fake-indexeddb/auto'
import { DOMParser as DOMParserNode } from 'linkedom'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { dechiffrer, estConteneurChiffre } from '../../src/core/conteneur'
import { validerLivre } from '../../src/core/format'
import { lireZipLivre } from '../../src/reader/import-zip'
import { exporterLivre, nomDeFichier } from './exporter'
import { projetEssai } from './fixture-projet'

// Environnement Node (WebCrypto réel) : pas de DOMParser natif, on prend celui de linkedom comme la commande daisy-vers-livre.
beforeAll(() => vi.stubGlobal('DOMParser', DOMParserNode))
const octets = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
const lireAudio = vi.fn(async (nom: string) => new Uint8Array(20).fill(nom === 'a000001.mp3' ? 1 : 2))

describe('exporterLivre', () => {
  it('rend un zip que le lecteur accepte, avec le destinataire inscrit', async () => {
    const projet = await projetEssai()
    const blob = await exporterLivre({ projet, lireAudio, destinataire: 'E07' })
    const { livre, audios } = await lireZipLivre(blob)
    expect(() => validerLivre(livre)).not.toThrow()
    expect(livre.destinataire).toBe('E07')
    expect(livre.source.type).toBe('daisy-audio')
    expect(audios).toHaveLength(2)
    expect(new Uint8Array(await audios[0].arrayBuffer())[0]).toBe(1)
    expect(new Uint8Array(await audios[1].arrayBuffer())[0]).toBe(2)
    expect(lireAudio).toHaveBeenCalledWith('a000001.mp3')
  })

  it('les statuts sont exportés tels quels : le lecteur saura quelles phrases sont à relire', async () => {
    const projet = await projetEssai()
    projet.livre.chapitres[0].phrases[0].statut = 'relue'
    const { livre } = await lireZipLivre(await exporterLivre({ projet, lireAudio }))
    expect(livre.chapitres[0].phrases.map((p) => p.statut)).toEqual(['relue', 'a_relire'])
  })

  it('avec un mot de passe : conteneur chiffré, lisible après déchiffrement', async () => {
    const projet = await projetEssai()
    const blob = await exporterLivre({ projet, lireAudio, destinataire: 'E07', motDePasse: 'un mot de passe' })
    expect(estConteneurChiffre((await octets(blob)).subarray(0, 8))).toBe(true)
    const { livre } = await lireZipLivre(await dechiffrer(blob, 'un mot de passe'))
    expect(livre.destinataire).toBe('E07')
  }, 60_000)

  it('signale la progression par fichier audio', async () => {
    const projet = await projetEssai()
    const prog = vi.fn()
    await exporterLivre({ projet, lireAudio, progression: prog })
    expect(prog.mock.calls).toEqual([[1, 2], [2, 2]])
  })

  it('un fichier audio illisible fait échouer l’export avec son nom', async () => {
    const projet = await projetEssai()
    await expect(exporterLivre({ projet, lireAudio: async () => { throw new Error('absent') } })).rejects.toThrow(/a000001\.mp3/)
  })

  it('ne modifie pas le projet', async () => {
    const projet = await projetEssai()
    const avant = JSON.stringify(projet)
    await exporterLivre({ projet, lireAudio, destinataire: 'E07' })
    expect(JSON.stringify(projet)).toBe(avant)
  })
})

describe('nomDeFichier', () => {
  it('titre court et code, sans accent ni espace', () => {
    expect(nomDeFichier('Firmin - Autobiographie d’un grignoteur de livre', 'E07')).toBe('firmin-E07.zip')
    expect(nomDeFichier('Éléphant à Liège : le retour', 'é 7/x')).toBe('elephant-a-liege-e-7-x.zip')
    expect(nomDeFichier('Mini audio', 'E07')).toBe('mini-audio-E07.zip')
  })
  it('un titre très long est raccourci à une longueur raisonnable', () => {
    expect(nomDeFichier('a'.repeat(100), 'E07').length).toBeLessThanOrEqual(40)
  })
  it('sans code : le titre seul', () => {
    expect(nomDeFichier('Mini audio', '')).toBe('mini-audio.zip')
  })
})
