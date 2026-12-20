// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ErreurPiper } from '../../src/core/piper'
import {
  ecrireAudioChapitreMain,
  executerPiper,
  lireAudioChapitreMain,
  lireReglagesPiper,
  memoriserPiper,
  synthetiserChapitreMain,
  trouverPiperConfigure,
} from './piper-ipc'

let racine: string
beforeEach(async () => void (racine = await mkdtemp(join(tmpdir(), 'piper-ipc-'))))
afterEach(async () => rm(racine, { recursive: true, force: true }))

const verifierRacine = (c: string) => {
  if (!c.startsWith(racine)) throw new Error('Chemin non autorisé.')
  return c
}
const wav = (n: number) => new Uint8Array([82, 73, 70, 70, n])
const dossierDe = (args: string[]) => args[args.indexOf('-d') + 1]
const configure = { programme: '/p/piper', modele: '/m/voix.onnx', locuteur: 1 }

describe('réglage Piper', () => {
  it('est mémorisé, relu, et ne supprime ni handy ni sources', async () => {
    const f = join(racine, 'reglages.json')
    await writeFile(f, JSON.stringify({ handy: '/h', sources: ['/s'], dernierDossierExport: '/e' }))
    await memoriserPiper(f, '/p/piper', '/m/voix.onnx', 1)
    expect(await lireReglagesPiper(f)).toEqual({ handy: '/h', sources: ['/s'], dernierDossierExport: '/e', piper: configure })
  })
  it('refuse un locuteur invalide ou des chemins qui ne sont pas du texte', async () => {
    const f = join(racine, 'reglages.json')
    for (const l of [-1, 1.5, NaN]) await expect(memoriserPiper(f, '/p', '/m', l)).rejects.toThrow(/locuteur/i)
    await expect(memoriserPiper(f, 3 as unknown as string, '/m', 0)).rejects.toThrow(/chemin/i)
    await expect(stat(f)).rejects.toThrow()
  })
})

describe('trouverPiperConfigure', () => {
  const existe = (...ok: string[]) => async (c: string) => ok.includes(c)
  it('prend le programme configuré s’il existe', async () => {
    const r = await trouverPiperConfigure({ piper: configure }, 'darwin', { HOME: '/h' }, existe('/p/piper'))
    expect(r).toMatchObject({ programme: '/p/piper', modele: '/m/voix.onnx', locuteur: 1 })
  })
  it('sinon prend le premier emplacement habituel qui existe', async () => {
    const r = await trouverPiperConfigure({ piper: configure }, 'darwin', { HOME: '/h' }, existe('/opt/homebrew/bin/piper'))
    expect(r.programme).toBe('/opt/homebrew/bin/piper')
    expect(r.essais).toContain('/h/livractif-piper/venv312/bin/piper')
  })
  it('renvoie null, locuteur 0 et les essais quand rien n’existe', async () => {
    const r = await trouverPiperConfigure({}, 'darwin', { HOME: '/h' }, existe())
    expect(r).toMatchObject({ programme: null, modele: null, locuteur: 0 })
    expect(r.essais.length).toBeGreaterThan(0)
  })
})

describe('executerPiper', () => {
  it('rend le code et les sorties', async () => {
    const r = await executerPiper(process.execPath, ['-e', 'console.log("ok"); process.exit(3)'], 10_000)
    expect(r).toMatchObject({ code: 3 })
    expect(r.sortie).toContain('ok')
  })
  it('signale un programme absent par ENOENT', async () => {
    await expect(executerPiper(join(racine, 'absent'), [], 5000)).rejects.toMatchObject({ code: 'ENOENT' })
  })
  it('signale le délai par une erreur nommant Piper (cause delai)', async () => {
    const e = await executerPiper(process.execPath, ['-e', 'setTimeout(()=>{}, 20000)'], 300).catch((x) => x)
    expect(e).toMatchObject({ cause_: 'delai' })
    expect(e.message).toMatch(/Piper/)
    expect(e.message).not.toMatch(/Handy/)
  })
})

