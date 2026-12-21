// Stockage local des livres (IndexedDB). Rien ne quitte l'appareil.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { aplatirPhrases, compterARelire, type Livre } from '../core/format'
import type { Annotation, ContenuNote } from './annotations'

export interface ResumeLivre {
  id: string
  titre: string
  auteur: string
  octets: number
  importeLe: number
  nbARelire: number
  dureeSecondes: number
}

export interface Avancement {
  nbNotes: number
  /** Absent tant que le livre n'est pas commencé. */
  lu?: { numeroChapitre: number; pourcent: number }
}

export interface Reprise {
  id: string
  titre: string
  numeroChapitre: number
  titreChapitre: string
  /** Part des phrases situées avant la position, de 0 à 100. */
  pourcent: number
}

export class ErreurStockage extends Error {
  octetsManquants?: number
  constructor(message: string, octetsManquants?: number) {
    super(message)
    this.name = 'ErreurStockage'
    this.octetsManquants = octetsManquants
  }
}

interface EnregistrementLivre {
  id: string
  livre: Livre
  position: string | null
  /** Index des chapitres lus de suite jusqu'à leur dernière phrase (absent sur les livres importés avant cet ajout). */
  chapitresLus?: number[]
  /** Date du dernier enregistrement de position (absente sur les livres lus avant cet ajout). */
  lectureLe?: number
  resume: ResumeLivre
}

interface Schema extends DBSchema {
  livres: { key: string; value: EnregistrementLivre }
  audios: { key: [string, number]; value: Blob }
  annotations: { key: number; value: Annotation; indexes: { parLivre: string } }
}

function duree(livre: Livre): number {
  const parAudio = new Map<number, number>()
  for (const c of livre.chapitres) for (const p of c.phrases) parAudio.set(p.audio, Math.max(parAudio.get(p.audio) ?? 0, p.fin))
  let total = 0
  for (const v of parAudio.values()) total += v
  return total
}

const bornesAudios = (id: string) => IDBKeyRange.bound([id, -Infinity], [id, Infinity])

export class Bibliotheque {
  private constructor(private readonly db: IDBPDatabase<Schema>) {}

  static async ouvrir(nom = 'livractif'): Promise<Bibliotheque> {
    const db = await openDB<Schema>(nom, 1, {
      upgrade(base) {
        base.createObjectStore('livres', { keyPath: 'id' })
        base.createObjectStore('audios')
        const a = base.createObjectStore('annotations', { keyPath: 'id', autoIncrement: true })
        a.createIndex('parLivre', 'livreId')
      },
    })
    return new Bibliotheque(db)
  }

  /** Accès interne pour les modules de stockage voisins (annotations). */
  get base(): IDBPDatabase<Schema> {
    return this.db
  }

  async lister(): Promise<ResumeLivre[]> {
    const tous = await this.db.getAll('livres')
    return tous.map((e) => e.resume).sort((a, b) => b.importeLe - a.importeLe)
  }

  /** Une seule transaction : en cas d'échec, l'ancienne version (s'il y en avait une) reste intacte. */
  async enregistrer(livre: Livre, audios: Blob[]): Promise<void> {
    if (audios.length !== livre.audios.length) {
      throw new ErreurStockage('Le nombre de fichiers audio ne correspond pas au livre.')
    }
    const octets = audios.reduce((n, b) => n + b.size, 0)
    const tx = this.db.transaction(['livres', 'audios'], 'readwrite')
    try {
      const ancien = await tx.objectStore('livres').get(livre.id)
      await tx.objectStore('audios').delete(bornesAudios(livre.id))
      for (const [i, blob] of audios.entries()) await tx.objectStore('audios').put(blob, [livre.id, i])
      const existe = ancien?.position ? aplatirPhrases(livre).some((p) => p.id === ancien.position) : false
      await tx.objectStore('livres').put({
        id: livre.id,
        livre,
        position: existe ? ancien!.position : null,
        chapitresLus: ancien?.chapitresLus,
        lectureLe: ancien?.lectureLe,
        resume: {
          id: livre.id,
          titre: livre.titre,
          auteur: livre.auteur,
          octets,
          importeLe: Date.now(),
          nbARelire: compterARelire(livre),
          dureeSecondes: duree(livre),
        },
      })
      await tx.done
    } catch (e) {
      try {
        tx.abort()
      } catch {
        /* déjà terminée */
      }
      await tx.done.catch(() => undefined)
      throw await versErreurStockage(e, octets)
    }
  }

  async livre(id: string): Promise<Livre | undefined> {
    return (await this.db.get('livres', id))?.livre
  }

  async audio(id: string, index: number): Promise<Blob | undefined> {
    return this.db.get('audios', [id, index])
  }

  async position(id: string): Promise<string | null> {
    return (await this.db.get('livres', id))?.position ?? null
  }

