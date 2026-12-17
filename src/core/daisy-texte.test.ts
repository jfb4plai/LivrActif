import { describe, it, expect } from 'vitest'
import { lireDaisyTexte, ErreurDaisy } from './daisy-texte'
import { validerLivre } from './format'
import { fichiersMini, sourceDe } from './__fixtures__/mini-daisy'

async function lire(o = {}, absents: string[] = []) {
  return lireDaisyTexte(sourceDe(fichiersMini(o), absents))
}

describe('lireDaisyTexte', () => {
  it('lit les métadonnées', async () => {
    const { livre } = await lire()
    expect(livre.titre).toBe('Mini')
    expect(livre.auteur).toBe('Auteur')
    expect(livre.id).toBe('FR-MINI-1')
    expect(livre.source.type).toBe('daisy-texte')
    expect(livre.source.voix).toContain('Manon')
    expect(livre.source.editeur).toBe('Éd.')
  })

  it('crée un chapitre par smil dans l’ordre du ncc', async () => {
    const { livre } = await lire()
    expect(livre.chapitres.map((c) => c.titre)).toEqual(['Chapitre 1', 'Chapitre 2'])
  })

  it('relie chaque phrase à son audio et ses temps', async () => {
    const { livre, sourcesAudio } = await lire()
    const p = livre.chapitres[0].phrases[0]
    expect(p).toMatchObject({ id: 't1', audio: 0, statut: 'source' })
    expect(p.debut).toBeCloseTo(0.05, 6)
    expect(p.fin).toBeCloseTo(1.363, 6)
    expect(livre.audios).toEqual(['audio/c1.mp3', 'audio/c2.mp3'])
    expect(sourcesAudio).toEqual(['c1.mp3', 'c2.mp3'])
    expect(livre.chapitres[1].phrases[0].audio).toBe(1)
  })

  it('prend le premier début et la dernière fin quand une phrase a plusieurs extraits', async () => {
    const { livre } = await lire()
    const p = livre.chapitres[0].phrases.find((x) => x.id === 's4')!
    expect(p.debut).toBeCloseTo(8.132, 6)
    expect(p.fin).toBeCloseTo(10, 6)
  })

  it('marque les titres', async () => {
    const { livre } = await lire()
    expect(livre.chapitres.map((c) => c.phrases[0].type)).toEqual(['titre', 'titre'])
    expect(livre.chapitres[0].phrases[1].type).toBe('texte')
  })

  it('normalise le texte', async () => {
    const { livre } = await lire()
    expect(livre.chapitres[1].phrases[1].texte).toBe('Pour tous les enfants, à qui nous confions l’avenir.')
    expect(livre.chapitres[0].phrases[2].texte).toBe('Il l’avait vu les deux fois.')
  })

  it('regroupe les phrases d’un même paragraphe', async () => {
    const { livre } = await lire()
    const [t, s1, s2, s4] = livre.chapitres[0].phrases
    expect(t.para).toBe(0)
    expect(s1.para).toBe(1)
    expect(s2.para).toBe(1)
    expect(s4.para).toBe(2)
    expect(livre.chapitres[1].phrases[1].para).toBe(1)
  })

  it('produit un livre valide', async () => {
    const { livre } = await lire()
    expect(() => validerLivre(livre)).not.toThrow()
  })

  it('refuse un DAISY sans texte', async () => {
    await expect(lire({ multimediaType: 'audioOnly' })).rejects.toThrow(ErreurDaisy)
    await expect(lire({ multimediaType: 'audioOnly' })).rejects.toThrow(/sans texte/)
  })

  it('refuse un audio manquant et le nomme', async () => {
    await expect(lire({}, ['c2.mp3'])).rejects.toThrow(/c2\.mp3/)
  })

  it('décode des fichiers en iso-8859-1', async () => {
    const { livre } = await lire({ latin1: true })
    expect(livre.chapitres[0].phrases[2].texte).toBe("Il l'avait vu les deux fois cet été.")
  })
})
