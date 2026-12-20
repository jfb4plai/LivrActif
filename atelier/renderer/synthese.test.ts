import { describe, expect, it, vi } from 'vitest'
import type { ProjetEpub } from '../../src/core/assemblage'
import { DUREE_MUETTE, PAUSE_PARAGRAPHE, PAUSE_PHRASE } from '../../src/core/audio-chapitre'
import { enWav16 } from '../../src/core/audio-clip'
import type { EpubLu } from '../../src/core/epub'
import type { Chapitre, Phrase } from '../../src/core/format'
import { RETARD_MP3_S } from '../../src/core/livre-epub'
import { ErreurSynthese, synthetiserLivre } from './synthese'

const wav = (n: number) => enWav16({ echantillons: new Float32Array(n).fill(0.1), frequence: 22050 })
const phrase = (id: string, texte: string, para = 0): Phrase => ({ id, texte, type: 'texte', para, audio: 0, debut: 0, fin: 0.3, statut: 'source' })

function projet(chapitres: { titre: string; textes: string[] }[]): ProjetEpub {
  const chs: Chapitre[] = chapitres.map((c, i) => ({
    id: `c${i + 1}`, titre: c.titre, phrases: c.textes.map((t, k) => phrase(`c${i + 1}-p${k}`, t)),
  }))
  return {
    kind: 'epub',
    epub: {} as EpubLu,
    livre: { format: 1, id: 'x', titre: 'Livre', auteur: 'A', langue: 'fr', source: { type: 'epub', voix: 'v' }, audios: chs.map((_, i) => `audio/chapitre-00${i + 1}.mp3`), chapitres: chs },
    prononciation: [],
    voixAJour: Object.fromEntries(chs.map((c) => [c.id, false])),
    voix: 'v',
  }
}

const trois = () => projet([
  { titre: 'Un', textes: ['Bonjour.', 'Salut.'] },
  { titre: 'Deux', textes: ['Au revoir.'] },
  { titre: 'Trois', textes: ['Fin.', 'Vraiment.'] },
])

function fauxApi() {
  const disque = new Map<number, Uint8Array>()
  return {
    disque,
    api: {
      synthetiserChapitre: vi.fn(async (textes: string[]) => textes.map((t) => wav(100 + t.length))),
      ecrireAudioChapitre: vi.fn(async (_d: string, i: number, mp3: Uint8Array) => { disque.set(i, mp3) }),
      lireAudioChapitre: vi.fn(async (_d: string, i: number) => disque.get(i) ?? null),
    },
  }
}
const encoder = () => Uint8Array.of(1, 2, 3)
const base = { dossier: '/d', vitesse: 1, progression: () => {}, encoder }

describe('synthetiserLivre — nombres à la belge', () => {
  it('lit à la belge si le réglage du projet le demande, sinon à la française', async () => {
    for (const [belges, attendu] of [[true, 'Il a nonante ans.'], [false, 'Il a 90 ans.']] as const) {
      const { api } = fauxApi()
      const p = { ...projet([{ titre: 'Un', textes: ['Il a 90 ans.'] }]), reglageVoix: { modele: 'm', locuteur: 0, vitesse: 1, ...(belges ? { nombresBelges: true } : {}) } }
      await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
      expect(api.synthetiserChapitre).toHaveBeenCalledWith([attendu], 1)
    }
  })
})

