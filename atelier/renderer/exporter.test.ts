// @vitest-environment node
import 'fake-indexeddb/auto'
// @ts-expect-error jsdom (dépendance de test de la racine) n'a pas de déclaration de types dans l'atelier
import { JSDOM } from 'jsdom'
import { DOMParser as DOMParserNode } from 'linkedom'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { dechiffrer, estConteneurChiffre } from '../../src/core/conteneur'
import { validerLivre } from '../../src/core/format'
import { lireZipLivre } from '../../src/reader/import-zip'
import { construireMiniEpub } from '../../src/core/__fixtures__/mini-epub'
import type { ProjetEpub } from '../../src/core/assemblage'
import { lireEpub } from '../../src/core/epub'
import { appliquerAudio, construireLivreEpub } from '../../src/core/livre-epub'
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

const VOIX = 'fr_FR-upmc-medium (locuteur 0)'
const mp3 = (i: number) => new Uint8Array([0xff, 0xfb, i, i, i, i])

/** Mini-EPUB dont chaque chapitre a reçu une voix (bornes croissantes). */
function projetPret(voix = VOIX): ProjetEpub {
  let p = construireLivreEpub(lireEpub(construireMiniEpub()), voix)
  p.livre.chapitres.forEach((c, i) => {
    p = appliquerAudio(p, i, c.phrases.map((_, k) => ({ debut: k * 1.5, fin: k * 1.5 + 1.2 })))
  })
  return p
}
// L'analyse d'un EPUB demande un vrai analyseur XML (celui de linkedom ne retrouve pas le fichier de description) : celui de jsdom.
beforeAll(() => vi.stubGlobal('DOMParser', new JSDOM('').window.DOMParser))
const lireAudioChapitre = vi.fn(async (_d: string, i: number): Promise<Uint8Array | null> => mp3(i + 1))
const optsEpub = (p: ProjetEpub, plus: Record<string, unknown> = {}) => ({ projet: p, dossier: '/d', lireAudioChapitre, droitsConfirmes: true, ...plus })

describe('exporterLivre : EPUB, aller-retour avec le lecteur', () => {
  it('le zip sans mot de passe est lu par l’importeur : audios, bornes croissantes, source epub, voix', async () => {
    const p = projetPret()
    const blob = await exporterLivre(optsEpub(p, { destinataire: 'E07' }))
    expect(estConteneurChiffre((await octets(blob)).subarray(0, 8))).toBe(false)
    const { livre, audios } = await lireZipLivre(blob)
    expect(() => validerLivre(livre)).not.toThrow()
    expect(audios).toHaveLength(p.livre.chapitres.length)
    expect(livre.audios).toEqual(p.livre.audios)
    for (const [i, a] of audios.entries()) expect([...new Uint8Array(await a.arrayBuffer())]).toEqual([...mp3(i + 1)])
    expect(livre.source.type).toBe('epub')
    expect(livre.source.voix).toBe(`${VOIX} — voix upmc Jessica / Pierre (CC BY-SA 4.0), via Piper`)
    expect(livre.destinataire).toBe('E07')
    for (const c of livre.chapitres) {
      c.phrases.forEach((ph, k) => {
        expect(ph.fin).toBeGreaterThan(ph.debut)
        if (k > 0) expect(ph.debut).toBeGreaterThan(c.phrases[k - 1].debut)
        if (k > 0) expect(ph.fin).toBeGreaterThan(c.phrases[k - 1].fin)
      })
    }
  })

  it('une voix sans « upmc » est inscrite telle quelle, sans attribution', async () => {
    const { livre } = await lireZipLivre(await exporterLivre(optsEpub(projetPret('fr_FR-siwis-medium'))))
    expect(livre.source.voix).toBe('fr_FR-siwis-medium')
  })

  it('après un changement de réglage, source.voix nomme la nouvelle voix, pas l’ancienne', async () => {
    const ancien = projetPret(VOIX)
    const change: ProjetEpub = { ...ancien, voix: 'fr_FR-siwis-medium (locuteur 1)', reglageVoix: { modele: '/v/fr_FR-siwis-medium.onnx', locuteur: 1, vitesse: 1 } }
    const { livre } = await lireZipLivre(await exporterLivre(optsEpub(change)))
    expect(livre.source.voix).toBe('fr_FR-siwis-medium (locuteur 1)')
    expect(livre.source.voix).not.toMatch(/upmc/)
  })

  it('avec mot de passe : le bon ouvre, le mauvais est refusé, un fichier tronqué est refusé', async () => {
    const blob = await exporterLivre(optsEpub(projetPret(), { motDePasse: 'un mot de passe' }))
    expect(estConteneurChiffre((await octets(blob)).subarray(0, 8))).toBe(true)
    const { livre, audios } = await lireZipLivre(await dechiffrer(blob, 'un mot de passe'))
    expect(livre.source.type).toBe('epub')
    expect(audios.length).toBe(livre.chapitres.length)
    await expect(dechiffrer(blob, 'mauvais')).rejects.toThrow()
    await expect(dechiffrer(blob.slice(0, Math.floor(blob.size / 2)), 'un mot de passe')).rejects.toThrow()
  }, 60_000)

  it('ne modifie pas le projet', async () => {
    const p = projetPret()
    const avant = JSON.stringify(p)
    await exporterLivre(optsEpub(p))
    expect(JSON.stringify(p)).toBe(avant)
  })
})

describe('exporterLivre : EPUB, conditions préalables', () => {
  it('refuse avec le nombre de chapitres périmés, sans lire aucun audio', async () => {
    const p = projetPret()
    p.voixAJour = { ...p.voixAJour, [p.livre.chapitres[0].id]: false }
    lireAudioChapitre.mockClear()
    const n = p.livre.chapitres.length
    await expect(exporterLivre(optsEpub(p))).rejects.toThrow(`1 chapitre sur ${n} a une voix à refaire : fabriquez la voix avant d’exporter.`)
    expect(lireAudioChapitre).not.toHaveBeenCalled()
  })
  it('refuse sans confirmation des droits', async () => {
    await expect(exporterLivre(optsEpub(projetPret(), { droitsConfirmes: false }))).rejects.toThrow('Confirmez que vous avez le droit de transformer et de partager ce livre.')
    await expect(exporterLivre({ ...optsEpub(projetPret()), droitsConfirmes: undefined })).rejects.toThrow(/Confirmez/)
  })
  it('un audio introuvable pour un chapitre à jour nomme le chapitre', async () => {
    const p = projetPret()
    const r = await exporterLivre({ ...optsEpub(p), lireAudioChapitre: async (_d: string, i: number) => (i === 1 ? null : mp3(i)) }).catch((e: Error) => e)
    expect((r as Error).message).toBe('Le fichier audio du chapitre 2 est introuvable : refabriquez la voix.')
  })
})
