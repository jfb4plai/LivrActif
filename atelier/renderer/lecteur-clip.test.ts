import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jouerClip, jouerWav } from './lecteur-clip'

class FauxAudio {
  static dernier: FauxAudio
  currentTime = 0
  pause = vi.fn()
  play = vi.fn(async () => {})
  private ecouteurs: Record<string, () => void> = {}
  constructor(readonly src: string) {
    FauxAudio.dernier = this
  }
  addEventListener(nom: string, f: () => void) {
    this.ecouteurs[nom] = f
  }
  declencher(nom: string) {
    this.ecouteurs[nom]?.()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('Audio', FauxAudio)
  URL.createObjectURL = vi.fn(() => 'blob:clip')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('jouerClip', () => {
  it('se place au début du clip, joue, puis s’arrête à la fin', () => {
    jouerClip(new Uint8Array([1, 2]), 3.5, 6)
    const a = FauxAudio.dernier
    expect(a.src).toBe('blob:clip')
    a.declencher('loadedmetadata')
    expect(a.currentTime).toBe(3.5)
    expect(a.play).toHaveBeenCalled()
    vi.advanceTimersByTime(2400)
    expect(a.pause).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(a.pause).toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })
  it('arreter coupe le son tout de suite et libère l’URL', () => {
    const lecture = jouerClip(new Uint8Array([1]), 0, 10)
    FauxAudio.dernier.declencher('loadedmetadata')
    lecture.arreter()
    expect(FauxAudio.dernier.pause).toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
  })
})

describe('jouerWav', () => {
  it('joue le WAV puis libère l’adresse à la fin, une seule fois', () => {
    const j = jouerWav(new Uint8Array([1]))
    const a = FauxAudio.dernier
    expect(a.play).toHaveBeenCalled()
    a.declencher('ended')
    j.arreter()
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
  })
})