  async enregistrerPosition(id: string, phraseId: string): Promise<void> {
    const tx = this.db.transaction('livres', 'readwrite')
    const e = await tx.store.get(id)
    if (e) await tx.store.put({ ...e, position: phraseId, lectureLe: Date.now() })
    await tx.done
  }

  /** Pour les cartes de « Mes livres » : où l'élève en est et combien de notes il a, par livre. */
  async avancements(): Promise<Map<string, Avancement>> {
    const [livres, annotations] = await Promise.all([this.db.getAll('livres'), this.db.getAll('annotations')])
    const notes = new Map<string, number>()
    for (const a of annotations) if (a.type === 'note') notes.set(a.livreId, (notes.get(a.livreId) ?? 0) + 1)
    return new Map(
      livres.map((e) => {
        const phrases = aplatirPhrases(e.livre)
        const p = phrases.find((x) => x.id === e.position)
        const lu = p && { numeroChapitre: p.chapitre + 1, pourcent: Math.round((p.index / phrases.length) * 100) }
        return [e.id, { nbNotes: notes.get(e.id) ?? 0, lu }]
      }),
    )
  }

  /** Le livre à reprendre : celui dont la position a été enregistrée en dernier. */
  async reprise(): Promise<Reprise | null> {
    const tous = (await this.db.getAll('livres')).filter((e) => e.position !== null)
    if (tous.length === 0) return null
    const e = tous.reduce((a, b) => ((b.lectureLe ?? 0) > (a.lectureLe ?? 0) ? b : a))
    const phrases = aplatirPhrases(e.livre)
    const p = phrases.find((x) => x.id === e.position)
    if (!p) return null
    return {
      id: e.id,
      titre: e.livre.titre,
      numeroChapitre: p.chapitre + 1,
      titreChapitre: e.livre.chapitres[p.chapitre].titre,
      pourcent: Math.round((p.index / phrases.length) * 100),
    }
  }

  async chapitresLus(id: string): Promise<number[]> {
    return (await this.db.get('livres', id))?.chapitresLus ?? []
  }

  async marquerChapitreLu(id: string, chapitre: number): Promise<void> {
    const tx = this.db.transaction('livres', 'readwrite')
    const e = await tx.store.get(id)
    if (e && !(e.chapitresLus ?? []).includes(chapitre)) {
      await tx.store.put({ ...e, chapitresLus: [...(e.chapitresLus ?? []), chapitre].sort((a, b) => a - b) })
    }
    await tx.done
  }

  async ajouterAnnotation(a: Omit<Annotation, 'id' | 'creeLe'>): Promise<number> {
    // `id` est attribué par la base à l'insertion.
    return this.db.add('annotations', { ...a, creeLe: Date.now() } as Annotation)
  }

  /** Triées par création. */
  async annotations(livreId: string): Promise<Annotation[]> {
    const toutes = await this.db.getAllFromIndex('annotations', 'parLivre', livreId)
    return toutes.sort((x, y) => x.creeLe - y.creeLe || x.id - y.id)
  }

  /** Remplace le texte et la voix : un champ absent est effacé. Identifiant inconnu : rien n'est créé. */
  async modifierAnnotation(id: number, { texte, voix }: ContenuNote): Promise<void> {
    const tx = this.db.transaction('annotations', 'readwrite')
    const a = await tx.store.get(id)
    if (a) {
      const { texte: _texte, voix: _voix, ...reste } = a
      await tx.store.put({ ...reste, ...(texte !== undefined && { texte }), ...(voix && { voix }) })
    }
    await tx.done
  }

  async supprimerAnnotation(id: number): Promise<void> {
    await this.db.delete('annotations', id)
  }

  /** Supprime le livre, ses audios et ses annotations. */
  async supprimer(id: string): Promise<void> {
    const tx = this.db.transaction(['livres', 'audios', 'annotations'], 'readwrite')
    await tx.objectStore('livres').delete(id)
    await tx.objectStore('audios').delete(bornesAudios(id))
    const index = tx.objectStore('annotations').index('parLivre')
    for (let c = await index.openCursor(IDBKeyRange.only(id)); c; c = await c.continue()) await c.delete()
    await tx.done
  }
}

async function versErreurStockage(e: unknown, octetsNecessaires: number): Promise<Error> {
  const nom = (e as { name?: string } | null)?.name
  if (nom !== 'QuotaExceededError') {
    return e instanceof Error ? e : new ErreurStockage('Le livre n’a pas pu être enregistré sur cet appareil.')
  }
  let manquants: number | undefined
  try {
    const est = await navigator.storage?.estimate?.()
    if (est?.quota !== undefined && est.usage !== undefined) manquants = Math.max(0, octetsNecessaires - (est.quota - est.usage))
  } catch {
    /* estimation indisponible */
  }
  const detail = manquants !== undefined ? ` Il manque environ ${Math.ceil(manquants / 1e6)} Mo.` : ''
  return new ErreurStockage(`Il n’y a pas assez de place sur cet appareil pour ce livre.${detail} Supprime un livre ou des fichiers, puis recommence.`, manquants)
}
