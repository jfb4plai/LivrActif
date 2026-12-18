import { describe, it, expect, vi } from 'vitest'
import { candidatsHandy, ErreurHandy, MODELES, transcrireClip, trouverHandy, type Executer } from './handy'

const ok = (sortie: string): Executer => vi.fn(async () => ({ code: 0, sortie, erreur: '' }))
const base = { handy: '/h/handy', wav: '/t/a.wav', moteur: 'parakeet' as const, delaiMs: 5000 }

describe('transcrireClip', () => {
  it('appelle Handy avec le bon modèle et lit la dernière ligne JSON', async () => {
    const executer = ok('chargement du modèle...\n{"text":"vieux"}\nIl dort. \n{"text":"  Il dort.  "}\n')
    expect(await transcrireClip({ ...base, executer })).toBe('Il dort.')
    expect(executer).toHaveBeenCalledWith('/h/handy', ['--transcribe-file', '/t/a.wav', '--model', MODELES.parakeet, '--json'], 5000)
  })
  it('utilise le modèle Whisper pour le second avis', async () => {
    const executer = ok('{"text":"x"}')
    await transcrireClip({ ...base, moteur: 'whisper', executer })
    expect(vi.mocked(executer).mock.calls[0][1]).toContain(MODELES.whisper)
    expect(MODELES.whisper).not.toBe(MODELES.parakeet)
  })
  it('un texte vide n’est pas une erreur', async () => {
    expect(await transcrireClip({ ...base, executer: ok('{"text":""}') })).toBe('')
  })
  it('sortie sans JSON : erreur de cause sortie', async () => {
    const e = await transcrireClip({ ...base, executer: ok('rien') }).catch((x) => x)
    expect(e).toBeInstanceOf(ErreurHandy)
    expect(e.cause_).toBe('sortie')
  })
  it('JSON sans champ text : erreur de cause sortie', async () => {
    const e = await transcrireClip({ ...base, executer: ok('{"autre":1}') }).catch((x) => x)
    expect(e.cause_).toBe('sortie')
  })
  it('code non nul : echec avec la fin de stderr', async () => {
    const executer: Executer = async () => ({ code: 1, sortie: '', erreur: 'a\nb\nmodèle introuvable' })
    const e = await transcrireClip({ ...base, executer }).catch((x) => x)
    expect(e.cause_).toBe('echec')
    expect(e.message).toContain('modèle introuvable')
  })
  it('délai dépassé : cause delai', async () => {
    const executer: Executer = async () => {
      throw new ErreurHandy('trop long', 'delai')
    }
    expect((await transcrireClip({ ...base, executer }).catch((x) => x)).cause_).toBe('delai')
  })
  it('exécutable absent : cause introuvable', async () => {
    const executer: Executer = async () => {
      throw Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' })
    }
    expect((await transcrireClip({ ...base, executer }).catch((x) => x)).cause_).toBe('introuvable')
  })
})

describe('trouverHandy', () => {
  it('rend le premier candidat qui existe, sinon null', async () => {
    expect(await trouverHandy(['/a', '/b', '/c'], async (c) => c !== '/a')).toBe('/b')
    expect(await trouverHandy(['/a'], async () => false)).toBeNull()
    expect(await trouverHandy([], async () => true)).toBeNull()
  })
})

describe('candidatsHandy', () => {
  it('Mac : disque monté, Applications, AppTranslocation', async () => {
    const c = await candidatsHandy('darwin', {}, async (m) => (m.includes('AppTranslocation') ? ['/private/var/folders/x/y/T/AppTranslocation/Z/d/Handy.app/Contents/MacOS/handy'] : []))
    expect(c).toContain('/Volumes/Handy/Handy.app/Contents/MacOS/handy')
    expect(c).toContain('/Applications/Handy.app/Contents/MacOS/handy')
    expect(c).toContain('/private/var/folders/x/y/T/AppTranslocation/Z/d/Handy.app/Contents/MacOS/handy')
  })
  it('Windows : LOCALAPPDATA et ProgramFiles, variables absentes ignorées', async () => {
    const c = await candidatsHandy('win32', { LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local', ProgramFiles: 'C:\\Program Files' }, async () => [])
    expect(c).toContain('C:\\Users\\a\\AppData\\Local\\Handy\\handy.exe')
    expect(c).toContain('C:\\Program Files\\Handy\\handy.exe')
    expect(await candidatsHandy('win32', {}, async () => [])).toEqual([])
  })
})
