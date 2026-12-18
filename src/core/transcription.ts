// Transcription du livre clip par clip, fichier audio par fichier audio, avec reprise et arrêt propre.
import { enWav16, extraireClip, type DecodeurAudio } from './audio-clip'
import type { ClipAudio } from './daisy-audio'
import { ErreurHandy, type Moteur } from './handy'

export interface Resultat {
  id: string
  moteur: Moteur
  texte: string
  erreur?: string
}
export interface Journal {
  lire(): Promise<Resultat[]>
  ajouter(r: Resultat): Promise<void>
}
export interface DepsTranscription {
  lireFichier(nom: string): Promise<Uint8Array>
  decoder: DecodeurAudio
  /** Rend le chemin d'un fichier temporaire (le même peut être réutilisé). */
  ecrireWav(octets: Uint8Array): Promise<string>
  transcrire(wav: string, moteur: Moteur): Promise<string>
  journal: Journal
}
export interface Progression {
  moteur: Moteur
  faits: number
  total: number
  erreurs: number
  fichier: string
}

export async function transcrireLivre(
  clips: ClipAudio[],
  moteur: Moteur,
  deps: DepsTranscription,
  opts: { signal?: AbortSignal; progression?(p: Progression): void } = {},
): Promise<{ faits: number; erreurs: number; interrompu: boolean }> {
  // Un clip dont la dernière tentative est en erreur est retenté à la reprise.
  const dernier = new Map<string, Resultat>()
  for (const r of await deps.journal.lire()) if (r.moteur === moteur) dernier.set(r.id, r)
  const fait = (id: string) => dernier.has(id) && !dernier.get(id)!.erreur

  const parFichier = new Map<string, ClipAudio[]>()
  for (const c of clips) parFichier.set(c.fichier, [...(parFichier.get(c.fichier) ?? []), c])

  let faits = clips.filter((c) => fait(c.id)).length
  let erreurs = 0
  const total = clips.length
  const noter = async (r: Resultat, fichier: string) => {
    await deps.journal.ajouter(r)
    faits++
    if (r.erreur) erreurs++
    opts.progression?.({ moteur, faits, total, erreurs, fichier })
  }

  for (const [fichier, liste] of parFichier) {
    const aFaire = liste.filter((c) => !fait(c.id))
    if (aFaire.length === 0) continue
    if (opts.signal?.aborted) return { faits, erreurs, interrompu: true }

    let pcm
    try {
      pcm = await deps.decoder(await deps.lireFichier(fichier))
    } catch (e) {
      for (const c of aFaire) await noter({ id: c.id, moteur, texte: '', erreur: `Fichier audio illisible : ${fichier} (${(e as Error).message})` }, fichier)
      continue
    }

    for (const c of aFaire) {
      if (opts.signal?.aborted) return { faits, erreurs, interrompu: true }
      const extrait = extraireClip(pcm, c.debut, c.fin)
      if (extrait.echantillons.length === 0) {
        await noter({ id: c.id, moteur, texte: '', erreur: `Clip hors du fichier audio ${fichier}.` }, fichier)
        continue
      }
      try {
        const texte = await deps.transcrire(await deps.ecrireWav(enWav16(extrait)), moteur)
        await noter({ id: c.id, moteur, texte }, fichier)
      } catch (e) {
        if (e instanceof ErreurHandy && e.cause_ === 'introuvable') throw e
        await noter({ id: c.id, moteur, texte: '', erreur: (e as Error).message }, fichier)
      }
    }
  }
  return { faits, erreurs, interrompu: false }
}
