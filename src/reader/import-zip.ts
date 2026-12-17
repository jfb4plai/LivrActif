// Import d'un livre préparé (.zip) : tout est lu et vérifié AVANT la première écriture en base.
import { Unzip, UnzipInflate, strFromU8, type UnzipFile } from 'fflate'
import { ErreurFormat, validerLivre, type Livre } from '../core/format'
import type { Bibliotheque } from './bibliotheque'

const MORCEAU = 4 * 1024 * 1024
const ABIME = 'Le livre n’a pas pu être lu : fichier abîmé ou incomplet. Demandez à votre enseignant de vous le renvoyer.'

/** Une archive complète se termine par la signature « fin de répertoire central » (PK 05 06). */
async function seTermineProprement(fichier: Blob): Promise<boolean> {
  const fin = new Uint8Array(await fichier.slice(Math.max(0, fichier.size - 65557)).arrayBuffer())
  for (let i = fin.length - 22; i >= 0; i--) {
    if (fin[i] === 0x50 && fin[i + 1] === 0x4b && fin[i + 2] === 5 && fin[i + 3] === 6) return true
  }
  return false
}

export async function lireZipLivre(fichier: Blob): Promise<{ livre: Livre; audios: Blob[] }> {
  if (fichier.size === 0 || !(await seTermineProprement(fichier))) throw new ErreurFormat(ABIME)

  const entrees = new Map<string, Uint8Array[]>()
  const terminees = new Set<string>()
  let erreur: unknown = null

  const unzip = new Unzip()
  unzip.register(UnzipInflate)
  unzip.onfile = (f: UnzipFile) => {
    // On ne garde que livre.json et audio/* : le reste de l'archive est ignoré sans être décompressé.
    if (f.name !== 'livre.json' && !f.name.startsWith('audio/')) return
    const morceaux: Uint8Array[] = []
    entrees.set(f.name, morceaux)
    f.ondata = (err, chunk, final) => {
      if (err) {
        erreur = err
        return
      }
      morceaux.push(chunk)
      if (final) terminees.add(f.name)
    }
    f.start()
  }

  try {
    for (let debut = 0; debut < fichier.size; debut += MORCEAU) {
      const bloc = new Uint8Array(await fichier.slice(debut, debut + MORCEAU).arrayBuffer())
      unzip.push(bloc, debut + MORCEAU >= fichier.size)
      if (erreur) break
    }
  } catch (e) {
    erreur = e
  }
  if (erreur || [...entrees.keys()].some((nom) => !terminees.has(nom))) throw new ErreurFormat(ABIME)

  const json = entrees.get('livre.json')
  if (!json) throw new ErreurFormat('Ce fichier ne contient pas de livre.json : ce n’est pas un livre LivrActif.')
  let brut: unknown
  try {
    brut = JSON.parse(strFromU8(concat(json)))
  } catch {
    throw new ErreurFormat('Le fichier livre.json de ce livre est illisible.')
  }
  const livre = validerLivre(brut)

  const audios = livre.audios.map((chemin) => {
    const morceaux = entrees.get(chemin)
    if (!morceaux) throw new ErreurFormat(`Le fichier audio ${chemin} manque dans ce livre.`)
    return new Blob(morceaux as BlobPart[], { type: 'audio/mpeg' })
  })
  return { livre, audios }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const sortie = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    sortie.set(p, o)
    o += p.length
  }
  return sortie
}

/** Lit, vérifie, puis enregistre. Renvoie l'id du livre. Lève ErreurFormat ou ErreurStockage. */
export async function importerLivre(bib: Bibliotheque, fichier: Blob): Promise<string> {
  const { livre, audios } = await lireZipLivre(fichier)
  await bib.enregistrer(livre, audios)
  return livre.id
}
