import { describe, it, expect } from 'vitest'
import { assemblerChapitre, encoderMp3, DUREE_MUETTE, PAUSE_PHRASE, PAUSE_PARAGRAPHE } from './audio-chapitre'
import type { Pcm } from './audio-clip'

const clip = (secondes: number, frequence = 16000, valeur = 0.5): Pcm => ({
  echantillons: new Float32Array(Math.round(secondes * frequence)).fill(valeur),
  frequence,
})

describe('assemblerChapitre', () => {
  it('place les clips avec les pauses de phrase et de paragraphe', () => {
    const { pcm, bornes } = assemblerChapitre([
      { pcm: clip(1), para: 0 },
      { pcm: clip(1), para: 0 },
      { pcm: clip(1), para: 1 },
    ])
    expect(PAUSE_PHRASE).toBe(0.35)
    expect(PAUSE_PARAGRAPHE).toBe(0.8)
    expect(bornes[0]).toEqual({ debut: 0, fin: 1 })
    expect(bornes[1].debut).toBeCloseTo(1.35, 9)
    expect(bornes[1].fin).toBeCloseTo(2.35, 9)
    expect(bornes[2].debut).toBeCloseTo(3.15, 9)
    expect(bornes[2].fin).toBeCloseTo(4.15, 9)
    expect(pcm.echantillons.length / pcm.frequence).toBe(bornes[2].fin)
    expect(pcm.frequence).toBe(16000)
  })

  it('vitesse 0,8 : pauses et phrase muette divisées par la vitesse, positions entières', () => {
    const { pcm, bornes } = assemblerChapitre([
      { pcm: clip(1), para: 0 },
      { pcm: clip(1), para: 0 },
      { pcm: null, para: 0 },
      { pcm: clip(1), para: 1 },
    ], 16000, 0.8)
    expect(bornes[1].debut - bornes[0].fin).toBeCloseTo(PAUSE_PHRASE / 0.8, 9)
    expect(bornes[2].fin - bornes[2].debut).toBeCloseTo(DUREE_MUETTE / 0.8, 9)
    expect(bornes[3].debut - bornes[2].fin).toBeCloseTo(PAUSE_PARAGRAPHE / 0.8, 9)
    expect(Number.isInteger(pcm.echantillons.length)).toBe(true)
  })

  it('vitesse 1,25 : pauses plus courtes', () => {
    const { bornes } = assemblerChapitre([{ pcm: clip(1), para: 0 }, { pcm: clip(1), para: 0 }], 16000, 1.25)
    expect(bornes[1].debut - bornes[0].fin).toBeCloseTo(PAUSE_PHRASE / 1.25, 9)
  })

  it('vitesse 1 explicite = vitesse par défaut, échantillon par échantillon', () => {
    const clips = [{ pcm: clip(1), para: 0 }, { pcm: null, para: 0 }, { pcm: clip(1), para: 1 }]
    const a = assemblerChapitre(clips, 16000)
    const b = assemblerChapitre(clips, 16000, 1)
    expect(b.bornes).toEqual(a.bornes)
    expect(Array.from(b.pcm.echantillons)).toEqual(Array.from(a.pcm.echantillons))
  })

  it.each([0, -1, NaN, Infinity])('vitesse %s refusée en français', (v) => {
    expect(() => assemblerChapitre([{ pcm: clip(1), para: 0 }], 16000, v)).toThrow(/vitesse/i)
  })

  it('copie les échantillons à la position annoncée et laisse du silence entre', () => {
    const { pcm, bornes } = assemblerChapitre([{ pcm: clip(1), para: 0 }, { pcm: clip(1, 16000, -0.25), para: 0 }])
    const e = pcm.echantillons
    expect(e[0]).toBe(0.5)
    expect(e[16000 + 10]).toBe(0)
    expect(e[Math.round(bornes[1].debut * 16000)]).toBe(-0.25)
  })

  it('un clip null dure DUREE_MUETTE de silence', () => {
    const { pcm, bornes } = assemblerChapitre([{ pcm: clip(1), para: 0 }, { pcm: null, para: 0 }, { pcm: clip(1), para: 0 }])
    expect(DUREE_MUETTE).toBe(0.3)
    expect(bornes[1].fin - bornes[1].debut).toBeCloseTo(0.3, 9)
    expect(pcm.echantillons.slice(Math.round(bornes[1].debut * 16000), Math.round(bornes[1].fin * 16000)).every((v) => v === 0)).toBe(true)
  })

  it('un clip vide (0 échantillon) compte comme muet', () => {
    const { bornes } = assemblerChapitre([{ pcm: clip(1), para: 0 }, { pcm: { echantillons: new Float32Array(0), frequence: 16000 }, para: 0 }])
    expect(bornes[1].fin - bornes[1].debut).toBeCloseTo(0.3, 9)
  })

  it('refuse des fréquences différentes', () => {
    expect(() => assemblerChapitre([{ pcm: clip(1, 16000), para: 0 }, { pcm: clip(1, 22050), para: 0 }])).toThrow(/fréquence/i)
  })

  it('refuse une liste vide', () => {
    expect(() => assemblerChapitre([])).toThrow()
  })

  it('tous muets : utilise la fréquence par défaut', () => {
    const { pcm, bornes } = assemblerChapitre([{ pcm: null, para: 0 }, { pcm: null, para: 1 }])
    expect(pcm.frequence).toBe(22050)
    expect(bornes[1].debut).toBeCloseTo(0.3 + 0.8, 9)
    expect(assemblerChapitre([{ pcm: null, para: 0 }], 16000).pcm.frequence).toBe(16000)
  })
})

describe('encoderMp3', () => {
  it('produit un MP3 valide de durée conforme', () => {
    const hz = 22050
    const n = hz * 2
    const echantillons = new Float32Array(n)
    for (let i = 0; i < n; i++) echantillons[i] = 0.6 * Math.sin((2 * Math.PI * 440 * i) / hz)
    const mp3 = encoderMp3({ echantillons, frequence: hz })
    expect(mp3[0]).toBe(0xff)
    expect([0xfb, 0xf3]).toContain(mp3[1])
    expect(Math.abs((mp3.length * 8) / 48000 - 2)).toBeLessThan(0.1)
  })

  it('écrête les valeurs hors [-1,1] sans planter', () => {
    const mp3 = encoderMp3({ echantillons: new Float32Array(22050).fill(3), frequence: 22050 })
    expect(mp3.length).toBeGreaterThan(0)
  })

  it('refuse une fréquence non gérée', () => {
    expect(() => encoderMp3({ echantillons: new Float32Array(100), frequence: 12345 })).toThrow(/fréquence/i)
  })
})
