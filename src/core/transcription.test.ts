import { describe, it, expect, vi } from 'vitest'
import { transcrireLivre, type DepsTranscription, type Resultat } from './transcription'
import { ErreurHandy } from './handy'
import type { ClipAudio } from './daisy-audio'
import type { Pcm } from './audio-clip'

const clip = (id: string, fichier: string, debut = 0, fin = 1): ClipAudio => ({ id, chapitre: 1, fichier, debut, fin })
const pcm: Pcm = { echantillons: new Float32Array(16000 * 10), frequence: 16000 }

function deps(o: { journal?: Resultat[]; decoder?: DepsTranscription['decoder']; transcrire?: DepsTranscription['transcrire'] } = {}) {
  const journal: Resultat[] = [...(o.journal ?? [])]
  const d = {
    lireFichier: vi.fn(async (nom: string) => new Uint8Array([nom.length])),
    decoder: vi.fn(o.decoder ?? (async () => pcm)),
    ecrireWav: vi.fn(async () => '/tmp/clip.wav'),
    transcrire: vi.fn(o.transcrire ?? (async () => 'texte')),
    journal: { lire: async () => [...journal], ajouter: async (r: Resultat) => void journal.push(r) },
  }
  return { d: d as DepsTranscription & typeof d, journal }
}

describe('transcrireLivre', () => {
  it('traite les clips fichier par fichier : un seul décodage par mp3 même si les clips sont mêlés', async () => {
    const { d } = deps()
    await transcrireLivre([clip('a', 'x.mp3'), clip('b', 'y.mp3'), clip('c', 'x.mp3')], 'parakeet', d)
    expect(d.lireFichier.mock.calls.map((c) => c[0])).toEqual(['x.mp3', 'y.mp3'])
    expect(d.decoder).toHaveBeenCalledTimes(2)
  })

  it('reprend sans refaire ce qui est au journal pour ce moteur', async () => {
    const clips = ['a', 'b', 'c', 'd', 'e'].map((i) => clip(i, 'x.mp3'))
    const { d } = deps({ journal: ['a', 'b', 'c'].map((id) => ({ id, moteur: 'parakeet', texte: 'ok' })) })
    const r = await transcrireLivre(clips, 'parakeet', d)
    expect(d.transcrire).toHaveBeenCalledTimes(2)
    expect(r).toMatchObject({ faits: 5, erreurs: 0, interrompu: false })
  })

  it('ne relit pas un fichier dont tous les clips sont faits', async () => {
    const { d } = deps({ journal: [{ id: 'a', moteur: 'parakeet', texte: 'ok' }] })
    await transcrireLivre([clip('a', 'x.mp3')], 'parakeet', d)
    expect(d.lireFichier).not.toHaveBeenCalled()
  })

  it('un moteur n’efface pas l’autre', async () => {
    const { d } = deps({ journal: [{ id: 'a', moteur: 'parakeet', texte: 'ok' }] })
    await transcrireLivre([clip('a', 'x.mp3')], 'whisper', d)
    expect(d.transcrire).toHaveBeenCalledWith('/tmp/clip.wav', 'whisper')
  })

  it('une erreur sur un clip est notée et le suivant est traité ; une reprise la retente', async () => {
    let n = 0
    const { d, journal } = deps({
      transcrire: async () => {
        if (++n === 1) throw new ErreurHandy('boum', 'echec')
        return 'bon'
      },
    })
    const clips = [clip('a', 'x.mp3'), clip('b', 'x.mp3')]
    const r = await transcrireLivre(clips, 'parakeet', d)
    expect(r.erreurs).toBe(1)
    expect(journal[0]).toMatchObject({ id: 'a', texte: '', erreur: expect.stringContaining('boum') })
    expect(journal[1]).toMatchObject({ id: 'b', texte: 'bon' })
    await transcrireLivre(clips, 'parakeet', d)
    expect(d.transcrire).toHaveBeenCalledTimes(3)
  })

  it('un décodage qui échoue marque tous les clips du fichier en erreur et passe au suivant', async () => {
    const { d, journal } = deps({
      decoder: async (o) => {
        if (o[0] === 5) throw new Error('mp3 corrompu')
        return pcm
      },
    })
    const r = await transcrireLivre([clip('a', 'x.mp3'), clip('b', 'x.mp3'), clip('c', 'ok.mp3')], 'parakeet', d)
    expect(r.erreurs).toBe(2)
    expect(journal.filter((j) => j.erreur).map((j) => j.id)).toEqual(['a', 'b'])
    expect(journal[0].erreur).toContain('x.mp3')
    expect(journal.at(-1)).toMatchObject({ id: 'c', texte: 'texte' })
  })

  it('Handy introuvable interrompt tout sans produire de phrases vides', async () => {
    const { d, journal } = deps({
      transcrire: async () => {
        throw new ErreurHandy('absent', 'introuvable')
      },
    })
    await expect(transcrireLivre([clip('a', 'x.mp3'), clip('b', 'x.mp3')], 'parakeet', d)).rejects.toMatchObject({ cause_: 'introuvable' })
    expect(journal).toEqual([])
  })

  it('un clip hors du fichier audio est noté en erreur sans appeler Handy', async () => {
    const { d, journal } = deps()
    await transcrireLivre([clip('a', 'x.mp3', 500, 501)], 'parakeet', d)
    expect(d.transcrire).not.toHaveBeenCalled()
    expect(journal[0].erreur).toBeTruthy()
  })

  it('AbortSignal : arrêt entre deux clips, rien de perdu', async () => {
    const ctl = new AbortController()
    const { d, journal } = deps({
      transcrire: async () => {
        ctl.abort()
        return 'x'
      },
    })
    const r = await transcrireLivre([clip('a', 'x.mp3'), clip('b', 'x.mp3')], 'parakeet', d, { signal: ctl.signal })
    expect(r.interrompu).toBe(true)
    expect(journal.map((j) => j.id)).toEqual(['a'])
  })

  it('la progression est appelée après chaque clip', async () => {
    const { d } = deps()
    const p = vi.fn()
    await transcrireLivre([clip('a', 'x.mp3'), clip('b', 'y.mp3')], 'whisper', d, { progression: p })
    expect(p.mock.calls.map((c) => [c[0].faits, c[0].total, c[0].moteur, c[0].fichier])).toEqual([
      [1, 2, 'whisper', 'x.mp3'],
      [2, 2, 'whisper', 'y.mp3'],
    ])
  })
})
