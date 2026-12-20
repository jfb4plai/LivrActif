import { describe, it, expect } from 'vitest'
import { encoderMp3 } from '../../src/core/audio-chapitre'

describe('encoderMp3 depuis l\'atelier', () => {
  it('encode 1 s de silence en MP3', () => {
    const mp3 = encoderMp3({ echantillons: new Float32Array(22050), frequence: 22050 })
    expect(mp3[0]).toBe(0xff)
    expect(mp3.length).toBeGreaterThan(1000)
  })
})
