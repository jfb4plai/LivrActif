// Côté processus principal : lancer Handy (jamais de réseau), retrouver son emplacement.
import { execFile } from 'node:child_process'
import { access, readdir } from 'node:fs/promises'
import { ErreurHandy, type Executer } from '../../src/core/handy'

export const executerHandy: Executer = (cmd, args, delaiMs) =>
  new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: delaiMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, sortie, erreur) => {
      if (err) {
        const e = err as NodeJS.ErrnoException & { killed?: boolean; code?: number | string }
        if (e.code === 'ENOENT') return reject(Object.assign(new Error(e.message), { code: 'ENOENT' }))
        if (e.killed) return reject(new ErreurHandy(`Handy n’a pas répondu en ${Math.round(delaiMs / 1000)} s.`, 'delai'))
        if (typeof e.code === 'number') return resolve({ code: e.code, sortie, erreur })
        return reject(err)
      }
      resolve({ code: 0, sortie, erreur })
    })
  })

export const fichierExiste = (c: string) => access(c).then(() => true, () => false)

/** Glob minimal : seul « * » remplace un segment entier du chemin. */
export async function globSimple(motif: string): Promise<string[]> {
  const segments = motif.split('/')
  let courants = [segments[0] === '' ? '/' : segments[0]]
  for (const seg of segments.slice(1)) {
    const suivants: string[] = []
    for (const base of courants) {
      if (seg === '*') {
        try {
          for (const nom of await readdir(base)) suivants.push(`${base === '/' ? '' : base}/${nom}`)
        } catch {
          // dossier illisible : ignoré
        }
      } else suivants.push(`${base === '/' ? '' : base}/${seg}`)
    }
    courants = suivants
  }
  const trouves: string[] = []
  for (const c of courants) if (await fichierExiste(c)) trouves.push(c)
  return trouves
}
