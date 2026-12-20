// Fabrique le fichier livre (.zip, format 1), protégé par mot de passe si demandé.
import type { Projet } from '../../src/core/assemblage'
import { chiffrer } from '../../src/core/conteneur'
import { validerLivre } from '../../src/core/format'
import { construireZip } from '../../src/core/zip'

export async function exporterLivre(o: {
  projet: Projet
  lireAudio(nom: string): Promise<Uint8Array>
  destinataire?: string
  motDePasse?: string
  progression?(faits: number, total: number): void
}): Promise<Blob> {
  if (o.projet.kind !== 'daisy-audio') throw new Error('Export EPUB : pas encore disponible.')
  const livre = validerLivre({ ...o.projet.livre, ...(o.destinataire ? { destinataire: o.destinataire } : {}) })
  const audios: Uint8Array[] = []
  for (const [i, nom] of o.projet.daisy.fichiers.entries()) {
    try {
      audios.push(await o.lireAudio(nom))
    } catch (e) {
      throw new Error(`Le fichier audio ${nom} n’a pas pu être lu (${(e as Error).message}).`)
    }
    o.progression?.(i + 1, o.projet.daisy.fichiers.length)
  }
  const zip = new Blob([construireZip(livre, audios) as BlobPart], { type: 'application/zip' })
  return o.motDePasse ? chiffrer(zip, o.motDePasse) : zip
}

const slug = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** `<titre court>-<code>.zip`, sans accent ni espace. Le titre court s'arrête au premier tiret long, deux-points ou « - ». */
export function nomDeFichier(titre: string, code: string): string {
  const court = slug(titre.split(/\s[-–—]\s|\s?:\s/)[0]).toLowerCase().slice(0, 28).replace(/-+$/, '') || 'livre'
  const c = slug(code)
  return `${court}${c ? `-${c}` : ''}.zip`
}
