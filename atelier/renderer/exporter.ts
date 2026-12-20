// Fabrique le fichier livre (.zip, format 1), protégé par mot de passe si demandé.
import type { Projet } from '../../src/core/assemblage'
import { chiffrer } from '../../src/core/conteneur'
import { validerLivre, type Livre } from '../../src/core/format'
import { construireZip } from '../../src/core/zip'

export const MESSAGE_DROITS = 'Confirmez que vous avez le droit de transformer et de partager ce livre.'
const ATTRIBUTION_UPMC = 'voix upmc Jessica / Pierre (CC BY-SA 4.0), via Piper'

/** Nom de la voix inscrit dans le livre ; la voix upmc impose son attribution (CC BY-SA). */
export const voixDuLivre = (voix: string): string => (/upmc/i.test(voix) ? `${voix} — ${ATTRIBUTION_UPMC}` : voix)

interface OptionsExport {
  projet: Projet
  /** DAISY : lit un fichier audio de la source. */
  lireAudio?(nom: string): Promise<Uint8Array>
  /** EPUB : lit le MP3 du chapitre `i` (0-based) fabriqué dans `dossier`. */
  lireAudioChapitre?(dossier: string, i: number): Promise<Uint8Array | null>
  dossier?: string
  /** EPUB : l'enseignant a confirmé son droit de transformer et partager le livre. */
  droitsConfirmes?: boolean
  destinataire?: string
  motDePasse?: string
  progression?(faits: number, total: number): void
}

export async function exporterLivre(o: OptionsExport): Promise<Blob> {
  const { projet } = o
  const livre = validerLivre({ ...projet.livre, ...(o.destinataire ? { destinataire: o.destinataire } : {}) })
  const audios: Uint8Array[] = []
  if (projet.kind === 'daisy-audio') {
    if (!o.lireAudio) throw new Error('Export : lecture des fichiers audio non fournie.')
    for (const [i, nom] of projet.daisy.fichiers.entries()) {
      try {
        audios.push(await o.lireAudio(nom))
      } catch (e) {
        throw new Error(`Le fichier audio ${nom} n’a pas pu être lu (${(e as Error).message}).`)
      }
      o.progression?.(i + 1, projet.daisy.fichiers.length)
    }
    return emballer(livre, audios, o.motDePasse)
  }

  // EPUB : tout se vérifie avant le moindre octet lu.
  const chapitres = projet.livre.chapitres
  const perimes = chapitres.filter((c) => !projet.voixAJour[c.id]).length
  if (perimes > 0) {
    throw new Error(`${perimes} chapitre${perimes > 1 ? 's' : ''} sur ${chapitres.length} ${perimes > 1 ? 'ont' : 'a'} une voix à refaire : fabriquez la voix avant d’exporter.`)
  }
  if (o.droitsConfirmes !== true) throw new Error(MESSAGE_DROITS)
  if (!o.lireAudioChapitre || o.dossier === undefined) throw new Error('Export : lecture de l’audio des chapitres non fournie.')
  for (const [i] of chapitres.entries()) {
    const mp3 = await o.lireAudioChapitre(o.dossier, i)
    if (!mp3) throw new Error(`Le fichier audio du chapitre ${i + 1} est introuvable : refabriquez la voix.`)
    audios.push(mp3)
    o.progression?.(i + 1, chapitres.length)
  }
  const epub = validerLivre({ ...livre, source: { ...livre.source, type: 'epub', voix: voixDuLivre(projet.voix) } })
  return emballer(epub, audios, o.motDePasse)
}

async function emballer(livre: Livre, audios: Uint8Array[], motDePasse?: string): Promise<Blob> {
  const zip = new Blob([construireZip(livre, audios) as BlobPart], { type: 'application/zip' })
  return motDePasse ? chiffrer(zip, motDePasse) : zip
}

const slug = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** `<titre court>-<code>.zip`, sans accent ni espace. Le titre court s'arrête au premier tiret long, deux-points ou « - ». */
export function nomDeFichier(titre: string, code: string): string {
  const court = slug(titre.split(/\s[-–—]\s|\s?:\s/)[0]).toLowerCase().slice(0, 28).replace(/-+$/, '') || 'livre'
  const c = slug(code)
  return `${court}${c ? `-${c}` : ''}.zip`
}
