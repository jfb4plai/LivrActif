import { describe, it, expect, vi } from 'vitest'
import { LecteurAudio, phraseA, type AudioLike, type EtatLecteur } from './lecteur-audio'
import type { PhraseIndexee } from '../core/format'

function ph(index: number, audio: number, debut: number, fin: number): PhraseIndexee {
  return { id: `p${index}`, texte: `Phrase ${index}.`, type: 'texte', para: 1, audio, debut, fin, statut: 'source', index, chapitre: 0 }
}
// fichier 0 : [0-2[ [2-5[ [5-9[ ; fichier 1 : [0-4[ [4-8[
const PHRASES = [ph(0, 0, 0, 2), ph(1, 0, 2, 5), ph(2, 0, 5, 9), ph(3, 1, 0, 4), ph(4, 1, 4, 8)]

describe('phraseA', () => {
  const f0 = PHRASES.slice(0, 3)
  it('trouve la phrase qui contient le temps', () => {
    expect(phraseA(f0, 0, 0)).toBe(0)
    expect(phraseA(f0, 0, 2)).toBe(1)
    expect(phraseA(f0, 0, 4.99)).toBe(1)
    expect(phraseA(f0, 0, 8.9)).toBe(2)
  })
  it('rend la dernière phrase après la fin du fichier', () => {
    expect(phraseA(f0, 0, 12)).toBe(2)
  })
  it('rend -1 pour un fichier sans phrase ou avant la première phrase', () => {
    expect(phraseA(f0, 1, 3)).toBe(-1)
    expect(phraseA([ph(0, 0, 1, 2)], 0, 0.5)).toBe(-1)
  })
  it('rend l’index global, pas la position dans le fichier', () => {
    expect(phraseA(PHRASES, 1, 4.5)).toBe(4)
  })
})

class FauxAudio implements AudioLike {
  src = ''
  currentTime = 0
  playbackRate = 1
  preservesPitch = false
  paused = true
  refus: Error | null = null
  play = vi.fn(async () => {
    if (this.refus) throw this.refus
    this.paused = false
  })
  pause = vi.fn(() => { this.paused = true })
  private ecouteurs: Record<string, () => void> = {}
  addEventListener(t: 'ended' | 'error', f: () => void) { this.ecouteurs[t] = f }
  declencher(t: 'ended' | 'error') { this.ecouteurs[t]() }
}

function monter(blobs: Record<number, Blob | undefined> = { 0: new Blob(['a']), 1: new Blob(['b']) }, noms?: string[]) {
  const audio = new FauxAudio()
  let image: (() => void) | null = null
  let annulations = 0
  const revoquees: string[] = []
  let n = 0
  const urls = new Map<Blob, string>()
  const l = new LecteurAudio({
    creerAudio: () => audio,
    urlDe: (b) => { const u = `blob:${++n}`; urls.set(b, u); return u },
    revoquer: (u) => revoquees.push(u),
    planifier: (f) => { image = f; return () => { annulations++; image = null } },
  })
  const phrasesVues: number[] = []
  const etats: Array<[EtatLecteur, string | undefined]> = []
  l.onPhrase((i) => phrasesVues.push(i))
  l.onEtat((e, m) => etats.push([e, m]))
  l.charger(PHRASES, async (i) => blobs[i], noms)
  return { l, audio, phrasesVues, etats, revoquees, urls, image: () => image?.(), imagePlanifiee: () => image !== null, annulations: () => annulations }
}

