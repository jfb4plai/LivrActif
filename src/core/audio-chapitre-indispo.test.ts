import { describe, it, expect, vi } from 'vitest'

vi.mock('./vendor/lame.all.js', () => ({
  default: { Mp3Encoder: class { constructor() { throw new Error('boum') } } },
}))

describe('encoderMp3 sans lamejs', () => {
  it('enveloppe l\'erreur en français', async () => {
    const { encoderMp3 } = await import('./audio-chapitre')
    expect(() => encoderMp3({ echantillons: new Float32Array(10), frequence: 22050 })).toThrow('Encodeur MP3 indisponible : boum')
  })
})
