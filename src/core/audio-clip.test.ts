import { describe, it, expect } from 'vitest'
import { extraireClip, enWav16, type Pcm } from './audio-clip'

const signal = (n: number, f = 16000): Pcm => ({ echantillons: Float32Array.from({ length: n }, (_, i) => i), frequence: f })

describe('extraireClip', () => {
  it('coupe entre deux instants', () => {
    const c = extraireClip(signal(16000), 0.25, 0.75)
    expect(c.echantillons).toHaveLength(8000)
    expect(c.echantillons[0]).toBe(4000)
    expect(c.frequence).toBe(16000)
  })
  it('ramène une fin trop grande à la durée', () => {
    expect(extraireClip(signal(16000), 0.5, 99).echantillons).toHaveLength(8000)
  })
  it('rend zéro échantillon si debut >= fin', () => {
    expect(extraireClip(signal(16000), 0.5, 0.5).echantillons).toHaveLength(0)
    expect(extraireClip(signal(16000), 0.8, 0.2).echantillons).toHaveLength(0)
    expect(extraireClip(signal(16000), 30, 40).echantillons).toHaveLength(0)
  })
  it('ramène un début négatif à zéro', () => {
    expect(extraireClip(signal(16000), -1, 0.5).echantillons[0]).toBe(0)
  })
})

describe('enWav16', () => {
  const wav = (e: number[]) => {
    const o = enWav16({ echantillons: Float32Array.from(e), frequence: 16000 })
    return { o, v: new DataView(o.buffer, o.byteOffset, o.byteLength), t: (a: number, b: number) => new TextDecoder().decode(o.subarray(a, b)) }
  }
  it('écrit un en-tête WAV PCM 16 bits mono 16 kHz', () => {
    const { o, v, t } = wav([0, 0.5, -0.5])
    expect([t(0, 4), t(8, 12), t(12, 16)]).toEqual(['RIFF', 'WAVE', 'fmt '])
    expect(t(36, 40)).toBe('data')
    expect(v.getUint16(22, true)).toBe(1)
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(34, true)).toBe(16)
    expect(v.getUint32(40, true)).toBe(6)
    expect(o.byteLength).toBe(44 + 6)
  })
  it('convertit et écrête les valeurs', () => {
    const { v } = wav([1, -1, 2, -3, 0])
    expect([44, 46, 48, 50, 52].map((p) => v.getInt16(p, true))).toEqual([32767, -32768, 32767, -32768, 0])
  })
})