describe('synthetiserChapitreMain', () => {
  it('rend les WAV dans l’ordre, avec le locuteur du réglage, et supprime le dossier temporaire', async () => {
    let dossier = ''
    let args: string[] = []
    const octets = await synthetiserChapitreMain({
      piper: configure,
      textes: ['Un.', 'Deux.'],
      vitesse: 1,
      executer: async (_c, a) => {
        args = a
        dossier = dossierDe(a)
        await writeFile(join(dossier, 'b.wav'), wav(2))
        await writeFile(join(dossier, 'a.wav'), wav(1))
        return { code: 0, sortie: '', erreur: '' }
      },
    })
    expect(octets.map((o) => o[4])).toEqual([1, 2])
    expect(args[args.indexOf('-s') + 1]).toBe('1')
    expect(await readFile(join(dossier, 'textes.txt'), 'utf8').catch(() => 'absent')).toBe('absent')
    await expect(stat(dossier)).rejects.toThrow()
  })
  it('supprime aussi le dossier temporaire après une erreur', async () => {
    let dossier = ''
    await expect(
      synthetiserChapitreMain({
        piper: configure,
        textes: ['Un.'],
        vitesse: 1,
        executer: async (_c, a) => {
          dossier = dossierDe(a)
          return { code: 1, sortie: '', erreur: 'boum' }
        },
      }),
    ).rejects.toBeInstanceOf(ErreurPiper)
    await expect(stat(dossier)).rejects.toThrow()
  })
  it('demande à l’enseignant d’indiquer Piper et la voix quand rien n’est réglé', async () => {
    await expect(synthetiserChapitreMain({ piper: undefined, textes: ['Un.'], vitesse: 1 })).rejects.toThrow(/Piper.*voix/)
  })
  it('laisse le délai proportionnel au nombre de phrases', async () => {
    let delai = 0
    await synthetiserChapitreMain({
      piper: configure,
      textes: ['Un.', 'Deux.'],
      vitesse: 1,
      executer: async (_c, a, d) => {
        delai = d
        await writeFile(join(dossierDe(a), 'a.wav'), wav(1))
        await writeFile(join(dossierDe(a), 'b.wav'), wav(2))
        return { code: 0, sortie: '', erreur: '' }
      },
    })
    expect(delai).toBe(60_000 + 1_500 * 2)
  })
})

describe('audio des chapitres', () => {
  it('écrit audio/chapitre-001.mp3 (index 0), crée audio/, et relit les mêmes octets', async () => {
    await ecrireAudioChapitreMain(verifierRacine, racine, 0, new Uint8Array([1, 2, 3]))
    expect(await readdir(join(racine, 'audio'))).toEqual(['chapitre-001.mp3'])
    expect([...(await lireAudioChapitreMain(verifierRacine, racine, 0))!]).toEqual([1, 2, 3])
    await ecrireAudioChapitreMain(verifierRacine, racine, 11, new Uint8Array([9]))
    expect(await readdir(join(racine, 'audio'))).toContain('chapitre-012.mp3')
  })
  it('renvoie null pour un chapitre absent', async () => {
    expect(await lireAudioChapitreMain(verifierRacine, racine, 4)).toBeNull()
  })
  it('un écriture interrompue ne laisse aucun fichier final', async () => {
    const e = ecrireAudioChapitreMain(verifierRacine, racine, 0, new Uint8Array([1]), async () => {
      throw new Error('disque plein')
    })
    await expect(e).rejects.toThrow(/disque plein/)
    const noms = await readdir(join(racine, 'audio')).catch(() => [] as string[])
    expect(noms.filter((n) => n === 'chapitre-001.mp3')).toEqual([])
    expect(noms.some((n) => n.endsWith('.tmp'))).toBe(false)
  })
  it('une écriture interrompue ne détruit pas le MP3 déjà là', async () => {
    await ecrireAudioChapitreMain(verifierRacine, racine, 0, new Uint8Array([7]))
    await ecrireAudioChapitreMain(verifierRacine, racine, 0, new Uint8Array([8]), async () => {
      throw new Error('coupure')
    }).catch(() => undefined)
    expect([...(await lireAudioChapitreMain(verifierRacine, racine, 0))!]).toEqual([7])
  })
  it('refuse un dossier hors des chemins autorisés et un index invalide', async () => {
    await expect(ecrireAudioChapitreMain(verifierRacine, '/etc', 0, new Uint8Array([1]))).rejects.toThrow(/non autorisé/)
    await expect(lireAudioChapitreMain(verifierRacine, '/etc', 0)).rejects.toThrow(/non autorisé/)
    for (const c of [-1, 1.5, NaN]) await expect(lireAudioChapitreMain(verifierRacine, racine, c)).rejects.toThrow(/chapitre/i)
  })
})
