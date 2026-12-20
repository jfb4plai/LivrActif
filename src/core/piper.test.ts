import { describe, expect, it } from 'vitest'
import { enWav16 } from './audio-clip'
import { ErreurHandy } from './handy'
import { candidatsPiper, ErreurPiper, estMuet, lireWav, synthetiserLot, type ExecuterPiper } from './piper'

const wav = (n: number) => enWav16({ echantillons: new Float32Array(n).fill(0.1), frequence: 22050 })

function base(over: Partial<Parameters<typeof synthetiserLot>[0]> = {}) {
  const ecrits: Record<string, string> = {}
  const appels: { cmd: string; args: string[]; delai: number }[] = []
  const o = {
    piper: '/p/piper',
    modele: '/m/fr.onnx',
    locuteur: 0,
    textes: ['Un.', 'Deux.', 'Trois.'],
    vitesse: 1,
    dossier: '/tmp/lot',
    executer: (async (cmd, args, delai) => {
      appels.push({ cmd, args, delai })
      return { code: 0, sortie: '', erreur: '' }
    }) as ExecuterPiper,
    ecrireTexte: async (c: string, t: string) => void (ecrits[c] = t),
    lireDossier: async () => [
      { nom: '2.wav', octets: wav(20) },
      { nom: 'textes.txt', octets: new Uint8Array(3) },
      { nom: '1.wav', octets: wav(10) },
      { nom: '3.wav', octets: wav(30) },
    ],
    delaiMs: 1000,
    ...over,
  }
  return { o, ecrits, appels }
}

describe('estMuet', () => {
  it.each(['***', '—', '', '   ', '😀'])('muet : %j', (t) => expect(estMuet(t)).toBe(true))
  it.each(['Oui.', '1914'])('non muet : %j', (t) => expect(estMuet(t)).toBe(false))
})

describe('candidatsPiper', () => {
  it('darwin', () => {
    expect(candidatsPiper('darwin', { HOME: '/Users/a' })).toEqual([
      '/Users/a/livractif-piper/venv312/bin/piper',
      '/opt/homebrew/bin/piper',
      '/usr/local/bin/piper',
    ])
  })
  it('win32 saute les variables absentes', () => {
    expect(candidatsPiper('win32', { LOCALAPPDATA: 'C:\\L' })).toEqual(['C:\\L\\livractif-piper\\venv\\Scripts\\piper.exe'])
  })
})

describe('synthetiserLot', () => {
  it('rend les WAV dans l’ordre des noms, sans textes.txt', async () => {
    const { o } = base()
    const r = await synthetiserLot(o)
    expect(r.map((x) => lireWav(x).echantillons.length)).toEqual([10, 20, 30])
  })
  it('construit la ligne de commande et écrit une phrase par ligne', async () => {
    const { o, ecrits, appels } = base({ textes: ['a\nb', ' c\t d ', 'e'], vitesse: 1.5 })
    await synthetiserLot(o)
    expect(appels[0]).toEqual({
      cmd: '/p/piper',
      args: ['-m', '/m/fr.onnx', '-s', '0', '--length-scale', '0.667', '-i', '/tmp/lot/textes.txt', '-d', '/tmp/lot'],
      delai: 1000,
    })
    expect(ecrits['/tmp/lot/textes.txt']).toBe('a b\nc d\ne')
  })
  it('accepte un séparateur Windows', async () => {
    const { o, appels } = base({ separateur: '\\', dossier: 'C:\\lot' })
    await synthetiserLot(o)
    expect(appels[0].args).toContain('C:\\lot\\textes.txt')
  })
  it('texte vide après nettoyage : sortie, avec l’indice', async () => {
    const { o } = base({ textes: ['Un.', ' \n '] })
    await expect(synthetiserLot(o)).rejects.toMatchObject({ cause_: 'sortie', message: expect.stringContaining('2') })
  })
  it('nombre de WAV différent : sortie avec les deux nombres', async () => {
    const { o } = base({ textes: ['a', 'b'] })
    const e = await synthetiserLot(o).catch((x) => x)
    expect(e).toBeInstanceOf(ErreurPiper)
    expect(e.cause_).toBe('sortie')
    expect(e.message).toContain('3')
    expect(e.message).toContain('2')
  })
  it('ENOENT : introuvable', async () => {
    const { o } = base({ executer: async () => Promise.reject(Object.assign(new Error('x'), { code: 'ENOENT' })) })
    const e = await synthetiserLot(o).catch((x) => x)
    expect(e.cause_).toBe('introuvable')
    expect(e.message).toContain('/p/piper')
  })
  it('autre erreur de démarrage : echec', async () => {
    const { o } = base({ executer: async () => Promise.reject(new Error('boum')) })
    expect((await synthetiserLot(o).catch((x) => x)).cause_).toBe('echec')
  })
  it('délai dépassé signalé par l’exécuteur : delai', async () => {
    const { o } = base({ executer: async () => Promise.reject(new ErreurHandy('trop long', 'delai')) })
    expect((await synthetiserLot(o).catch((x) => x)).cause_).toBe('delai')
  })
  it('modèle absent : modele', async () => {
    const { o } = base({ executer: async () => ({ code: 1, sortie: '', erreur: 'FileNotFoundError: No such file or directory' }) })
    expect((await synthetiserLot(o).catch((x) => x)).cause_).toBe('modele')
  })
  it('modèle cité dans l’erreur : modele', async () => {
    const { o } = base({ executer: async () => ({ code: 1, sortie: '', erreur: 'cannot load /m/fr.onnx' }) })
    expect((await synthetiserLot(o).catch((x) => x)).cause_).toBe('modele')
  })
  it('autre code non nul : echec', async () => {
    const { o } = base({ executer: async () => ({ code: 2, sortie: '', erreur: 'segfault' }) })
    expect((await synthetiserLot(o).catch((x) => x)).cause_).toBe('echec')
  })
})

