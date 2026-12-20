// Synthèse du livre, chapitre par chapitre : reprise (un chapitre fait n'est pas refait) et annulation entre deux étapes.
import type { ProjetEpub } from '../../src/core/assemblage'
import { assemblerChapitre, encoderMp3, type ClipChapitre, type EncodeurMp3 } from '../../src/core/audio-chapitre'
import { appliquerAudio } from '../../src/core/livre-epub'
import { estMuet, lireWav } from '../../src/core/piper'
import { pourLaVoix } from '../../src/core/prononciation'
import type { ApiAtelier } from './api'

/** Échec en cours de synthèse : `projet` porte les chapitres déjà finis, à sauver avant d'afficher l'erreur. */
export class ErreurSynthese extends Error {
  constructor(message: string, public projet: ProjetEpub, public chapitre: number) {
    super(message)
    this.name = 'ErreurSynthese'
  }
}

export type ApiSynthese = Pick<ApiAtelier, 'synthetiserChapitre' | 'ecrireAudioChapitre' | 'lireAudioChapitre'>

/**
 * `progression` est appelée deux fois par chapitre traité (au départ, puis une fois fini) avec les mêmes champs :
 * `chapitre` = numéro 1-based, `phrases` = nombre de phrases du chapitre, `total` = nombre de chapitres.
 * Les chapitres sautés n'appellent pas `progression`.
 * Annulation : contrôlée avant chaque chapitre et après Piper, avant toute écriture ; on rend alors le projet tel quel, sans lever d'erreur.
 */
export async function synthetiserLivre(o: {
  api: ApiSynthese
  dossier: string
  projet: ProjetEpub
  vitesse: number
  signal: AbortSignal
  progression(f: { chapitre: number; phrases: number; total: number }): void
  encoder?: EncodeurMp3
  /** Appelée (et attendue) après chaque chapitre terminé, avec le projet accumulé : sert à sauver la reprise au fur et à mesure. Un échec devient une ErreurSynthese. */
  apresChapitre?(projet: ProjetEpub): void | Promise<void>
}): Promise<ProjetEpub> {
  const encoder = o.encoder ?? encoderMp3
  const chapitres = o.projet.livre.chapitres
  let projet = o.projet
  for (let i = 0; i < chapitres.length; i++) {
    if (o.signal.aborted) return projet
    const c = chapitres[i]
    const fiche = { chapitre: i + 1, phrases: c.phrases.length, total: chapitres.length }
    try {
      // Dans le try : un échec de lecture du disque garde lui aussi le projet accumulé.
      if (projet.voixAJour[c.id] && (await o.api.lireAudioChapitre(o.dossier, i)) !== null) continue
      if (o.signal.aborted) return projet
      o.progression(fiche)
      const textes = c.phrases.map((p) => pourLaVoix(p.texte, projet.prononciation, { nombresBelges: projet.reglageVoix?.nombresBelges === true }))
      const envoyes = textes.filter((t) => !estMuet(t))
      const wavs = envoyes.length > 0 ? await o.api.synthetiserChapitre(envoyes, o.vitesse) : []
      if (wavs.length !== envoyes.length) {
        throw new Error(`Piper a rendu ${wavs.length} audio(s) pour ${envoyes.length} phrase(s) envoyée(s).`)
      }
      if (o.signal.aborted) return projet
      let k = 0
      const clips: ClipChapitre[] = c.phrases.map((p, j) => ({
        pcm: estMuet(textes[j]) ? null : lireWav(wavs[k++]),
        para: p.para,
      }))
      const { pcm, bornes } = assemblerChapitre(clips, undefined, o.vitesse)
      const mp3 = encoder(pcm)
      await o.api.ecrireAudioChapitre(o.dossier, i, mp3)
      projet = appliquerAudio(projet, i, bornes)
      await o.apresChapitre?.(projet)
    } catch (e) {
      const cause = e instanceof Error ? e.message : String(e)
      throw new ErreurSynthese(`Chapitre ${i + 1} (${c.titre}) : ${cause}`, projet, i + 1)
    }
    o.progression(fiche)
  }
  return projet
}