describe('synthetiserLivre', () => {
  it('premier passage : un appel d\'écriture par chapitre, voix à jour partout', async () => {
    const { api } = fauxApi()
    const p = trois()
    const r = await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
    expect(api.ecrireAudioChapitre).toHaveBeenCalledTimes(3)
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(3)
    expect(r.voixAJour).toEqual({ c1: true, c2: true, c3: true })
    expect(p.voixAJour).toEqual({ c1: false, c2: false, c3: false }) // entrée intacte
    expect(r.livre.chapitres[0].phrases[1].debut).toBeGreaterThan(r.livre.chapitres[0].phrases[0].fin)
  })

  it('arrêt pendant le chapitre 2 : rien d\'écrit pour lui ; la reprise ne refait que 2 et 3', async () => {
    const { api } = fauxApi()
    const ctrl = new AbortController()
    api.synthetiserChapitre.mockImplementation(async (textes: string[]) => {
      if (api.synthetiserChapitre.mock.calls.length === 2) ctrl.abort()
      return textes.map(() => wav(100))
    })
    const r1 = await synthetiserLivre({ ...base, api, projet: trois(), signal: ctrl.signal })
    expect(r1.voixAJour).toEqual({ c1: true, c2: false, c3: false })
    expect(api.ecrireAudioChapitre).toHaveBeenCalledTimes(1)

    api.synthetiserChapitre.mockClear()
    api.synthetiserChapitre.mockImplementation(async (textes: string[]) => textes.map(() => wav(100)))
    const r2 = await synthetiserLivre({ ...base, api, projet: r1, signal: new AbortController().signal })
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(2)
    expect(r2.voixAJour).toEqual({ c1: true, c2: true, c3: true })
  })

  it('signal déjà levé : rien n\'est fait', async () => {
    const { api } = fauxApi()
    const ctrl = new AbortController()
    ctrl.abort()
    const r = await synthetiserLivre({ ...base, api, projet: trois(), signal: ctrl.signal })
    expect(api.synthetiserChapitre).not.toHaveBeenCalled()
    expect(r.voixAJour.c1).toBe(false)
  })

  it('refait un chapitre dont le fichier manque malgré voixAJour vrai', async () => {
    const { api, disque } = fauxApi()
    const p = trois()
    p.voixAJour = { c1: true, c2: true, c3: true }
    disque.set(0, Uint8Array.of(9)) // chapitres 1 et 3 présents
    disque.set(2, Uint8Array.of(9))
    await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
    expect(api.synthetiserChapitre).toHaveBeenCalledTimes(1)
    expect(api.ecrireAudioChapitre).toHaveBeenCalledWith('/d', 1, expect.anything())
  })

  it('échec de Piper : erreur numérotée, rien d\'écrit pour ce chapitre, progrès conservés', async () => {
    const { api } = fauxApi()
    api.synthetiserChapitre.mockImplementation(async (textes: string[]) => {
      if (api.synthetiserChapitre.mock.calls.length === 2) throw new Error('Piper a planté')
      return textes.map(() => wav(100))
    })
    const e = await synthetiserLivre({ ...base, api, projet: trois(), signal: new AbortController().signal }).catch((x) => x)
    expect(e).toBeInstanceOf(ErreurSynthese)
    expect(e.message).toBe('Chapitre 2 (Deux) : Piper a planté')
    expect(e.chapitre).toBe(2)
    expect(e.projet.voixAJour).toEqual({ c1: true, c2: false, c3: false })
    expect(api.ecrireAudioChapitre).toHaveBeenCalledTimes(1)
    expect(api.ecrireAudioChapitre).not.toHaveBeenCalledWith('/d', 1, expect.anything())
  })

  it('phrase muette : jamais envoyée, silence de DUREE_MUETTE, WAV remis en face des bonnes phrases', async () => {
    const { api } = fauxApi()
    const p = projet([{ titre: 'Un', textes: ['Bonjour.', '***', 'Salut.'] }])
    const r = await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
    expect(api.synthetiserChapitre).toHaveBeenCalledWith(['Bonjour.', 'Salut.'], 1)
    const [a, m, b] = r.livre.chapitres[0].phrases
    expect(m.fin - m.debut).toBeCloseTo(DUREE_MUETTE, 3)
    expect(a.debut).toBeCloseTo(RETARD_MP3_S, 5)
    expect(a.fin - a.debut).toBeCloseTo(('Bonjour.'.length + 100) / 22050, 4)
    expect(b.fin - b.debut).toBeCloseTo(('Salut.'.length + 100) / 22050, 4)
  })

  it('chapitre entièrement muet : aucun appel à Piper, mais un audio est écrit', async () => {
    const { api } = fauxApi()
    const p = projet([{ titre: 'Un', textes: ['***', '—'] }])
    const r = await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
    expect(api.synthetiserChapitre).not.toHaveBeenCalled()
    expect(api.ecrireAudioChapitre).toHaveBeenCalledTimes(1)
    expect(r.voixAJour.c1).toBe(true)
  })

  it('nombre de WAV différent du nombre envoyé : erreur française nommant le chapitre', async () => {
    const { api } = fauxApi()
    api.synthetiserChapitre.mockResolvedValue([wav(10)])
    const e = await synthetiserLivre({ ...base, api, projet: trois(), signal: new AbortController().signal }).catch((x) => x)
    expect(e).toBeInstanceOf(ErreurSynthese)
    expect(e.message).toMatch(/^Chapitre 1 \(Un\) : /)
    expect(api.ecrireAudioChapitre).not.toHaveBeenCalled()
  })

  it('le texte envoyé est corrigé par la prononciation ; le livre garde le texte d\'origine', async () => {
    const { api } = fauxApi()
    const p = projet([{ titre: 'Un', textes: ['Louis XIVe est venu.'] }])
    p.prononciation = [{ ecrit: 'XIVe', dit: 'quatorzième' }]
    const r = await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
    expect(api.synthetiserChapitre.mock.calls[0][0][0]).toContain('quatorzième')
    expect(r.livre.chapitres[0].phrases[0].texte).toBe('Louis XIVe est venu.')
  })

  it('progression : début puis fin de chaque chapitre traité (chapitre 1-based)', async () => {
    const { api } = fauxApi()
    const progression = vi.fn()
    await synthetiserLivre({ ...base, api, progression, projet: trois(), signal: new AbortController().signal })
    expect(progression.mock.calls.map((c) => c[0])).toEqual([
      { chapitre: 1, phrases: 2, total: 3 }, { chapitre: 1, phrases: 2, total: 3 },
      { chapitre: 2, phrases: 1, total: 3 }, { chapitre: 2, phrases: 1, total: 3 },
      { chapitre: 3, phrases: 2, total: 3 }, { chapitre: 3, phrases: 2, total: 3 },
    ])
  })

  it('lireAudioChapitre qui rejette : erreur numérotée avec le projet accumulé', async () => {
    const { api } = fauxApi()
    api.lireAudioChapitre.mockRejectedValue(new Error('disque illisible'))
    const p = trois()
    p.voixAJour = { c1: false, c2: true, c3: false }
    const e = await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal }).catch((x) => x)
    expect(e).toBeInstanceOf(ErreurSynthese)
    expect(e.message).toBe('Chapitre 2 (Deux) : disque illisible')
    expect(e.chapitre).toBe(2)
    expect(e.projet.voixAJour).toEqual({ c1: true, c2: true, c3: false })
  })

  it.each([[1], [0.8]])('pauses à la vitesse %s : PAUSE_PHRASE/v dans un paragraphe, PAUSE_PARAGRAPHE/v au changement de paragraphe', async (v) => {
    const { api } = fauxApi()
    const p = projet([{ titre: 'Un', textes: ['Un.', 'Deux.', 'Trois.'] }])
    p.livre.chapitres[0].phrases[2].para = 1
    const r = await synthetiserLivre({ ...base, vitesse: v, api, projet: p, signal: new AbortController().signal })
    const [a, b, c] = r.livre.chapitres[0].phrases
    expect(b.debut - a.fin).toBeCloseTo(PAUSE_PHRASE / v, 4)
    expect(c.debut - b.fin).toBeCloseTo(PAUSE_PARAGRAPHE / v, 4)
  })

  it('phrase muette à la vitesse 0,8 : DUREE_MUETTE/0,8', async () => {
    const { api } = fauxApi()
    const p = projet([{ titre: 'Un', textes: ['Bonjour.', '***', 'Salut.'] }])
    const r = await synthetiserLivre({ ...base, vitesse: 0.8, api, projet: p, signal: new AbortController().signal })
    const m = r.livre.chapitres[0].phrases[1]
    expect(m.fin - m.debut).toBeCloseTo(DUREE_MUETTE / 0.8, 3)
  })

  it('encodeur MP3 réel (lamejs) sous jsdom : un chapitre de 2 phrases', async () => {
    const { api, disque } = fauxApi()
    const sinus = (n: number) => enWav16({ echantillons: Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin(i / 10)), frequence: 22050 })
    api.synthetiserChapitre.mockResolvedValue([sinus(11025), sinus(11025)])
    const p = projet([{ titre: 'Un', textes: ['Bonjour.', 'Salut.'] }])
    const r = await synthetiserLivre({ dossier: '/d', vitesse: 1, progression: () => {}, api, projet: p, signal: new AbortController().signal })
    const mp3 = disque.get(0)!
    expect(mp3.length).toBeGreaterThan(500)
    expect(mp3[0]).toBe(0xff)
    expect([0xfb, 0xf3]).toContain(mp3[1])
    for (const ph of r.livre.chapitres[0].phrases) expect(ph.fin).toBeGreaterThan(ph.debut)
    expect(r.voixAJour.c1).toBe(true)
  })

  describe('apresChapitre', () => {
    it('est appelé une fois par chapitre traité avec le projet accumulé, pas pour les chapitres sautés', async () => {
      const { api } = fauxApi()
      const p = trois()
      const vus: string[][] = []
      const apresChapitre = vi.fn((q: ProjetEpub) => { vus.push(Object.entries(q.voixAJour).filter(([, v]) => v).map(([k]) => k)) })
      await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal, apresChapitre })
      expect(vus).toEqual([['c1'], ['c1', 'c2'], ['c1', 'c2', 'c3']])
      apresChapitre.mockClear()
      // Reprise : tout est à jour et sur disque, aucun chapitre traité.
      const fini = await synthetiserLivre({ ...base, api, projet: p, signal: new AbortController().signal })
      await synthetiserLivre({ ...base, api, projet: fini, signal: new AbortController().signal, apresChapitre })
      expect(apresChapitre).not.toHaveBeenCalled()
    })

    it('un chapitre déjà fait est sauté : seul le chapitre refait déclenche le rappel', async () => {
      const { api } = fauxApi()
      const fini = await synthetiserLivre({ ...base, api, projet: trois(), signal: new AbortController().signal })
      const apresChapitre = vi.fn()
      await synthetiserLivre({ ...base, api, projet: { ...fini, voixAJour: { ...fini.voixAJour, c2: false } }, signal: new AbortController().signal, apresChapitre })
      expect(apresChapitre).toHaveBeenCalledTimes(1)
      expect((apresChapitre.mock.calls[0][0] as ProjetEpub).voixAJour.c2).toBe(true)
    })

    it('un rappel qui échoue donne une ErreurSynthese qui garde le projet accumulé', async () => {
      const { api } = fauxApi()
      const apresChapitre = vi.fn(async (q: ProjetEpub) => { if (q.voixAJour.c2) throw new Error('disque plein') })
      const e = await synthetiserLivre({ ...base, api, projet: trois(), signal: new AbortController().signal, apresChapitre }).catch((x) => x)
      expect(e).toBeInstanceOf(ErreurSynthese)
      expect(e.message).toContain('Chapitre 2')
      expect(e.message).toContain('disque plein')
      expect((e as ErreurSynthese).projet.voixAJour).toEqual({ c1: true, c2: true, c3: false })
    })
  })
})
