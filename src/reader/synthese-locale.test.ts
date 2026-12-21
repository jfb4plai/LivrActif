import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { dire, taire, useVoixLocale, voixLocale } from './synthese-locale'

const v = (name: string, lang: string, localService: boolean) => ({ name, lang, localService }) as SpeechSynthesisVoice

/** Faux moteur de synthèse : la liste des voix se remplit après coup, comme sur l'appareil. */
function fauxMoteur(voix: SpeechSynthesisVoice[] = []) {
  const moteur = Object.assign(new EventTarget(), {
    voix,
    getVoices: () => moteur.voix,
    speak: vi.fn(),
    cancel: vi.fn(),
  })
  vi.stubGlobal('speechSynthesis', moteur)
  return moteur
}

afterEach(() => vi.unstubAllGlobals())

describe('voixLocale', () => {
  it('ignore les voix en ligne', () => expect(voixLocale([v('en ligne', 'fr-FR', false)])).toBeUndefined())
  it('ignore les autres langues', () => expect(voixLocale([v('a', 'en-US', true)])).toBeUndefined())
  it('préfère fr-BE puis fr-FR', () => {
    expect(voixLocale([v('ca', 'fr-CA', true), v('fr', 'fr-FR', true), v('be', 'fr-BE', true)])!.name).toBe('be')
    expect(voixLocale([v('ca', 'fr-CA', true), v('fr', 'fr_FR', true)])!.name).toBe('fr')
  })
  it('à défaut, prend une autre voix française locale', () => {
    expect(voixLocale([v('en', 'en-US', true), v('ca', 'fr-CA', true)])!.name).toBe('ca')
  })
})

describe('useVoixLocale', () => {
  it('suit l’arrivée des voix après l’affichage', () => {
    const moteur = fauxMoteur()
    const { result } = renderHook(() => useVoixLocale())
    expect(result.current).toBeUndefined()
    act(() => {
      moteur.voix = [v('fr', 'fr-FR', true)]
      moteur.dispatchEvent(new Event('voiceschanged'))
    })
    expect(result.current?.name).toBe('fr')
  })

  it('rend undefined sans synthèse sur l’appareil', () => {
    vi.stubGlobal('speechSynthesis', undefined)
    const { result } = renderHook(() => useVoixLocale())
    expect(result.current).toBeUndefined()
  })
})

describe('dire et taire', () => {
  class FauxEnonce {
    voice?: SpeechSynthesisVoice
    lang = ''
    constructor(readonly text: string) {}
  }

  it('annule la lecture précédente puis lit avec la voix choisie', () => {
    const moteur = fauxMoteur()
    vi.stubGlobal('SpeechSynthesisUtterance', FauxEnonce)
    const voix = v('fr', 'fr_FR', true)
    dire('Pourquoi a-t-il peur ?', voix)
    expect(moteur.cancel.mock.invocationCallOrder[0]).toBeLessThan(moteur.speak.mock.invocationCallOrder[0])
    expect(moteur.speak.mock.calls[0][0]).toMatchObject({ text: 'Pourquoi a-t-il peur ?', voice: voix, lang: 'fr-FR' })
  })

  it('taire annule la lecture, et ne casse rien sans synthèse', () => {
    const moteur = fauxMoteur()
    taire()
    expect(moteur.cancel).toHaveBeenCalledOnce()
    vi.stubGlobal('speechSynthesis', undefined)
    expect(() => taire()).not.toThrow()
  })
})
