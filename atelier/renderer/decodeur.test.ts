import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodeurNavigateur } from './decodeur'

afterEach(() => vi.unstubAllGlobals())

function fauxContexte(canaux: number[][], frequence = 16000) {
  const creations: unknown[] = []
  const ferme = vi.fn(async () => {})
  class Faux {
    constructor(opts: unknown) {
      creations.push(opts)
    }
    async decodeAudioData(_: ArrayBuffer) {
      return { numberOfChannels: canaux.length, length: canaux[0].length, sampleRate: frequence, getChannelData: (i: number) => Float32Array.from(canaux[i]) }
    }
    close = ferme
  }
  vi.stubGlobal('AudioContext', Faux)
  return { creations, ferme }
}

describe('decodeurNavigateur', () => {
  it('crée le contexte à 16 000 Hz et rend le signal mono', async () => {
    const { creations, ferme } = fauxContexte([[0.1, 0.2, 0.3]])
    const pcm = await decodeurNavigateur(new Uint8Array([1, 2, 3]))
    expect(creations).toEqual([{ sampleRate: 16000 }])
    expect(pcm.frequence).toBe(16000)
    expect(Array.from(pcm.echantillons).map((x) => Number(x.toFixed(2)))).toEqual([0.1, 0.2, 0.3])
    expect(ferme).toHaveBeenCalled()
  })
  it('mixe plusieurs canaux en un seul (moyenne)', async () => {
    fauxContexte([[1, 0, -1], [0, 1, -1]])
    const pcm = await decodeurNavigateur(new Uint8Array([1]))
    expect(Array.from(pcm.echantillons)).toEqual([0.5, 0.5, -1])
  })
  it('referme le contexte même si le décodage échoue', async () => {
    const ferme = vi.fn(async () => {})
    vi.stubGlobal('AudioContext', class {
      decodeAudioData() { return Promise.reject(new Error('mp3 illisible')) }
      close = ferme
    })
    await expect(decodeurNavigateur(new Uint8Array([1]))).rejects.toThrow('mp3 illisible')
    expect(ferme).toHaveBeenCalled()
  })
})