describe('synthetiserLot : entrées et disque', () => {
  it.each([0, -1, NaN, Infinity])('vitesse invalide %s : echec avant lancement', async (v) => {
    const { o, appels } = base({ vitesse: v })
    const e = await synthetiserLot(o).catch((x) => x)
    expect(e).toBeInstanceOf(ErreurPiper)
    expect(e.cause_).toBe('echec')
    expect(e.message).toContain('vitesse invalide')
    expect(appels.length).toBe(0)
  })
  it.each([-1, 0.5])('locuteur invalide %s : echec', async (l) => {
    const { o, appels } = base({ locuteur: l })
    expect((await synthetiserLot(o).catch((x) => x)).cause_).toBe('echec')
    expect(appels.length).toBe(0)
  })
  it('ecrireTexte en erreur : echec en français', async () => {
    const { o } = base({ ecrireTexte: async () => Promise.reject(new Error('ENOSPC: no space left')) })
    const e = await synthetiserLot(o).catch((x) => x)
    expect(e.cause_).toBe('echec')
    expect(e.message).toContain('écriture impossible dans /tmp/lot')
    expect(e.message).toContain('ENOSPC')
  })
  it('lireDossier en erreur : echec en français', async () => {
    const { o } = base({ lireDossier: async () => Promise.reject(new Error('EACCES')) })
    const e = await synthetiserLot(o).catch((x) => x)
    expect(e.cause_).toBe('echec')
    expect(e.message).toContain('lecture impossible dans /tmp/lot')
  })
})

describe('lireWav', () => {
  it('relit un WAV fabriqué par enWav16', () => {
    const e = new Float32Array([0, 0.5, -0.5, 1, -1])
    const p = lireWav(enWav16({ echantillons: e, frequence: 22050 }))
    expect(p.frequence).toBe(22050)
    expect(p.echantillons.length).toBe(5)
    e.forEach((x, i) => expect(p.echantillons[i]).toBeCloseTo(x, 3))
  })
  it('saute un chunk inconnu avec octet de bourrage', () => {
    const b = enWav16({ echantillons: new Float32Array([0.5, -0.5]), frequence: 16000 })
    const extra = new Uint8Array([...'LIST'].map((c) => c.charCodeAt(0)).concat([3, 0, 0, 0, 1, 2, 3, 0]))
    const o = new Uint8Array(b.length + extra.length)
    o.set(b.subarray(0, 36)); o.set(extra, 36); o.set(b.subarray(36), 36 + extra.length)
    const p = lireWav(o)
    expect(p.frequence).toBe(16000)
    expect(p.echantillons.length).toBe(2)
  })
  it('refuse un WAV tronqué, lit le complet', () => {
    const b = enWav16({ echantillons: new Float32Array(10).fill(0.2), frequence: 22050 })
    expect(lireWav(b).echantillons.length).toBe(10)
    const e = (() => { try { lireWav(b.subarray(0, b.length - 3)) } catch (x) { return x as ErreurPiper } })()
    expect(e).toBeInstanceOf(ErreurPiper)
    expect(e!.cause_).toBe('sortie')
    expect(e!.message).toContain('WAV tronqué : le bloc data annonce 20 octets, il n’en reste que 17')
  })
  it('refuse en-tête invalide, vide, stéréo', () => {
    expect(() => lireWav(new Uint8Array(10))).toThrow(ErreurPiper)
    expect(() => lireWav(new Uint8Array(100))).toThrow(ErreurPiper)
    expect(() => lireWav(enWav16({ echantillons: new Float32Array(0), frequence: 22050 }))).toThrow(/vide/)
    const st = enWav16({ echantillons: new Float32Array(4), frequence: 22050 })
    st[22] = 2
    expect(() => lireWav(st)).toThrow(ErreurPiper)
  })
})
