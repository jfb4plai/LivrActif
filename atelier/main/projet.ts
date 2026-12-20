// Ce que l'atelier garde sur disque : le projet (écriture atomique) et le journal de transcription.
import { appendFile, mkdir, open, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Projet, ProjetDaisy } from '../../src/core/assemblage'
import type { Journal, Resultat } from '../../src/core/transcription'

/** <racine>/<identifiant nettoyé> : jamais en dehors de la racine, quoi que contienne l'identifiant. */
export function dossierProjet(racine: string, idLivre: string): string {
  const propre = idLivre.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^\.+/, '_').replace(/\.\.+/g, '_')
  return join(racine, propre === '' ? '_' : propre)
}

const fichierProjet = (dossier: string) => join(dossier, 'projet.json')

export async function sauverProjet(dossier: string, p: Projet): Promise<void> {
  await mkdir(dossier, { recursive: true })
  const partiel = `${fichierProjet(dossier)}.partiel`
  await writeFile(partiel, JSON.stringify(p))
  await rename(partiel, fichierProjet(dossier)) // le renommage est atomique : on lit l'ancien ou le nouveau, jamais un demi-fichier
}

export async function lireProjet(dossier: string): Promise<Projet | null> {
  try {
    const brut = JSON.parse(await readFile(fichierProjet(dossier), 'utf8')) as Projet
    // Un projet enregistré avant l'arrivée de l'EPUB n'a pas de `kind` : c'est un projet DAISY.
    return brut.kind === undefined ? { ...(brut as ProjetDaisy), kind: 'daisy-audio' } : brut
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

/** Vrai si le fichier existe, n'est pas vide et ne finit pas par un retour à la ligne (ligne coupée). Ne lit que le dernier octet. */
async function finSansRetour(chemin: string): Promise<boolean> {
  let f
  try {
    f = await open(chemin, 'r')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw e
  }
  try {
    const { size } = await f.stat()
    if (size === 0) return false
    const octet = Buffer.alloc(1)
    await f.read(octet, 0, 1, size - 1)
    return octet[0] !== 0x0a
  } finally {
    await f.close()
  }
}

export function journalFichier(dossier: string): Journal {
  const chemin = join(dossier, 'journal.jsonl')
  const lireBrut = async () => {
    try {
      return await readFile(chemin, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''
      throw e
    }
  }
  return {
    async lire() {
      const resultats: Resultat[] = []
      for (const ligne of (await lireBrut()).split('\n')) {
        if (ligne.trim() === '') continue
        try {
          resultats.push(JSON.parse(ligne) as Resultat)
        } catch {
          // dernière ligne coupée par un arrêt brutal : ignorée
        }
      }
      return resultats
    },
    async ajouter(r) {
      await mkdir(dossier, { recursive: true })
      const prefixe = (await finSansRetour(chemin)) ? '\n' : ''
      await appendFile(chemin, `${prefixe}${JSON.stringify(r)}\n`)
    },
  }
}
