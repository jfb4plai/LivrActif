// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { Bibliotheque } from './bibliotheque'
import { importerLivre, lireZipLivre } from './import-zip'
import { construireZip } from '../core/zip'
import { ErreurFormat, type Livre } from '../core/format'

let n = 0
const bib = () => Bibliotheque.ouvrir(`import-${++n}`)

function livre(titre = 'Essai'): Livre {
  return {
    format: 1, id: 'IMP-1', titre, auteur: 'A', langue: 'fr', source: { type: 'daisy-texte' },
    audios: ['audio/a.mp3', 'audio/b.mp3'],
    chapitres: [{ id: 'c1', titre: 'C1', phrases: [
      { id: 'p1', texte: 'Un.', type: 'texte', para: 1, audio: 0, debut: 0, fin: 1, statut: 'source' },
      { id: 'p2', texte: 'Deux.', type: 'texte', para: 1, audio: 1, debut: 0, fin: 1, statut: 'source' },
    ] }],
  }
}
const mp3 = (v: number, taille = 10) => new Uint8Array(taille).fill(v)
const zip = (l = livre(), audios = [mp3(1), mp3(2)]) => new Blob([construireZip(l, audios) as BlobPart])

afterEach(() => vi.restoreAllMocks())

describe('importerLivre', () => {
  it('importe un zip valide et renvoie l’id', async () => {
    const b = await bib()
    expect(await importerLivre(b, zip())).toBe('IMP-1')
    expect((await b.livre('IMP-1'))?.titre).toBe('Essai')
    const a = await b.audio('IMP-1', 1)
    expect(new Uint8Array(await a!.arrayBuffer())[0]).toBe(2)
  })

  it('range les audios dans l’ordre de livre.audios, même si le zip les range autrement', async () => {
    const l = livre()
    const inverse = zipSync({
      'livre.json': strToU8(JSON.stringify(l)),
      'audio/b.mp3': [mp3(2), { level: 0 }],
      'audio/a.mp3': [mp3(1), { level: 0 }],
    })
    const { audios } = await lireZipLivre(new Blob([inverse as BlobPart]))
    expect(new Uint8Array(await audios[0].arrayBuffer())[0]).toBe(1)
    expect(new Uint8Array(await audios[1].arrayBuffer())[0]).toBe(2)
  })

  it('lit un zip de plusieurs morceaux de 4 Mo', async () => {
    const grand = new Uint8Array(9 * 1024 * 1024)
    for (let i = 0; i < grand.length; i += 4099) grand[i] = (i / 4099) % 251
    const l = livre()
    const { audios } = await lireZipLivre(zip(l, [grand, mp3(2)]))
    const lu = new Uint8Array(await audios[0].arrayBuffer())
    expect(lu.length).toBe(grand.length)
    expect(lu.every((v, i) => v === grand[i])).toBe(true)
  })

  it('refuse un zip tronqué', async () => {
    const entier = construireZip(livre(), [mp3(1, 5000), mp3(2, 5000)])
    const tronque = new Blob([entier.slice(0, Math.floor(entier.length * 0.6)) as BlobPart])
    const b = await bib()
    await expect(importerLivre(b, tronque)).rejects.toThrow(/fichier abîmé/)
    expect(await b.lister()).toEqual([])
  })

  it('refuse un fichier qui n’est pas un zip', async () => {
    const b = await bib()
    await expect(importerLivre(b, new Blob(['pas un zip du tout, juste du texte']))).rejects.toThrow(ErreurFormat)
    await expect(importerLivre(b, new Blob([]))).rejects.toThrow(/fichier abîmé/)
  })

  it('refuse format 2', async () => {
    const l = { ...livre(), format: 2 } as unknown as Livre
    const b = await bib()
    await expect(importerLivre(b, zip(l))).rejects.toThrow(/version/)
    expect(await b.lister()).toEqual([])
  })

  it('refuse un audio manquant dans le zip et le nomme', async () => {
    const l = livre()
    const sansB = zipSync({ 'livre.json': strToU8(JSON.stringify(l)), 'audio/a.mp3': [mp3(1), { level: 0 }] })
    const b = await bib()
    await expect(importerLivre(b, new Blob([sansB as BlobPart]))).rejects.toThrow(/audio\/b\.mp3/)
    expect(await b.lister()).toEqual([])
  })

  it('refuse un zip sans livre.json', async () => {
    const b = await bib()
    await expect(importerLivre(b, new Blob([zipSync({ 'x.txt': strToU8('x') }) as BlobPart]))).rejects.toThrow(/livre\.json/)
  })

  it('refuse un livre.json qui n’est pas du JSON', async () => {
    const b = await bib()
    await expect(importerLivre(b, new Blob([zipSync({ 'livre.json': strToU8('{pas du json') }) as BlobPart]))).rejects.toThrow(/livre\.json/)
  })

  it('un import raté ne modifie pas la version déjà présente', async () => {
    const b = await bib()
    await importerLivre(b, zip(livre('Ancien')))
    const abime = construireZip(livre('Nouveau'), [mp3(1, 5000), mp3(2, 5000)])
    await expect(importerLivre(b, new Blob([abime.slice(0, 3000) as BlobPart]))).rejects.toThrow()
    expect((await b.livre('IMP-1'))?.titre).toBe('Ancien')
    expect((await b.audio('IMP-1', 0))?.size).toBe(10)
  })

  it('réimporter une version corrigée remplace le livre', async () => {
    const b = await bib()
    await importerLivre(b, zip(livre('Ancien')))
    await importerLivre(b, zip(livre('Corrigé')))
    expect((await b.livre('IMP-1'))?.titre).toBe('Corrigé')
    expect(await b.lister()).toHaveLength(1)
  })

  it('n’appelle jamais fetch', async () => {
    const espion = vi.fn()
    vi.stubGlobal('fetch', espion)
    const b = await bib()
    await importerLivre(b, zip())
    expect(espion).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
