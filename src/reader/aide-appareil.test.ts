import { describe, it, expect } from 'vitest'
import { AIDE, detecterSysteme, NOMS_SYSTEMES, type Systeme } from './aide-appareil'

describe('detecterSysteme', () => {
  it('iPhone', () => {
    expect(detecterSysteme({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' })).toBe('ios')
  })
  it('iPad en mode bureau (se présente comme un Mac mais a un écran tactile)', () => {
    const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15'
    expect(detecterSysteme({ userAgent: ua, maxTouchPoints: 5 })).toBe('ios')
    expect(detecterSysteme({ userAgent: ua, maxTouchPoints: 0 })).toBe('mac')
    expect(detecterSysteme({ userAgent: ua })).toBe('mac')
  })
  it('Android, Windows, autre', () => {
    expect(detecterSysteme({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' })).toBe('android')
    expect(detecterSysteme({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' })).toBe('windows')
    expect(detecterSysteme({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/120' })).toBe('autre')
    expect(detecterSysteme({ userAgent: '' })).toBe('autre')
  })
})

describe('contenu de l’aide', () => {
  const systemes = Object.keys(NOMS_SYSTEMES) as Systeme[]
  it('chaque système a un nom et des sections d’étapes non vides', () => {
    expect(systemes.sort()).toEqual(['android', 'autre', 'ios', 'mac', 'windows'])
    for (const s of systemes) {
      expect(NOMS_SYSTEMES[s]).not.toBe('')
      expect(AIDE[s].length).toBeGreaterThan(0)
      for (const section of AIDE[s]) {
        expect(section.titre).not.toBe('')
        expect(section.etapes.length).toBeGreaterThan(0)
        for (const e of section.etapes) expect(e.trim()).not.toBe('')
      }
    }
  })
  it('cite le lecteur d’écran et son raccourci propres à chaque système', () => {
    const texte = (s: Systeme) => AIDE[s].flatMap((x) => [x.titre, ...x.etapes]).join(' ')
    expect(texte('ios')).toMatch(/VoiceOver/)
    expect(texte('ios')).toMatch(/Raccourci d’accessibilité/)
    expect(texte('ios')).toMatch(/trois fois/i)
    expect(texte('android')).toMatch(/TalkBack/)
    expect(texte('android')).toMatch(/volume/i)
    expect(texte('mac')).toMatch(/VoiceOver/)
    expect(texte('mac')).toMatch(/F5/)
    expect(texte('windows')).toMatch(/Narrateur/)
    expect(texte('autre')).toMatch(/Accessibilité/)
  })
})
