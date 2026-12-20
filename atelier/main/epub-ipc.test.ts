import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { lireEpubDisque } from './epub-ipc'

let dossier = ''
afterEach(async () => { if (dossier) await rm(dossier, { recursive: true, force: true }) })

describe('lireEpubDisque', () => {
  it('renvoie le nom sans dossier et les octets', async () => {
    dossier = await mkdtemp(join(tmpdir(), 'epub-'))
    await writeFile(join(dossier, 'livre.epub'), new Uint8Array([1, 2, 3]))
    const r = await lireEpubDisque(join(dossier, 'livre.epub'))
    expect(r.nom).toBe('livre.epub')
    expect([...r.octets]).toEqual([1, 2, 3])
    expect(JSON.stringify(r)).not.toContain(dossier)
  })
})
