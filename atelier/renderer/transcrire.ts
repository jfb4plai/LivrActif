// Assemble les dépendances de transcrireLivre pour l'interface, puis réassemble et sauve le projet.
import { assemblerLivre, type ProjetDaisy } from '../../src/core/assemblage'
import type { DecodeurAudio } from '../../src/core/audio-clip'
import type { Moteur } from '../../src/core/handy'
import { transcrireLivre, type Progression } from '../../src/core/transcription'
import type { ApiAtelier } from './api'
import { decodeurNavigateur } from './decodeur'

/**
 * Réassemblage sans rien perdre du travail de l'enseignant : une phrase relue ou déjà remplie garde son texte et son statut ;
 * seules les phrases encore vides reçoivent la nouvelle transcription. Signaux et alternatives sont toujours recalculés.
 */
export function fusionnerProjet(ancien: ProjetDaisy, nouveau: ProjetDaisy): ProjetDaisy {
  const anciennes = new Map(ancien.livre.chapitres.flatMap((c) => c.phrases).map((p) => [p.id, p]))
  const chapitres = nouveau.livre.chapitres.map((c) => ({
    ...c,
    phrases: c.phrases.map((p) => {
      const a = anciennes.get(p.id)
      return a && (a.statut === 'relue' || a.texte !== '') ? { ...p, texte: a.texte, statut: a.statut } : p
    }),
  }))
  return { ...nouveau, livre: { ...nouveau.livre, chapitres }, ...(ancien.dossierSource ? { dossierSource: ancien.dossierSource } : {}) }
}

export async function lancerPasse(
  moteur: Moteur,
  projet: ProjetDaisy,
  dossier: string,
  api: ApiAtelier,
  opts: { signal?: AbortSignal; progression?(p: Progression): void; decoder?: DecodeurAudio } = {},
): Promise<{ projet: ProjetDaisy; resultat: { faits: number; erreurs: number; interrompu: boolean } }> {
  const journal = api.journal(dossier)
  const resultat = await transcrireLivre(
    projet.daisy.clips,
    moteur,
    {
      lireFichier: (nom) => api.lireFichier(`${projet.dossierSource}/${nom}`),
      decoder: opts.decoder ?? decodeurNavigateur,
      ecrireWav: api.ecrireWav,
      transcrire: api.transcrire,
      journal,
    },
    { signal: opts.signal, progression: opts.progression },
  )
  const nouveau = fusionnerProjet(projet, assemblerLivre(projet.daisy, await journal.lire()))
  await api.sauverProjet(dossier, nouveau)
  return { projet: nouveau, resultat }
}