describe('LecteurAudio', () => {
  it('lire(1) charge le bon fichier, se place au début de la phrase et lance la lecture', async () => {
    const { l, audio, phrasesVues, etats } = monter()
    await l.lire(1)
    expect(audio.src).toBe('blob:1')
    expect(audio.currentTime).toBe(2)
    expect(audio.play).toHaveBeenCalledTimes(1)
    expect(phrasesVues).toEqual([1])
    expect(etats.at(-1)![0]).toBe('lecture')
  })

  it('lire une phrase du second fichier charge l’autre blob et libère l’ancienne URL', async () => {
    const { l, audio, revoquees } = monter()
    await l.lire(0)
    await l.lire(4)
    expect(audio.src).toBe('blob:2')
    expect(audio.currentTime).toBe(4)
    expect(revoquees).toEqual(['blob:1'])
  })

  it('lire dans le même fichier ne recharge pas', async () => {
    const { l, audio } = monter()
    await l.lire(0)
    await l.lire(2)
    expect(audio.src).toBe('blob:1')
    expect(audio.currentTime).toBe(5)
  })

  it('l’index courant suit le temps, sans notifier deux fois le même', async () => {
    const { l, audio, phrasesVues, image } = monter()
    await l.lire(0)
    audio.currentTime = 1; image()
    audio.currentTime = 2.5; image()
    audio.currentTime = 3; image()
    audio.currentTime = 6; image()
    expect(phrasesVues).toEqual([0, 1, 2])
  })

  it('replanifie une image tant que la lecture dure et s’arrête en pause', async () => {
    const { l, audio, image, imagePlanifiee, annulations } = monter()
    await l.lire(0)
    expect(imagePlanifiee()).toBe(true)
    audio.currentTime = 3; image()
    expect(imagePlanifiee()).toBe(true)
    l.pause()
    expect(audio.pause).toHaveBeenCalled()
    expect(annulations()).toBeGreaterThan(0)
    expect(imagePlanifiee()).toBe(false)
  })

  it('fixerVitesse règle la vitesse en conservant la hauteur de la voix', async () => {
    const { l, audio } = monter()
    l.fixerVitesse(0.8)
    expect(audio.playbackRate).toBe(0.8)
    expect(audio.preservesPitch).toBe(true)
  })

  it('la vitesse choisie survit au changement de fichier', async () => {
    const { l, audio } = monter()
    l.fixerVitesse(0.7)
    await l.lire(0)
    audio.playbackRate = 1 // le navigateur remet la vitesse par défaut au chargement d'une source
    await l.lire(3)
    expect(audio.playbackRate).toBe(0.7)
  })

  it('suivante et précédente aux extrémités ne plantent pas', async () => {
    const { l, audio, phrasesVues, etats } = monter()
    await l.lire(0)
    await l.precedente()
    expect(phrasesVues.at(-1)).toBe(0)
    await l.lire(4)
    audio.currentTime = 6
    await l.suivante()
    expect(etats.at(-1)![0]).not.toBe('erreur')
  })

  it('suivante et précédente avancent et reculent d’une phrase', async () => {
    const { l, phrasesVues } = monter()
    await l.lire(1)
    await l.suivante()
    await l.precedente()
    expect(phrasesVues).toEqual([1, 2, 1])
  })

  it('fin de fichier : passe à la première phrase du fichier suivant', async () => {
    const { l, audio, phrasesVues, image } = monter()
    await l.lire(2)
    audio.currentTime = 8; image()
    audio.declencher('ended')
    await vi.waitFor(() => expect(phrasesVues.at(-1)).toBe(3))
    expect(audio.src).toBe('blob:2')
    expect(audio.currentTime).toBe(0)
  })

  it('fin du dernier fichier : arrêt, sans erreur', async () => {
    const { l, audio, etats } = monter()
    await l.lire(4)
    audio.declencher('ended')
    await vi.waitFor(() => expect(etats.at(-1)![0]).toBe('arret'))
  })

  it('play() refusé : message qui dit d’appuyer de nouveau, sans erreur levée', async () => {
    const { l, audio, etats } = monter()
    audio.refus = new DOMException('bloqué', 'NotAllowedError')
    await expect(l.lire(0)).resolves.toBeUndefined()
    const [etat, message] = etats.at(-1)!
    expect(etat).toBe('erreur')
    expect(message).toMatch(/appuyez de nouveau sur lecture/i)
    expect(message).toMatch(/texte/i)
  })

  it('une lecture interrompue (AbortError) n’est pas une erreur', async () => {
    const { l, audio, etats } = monter()
    audio.refus = new DOMException('interrompu', 'AbortError')
    await l.lire(0)
    expect(etats.some(([e]) => e === 'erreur')).toBe(false)
  })

  it('blob absent : erreur qui nomme le fichier audio manquant', async () => {
    const { l, etats, audio } = monter({ 0: new Blob(['a']) }, ['audio/a.mp3', 'audio/b.mp3'])
    await l.lire(3)
    const [etat, message] = etats.at(-1)!
    expect(etat).toBe('erreur')
    expect(message).toContain('audio/b.mp3')
    expect(audio.play).not.toHaveBeenCalled()
  })

  it('blob absent sans noms : nomme le numéro du fichier', async () => {
    const { l, etats } = monter({ 0: new Blob(['a']) })
    await l.lire(3)
    expect(etats.at(-1)![1]).toMatch(/2/)
  })

  it('erreur de décodage du navigateur : message clair', async () => {
    const { l, audio, etats } = monter()
    await l.lire(0)
    audio.declencher('error')
    expect(etats.at(-1)![0]).toBe('erreur')
    expect(etats.at(-1)![1]).toMatch(/audio/i)
  })

  it('lire un index inexistant ne fait rien', async () => {
    const { l, audio } = monter()
    await l.lire(99)
    expect(audio.play).not.toHaveBeenCalled()
  })
})
