// Import d'un livre préparé (.zip) : tout est lu et vérifié AVANT la première écriture en base.
import { Unzip, UnzipInflate, strFromU8, type UnzipFile } from 'fflate'
import { dechiffrer, ErreurConteneur, estConteneurChiffre } from '../core/conteneur'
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

/** L'élève a fermé la demande de mot de passe : ce n'est pas une erreur à afficher. */
export class ErreurImportAnnule extends Error {
  constructor() {
    super('Import annulé.')
    this.name = 'ErreurImportAnnule'
  }
}

const ESSAIS = 3
/** Rend le mot de passe saisi, ou null si l'élève annule. `erreur` est le message du dernier essai raté. */
export type DemanderMotDePasse = (essai: number, erreur?: string) => Promise<string | null>

/** Rend le zip en clair : tel quel, ou déchiffré après demande du mot de passe (3 essais). */
async function ouvrirFichier(fichier: Blob, demander?: DemanderMotDePasse): Promise<Blob> {
  const debut = new Uint8Array(await fichier.slice(0, 8).arrayBuffer())
  if (!estConteneurChiffre(debut)) return fichier
  if (!demander) throw new ErreurFormat('Ce livre est protégé par un mot de passe. Ouvrez-le depuis l’écran « Mes livres ».')
  let erreur: string | undefined
  for (let essai = 1; essai <= ESSAIS; essai++) {
    const mdp = await demander(essai, erreur)
    if (mdp === null) throw new ErreurImportAnnule()
    try {
      return await dechiffrer(fichier, mdp)
    } catch (e) {
      if (!(e instanceof ErreurConteneur)) throw e
      if (e.cause_ === 'abime') throw new ErreurFormat('Le fichier est abîmé. Demandez-en un nouveau à votre enseignant.')
      if (e.cause_ === 'version') throw new ErreurFormat('Ce livre a été préparé avec une version plus récente de l’atelier. Demandez à votre enseignant un nouveau fichier.')
      erreur = 'Mot de passe incorrect. Réessayer.'
    }
  }
  throw new ErreurFormat('Mot de passe incorrect. Demandez-le à votre enseignant.')
}

/** Lit, vérifie, puis enregistre. Renvoie l'id du livre. Lève ErreurFormat, ErreurStockage ou ErreurImportAnnule.
 *  Tout est lu et déchiffré avant la première écriture : un échec laisse l'ancienne version du livre. */
export async function importerLivre(bib: Bibliotheque, fichier: Blob, demanderMotDePasse?: DemanderMotDePasse): Promise<string> {
  const { livre, audios } = await lireZipLivre(await ouvrirFichier(fichier, demanderMotDePasse))
  await bib.enregistrer(livre, audios)
  return livre.id
}
