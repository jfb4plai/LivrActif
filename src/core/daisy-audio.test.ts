import { describe, it, expect } from 'vitest'
import { lireDaisyAudio } from './daisy-audio'
import { ErreurDaisy } from './daisy-texte'
import { fichiersMiniAudio, sourceDe, type OptionsMiniAudio } from './__fixtures__/mini-daisy-audio'

const lire = (o: OptionsMiniAudio = {}, absents: string[] = []) => lireDaisyAudio(sourceDe(fichiersMiniAudio(o), absents))

describe('lireDaisyAudio', () => {
  it('lit les clips d’un par unique avec plusieurs audio', async () => {
    const d = await lire()
    const ch2 = d.clips.filter((c) => c.chapitre === 2)
    expect(ch2).toHaveLength(4)
    expect(ch2[0]).toMatchObject({ fichier: 'a000002.mp3', debut: 0, fin: 2 })
    expect(ch2[3]).toMatchObject({ debut: 7, fin: 9.25 })
    expect(d.chapitres.map((c) => c.titre)).toEqual(['Un', 'Deux', 'Trois'])
    expect(d.clips.map((c) => c.chapitre)).toEqual([1, 1, 2, 2, 2, 2, 3])
  })

  it('fabrique des identifiants uniques et stables', async () => {
    const d = await lire()
    expect(d.clips.filter((c) => c.chapitre === 2)[2].id).toBe('c2-0003')
    const ids = d.clips.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect((await lire()).clips.map((c) => c.id)).toEqual(ids)
  })

  it('lit narrateur, éditeur, titre, auteur en iso-8859-1', async () => {
    const d = await lire()
    expect(d.narrateur).toBe('Michèle Thomas')
    expect(d.editeur).toBe('Éditions Voix')
    expect(d).toMatchObject({ id: 'FR-MINI-AUDIO-1', titre: 'Mini audio', auteur: 'Auteur', langue: 'fr' })
  })

  it('liste les fichiers audio distincts dans l’ordre d’apparition', async () => {
    expect((await lire()).fichiers).toEqual(['a000001.mp3', 'a000002.mp3'])
  })

  it('accepte audioNCC et audioOnly', async () => {
    await expect(lire({ multimediaType: 'audioNCC' })).resolves.toBeDefined()
    await expect(lire({ multimediaType: 'audioOnly' })).resolves.toBeDefined()
  })

  it('refuse audioFullText en disant que le DAISY a déjà son texte', async () => {
    await expect(lire({ multimediaType: 'audioFullText' })).rejects.toThrow(/déjà son texte/)
    await expect(lire({ multimediaType: 'audioFullText' })).rejects.toBeInstanceOf(ErreurDaisy)
  })

  it('ignore un clip de durée nulle et le compte', async () => {
    const d = await lire({ clipNul: true })
    expect(d.ignores).toBe(1)
    expect(d.clips.filter((c) => c.chapitre === 3)).toHaveLength(1)
    expect((await lire()).ignores).toBe(0)
  })

  it('refuse un dossier sans ncc.html', async () => {
    const f = fichiersMiniAudio()
    f.delete('ncc.html')
    await expect(lireDaisyAudio(sourceDe(f))).rejects.toThrow(/ncc\.html/)
  })

  it('nomme le fichier audio manquant', async () => {
    await expect(lire({}, ['a000002.mp3'])).rejects.toThrow('Fichier audio introuvable : a000002.mp3')
  })
})
