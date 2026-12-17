// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { unzipSync, strFromU8 } from 'fflate'
import { construireZip } from './zip'
import type { Livre } from './format'

const livre: Livre = {
  format: 1, id: 'z1', titre: 'Zip', auteur: '', langue: 'fr',
  source: { type: 'daisy-texte' },
  audios: ['audio/a.mp3'],
  chapitres: [{ id: 'c1', titre: 'C1', phrases: [{ id: 'p1', texte: 'Un.', type: 'texte', para: 1, audio: 0, debut: 0, fin: 1, statut: 'source' }] }],
}

describe('construireZip', () => {
  it('met livre.json en premier puis les audios, octet pour octet', () => {
    const mp3 = new Uint8Array([9, 8, 7, 6, 5])
    const fichiers = unzipSync(construireZip(livre, [mp3]))
    expect(Object.keys(fichiers)[0]).toBe('livre.json')
    expect(JSON.parse(strFromU8(fichiers['livre.json']))).toEqual(livre)
    expect(Array.from(fichiers['audio/a.mp3'])).toEqual([9, 8, 7, 6, 5])
  })
  it('refuse un nombre d’audios différent de livre.audios', () => {
    expect(() => construireZip(livre, [])).toThrow(/audio/)
  })
})
