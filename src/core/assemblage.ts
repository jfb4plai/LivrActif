// Assemble le livre à partir du DAISY audio et des transcriptions ; corrections en série.
import type { DaisyAudio } from './daisy-audio'
import type { EpubLu } from './epub'
import type { EntreePrononciation } from './prononciation'
import { appliquerDictionnaire, motEntierRegex, type Entree } from './dictionnaire'
import type { Chapitre, Livre } from './format'
import { normaliserTexte } from './normaliser'
import { signaler, type Signal } from './signalement'
import type { Resultat } from './transcription'

export interface ProjetDaisy {
  kind: 'daisy-audio'
  daisy: DaisyAudio
  livre: Livre
  signaux: Record<string, Signal[]>
  alternatives: Record<string, { parakeet?: string; whisper?: string }>
  /** Dossier du DAISY d'origine sur l'ordinateur de l'enseignant (là où lire les .mp3). */
  dossierSource?: string
}

/** Réglage de voix avec lequel l'audio du livre a été fabriqué. */
export interface ReglageVoix {
  modele: string
  locuteur: number
  vitesse: number
  /** Nombres lus à la belge (septante, nonante). Présent seulement s'il est vrai ; absent = faux (projets antérieurs : leur audio a été fait avec des nombres de France). */
  nombresBelges?: boolean
}

export interface ProjetEpub {
  kind: 'epub'
  epub: EpubLu
  livre: Livre
  prononciation: EntreePrononciation[]
  /** Par identifiant de chapitre : vrai si l'audio du chapitre correspond au texte actuel. */
  voixAJour: Record<string, boolean>
  /** Description de la voix (nom du modèle et locuteur), inscrite dans le livre exporté. */
  voix: string
  /** Réglage de la dernière fabrication ; absent dans un projet plus ancien (réglage inconnu). */
  reglageVoix?: ReglageVoix
  dossierSource?: string
}

export type Projet = ProjetDaisy | ProjetEpub

export const titreDuProjet = (p: Projet): string => (p.kind === 'daisy-audio' ? p.daisy.titre : p.livre.titre)
export const idDuProjet = (p: Projet): string => (p.kind === 'daisy-audio' ? p.daisy.id : p.livre.id)

const basename = (c: string) => c.split('/').pop()!
const FIN_DE_PARAGRAPHE = /[.!?…»]$/

export function assemblerLivre(daisy: DaisyAudio, resultats: Resultat[], dico: Entree[] = []): ProjetDaisy {
  const parMoteur = { parakeet: new Map<string, Resultat>(), whisper: new Map<string, Resultat>() }
  for (const r of resultats) parMoteur[r.moteur].set(r.id, r)

  const signaux: ProjetDaisy['signaux'] = {}
  const alternatives: ProjetDaisy['alternatives'] = {}
  const chapitres: Chapitre[] = daisy.chapitres.map((c, i) => {
    let para = 1
    const phrases = daisy.clips
      .filter((k) => k.chapitre === i + 1)
      .map((k) => {
        const p = parMoteur.parakeet.get(k.id)
        const w = parMoteur.whisper.get(k.id)
        signaux[k.id] = signaler({ parakeet: p, whisper: w, duree: k.fin - k.debut })
        if (p || w) alternatives[k.id] = { ...(p ? { parakeet: p.texte } : {}), ...(w ? { whisper: w.texte } : {}) }
        const texte = appliquerDictionnaire(normaliserTexte(p?.texte ?? ''), dico)
        const phrase = {
          id: k.id, texte, type: 'texte' as const, para, audio: daisy.fichiers.indexOf(k.fichier), debut: k.debut, fin: k.fin, statut: 'a_relire' as const,
        }
        if (FIN_DE_PARAGRAPHE.test(texte)) para++
        return phrase
      })
    return { id: `c${i + 1}`, titre: c.titre, phrases }
  })

  const livre: Livre = {
    format: 1,
    id: daisy.id,
    titre: daisy.titre,
    auteur: daisy.auteur,
    langue: daisy.langue,
    source: { type: 'daisy-audio', ...(daisy.editeur ? { editeur: daisy.editeur } : {}), ...(daisy.narrateur ? { voix: daisy.narrateur } : {}) },
    audios: daisy.fichiers.map((f) => `audio/${basename(f)}`),
    chapitres,
  }
  return { kind: 'daisy-audio', daisy, livre, signaux, alternatives }
}

/** Remplace dans tout le livre, sans changer le statut des phrases. `avant` garde les textes d'origine pour annuler. */
export function remplacerPartout(
  livre: Livre,
  o: { ancien: string; nouveau: string; motEntier?: boolean; casse?: boolean },
): { livre: Livre; ids: string[]; avant: Record<string, string> } {
  const ids: string[] = []
  const avant: Record<string, string> = {}
  if (o.ancien === '') return { livre, ids, avant }
  const flags = o.casse ? 'gu' : 'giu'
  const re = o.motEntier === false ? new RegExp(o.ancien.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags) : motEntierRegex(o.ancien, flags)
  const chapitres = livre.chapitres.map((c) => ({
    ...c,
    phrases: c.phrases.map((p) => {
      const texte = p.texte.replace(re, () => o.nouveau)
      if (texte === p.texte) return p
      ids.push(p.id)
      avant[p.id] = p.texte
      return { ...p, texte }
    }),
  }))
  return { livre: { ...livre, chapitres }, ids, avant }
}

/** Annule un remplacement : rend les textes d'avant (`avant`), sinon remet l'ancien texte à la place du nouveau. */
export function annulerRemplacement(livre: Livre, ids: string[], ancien: string, nouveau: string, avant?: Record<string, string>): Livre {
  const touchees = new Set(ids)
  const inverse = nouveau === '' ? null : new RegExp(nouveau.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')
  return {
    ...livre,
    chapitres: livre.chapitres.map((c) => ({
      ...c,
      phrases: c.phrases.map((p) => {
        if (!touchees.has(p.id)) return p
        if (avant && p.id in avant) return { ...p, texte: avant[p.id] }
        return inverse ? { ...p, texte: p.texte.replace(inverse, () => ancien) } : p
      }),
    })),
  }
}

/** Applique un dictionnaire aux phrases non relues seulement ; les phrases relues sont comptées et laissées telles quelles. */
export function corrigerParDictionnaire(livre: Livre, dico: Entree[]): { livre: Livre; ids: string[]; relues: number } {
  const ids: string[] = []
  let relues = 0
  const chapitres = livre.chapitres.map((c) => ({
    ...c,
    phrases: c.phrases.map((p) => {
      const texte = appliquerDictionnaire(p.texte, dico)
      if (texte === p.texte) return p
      if (p.statut === 'relue') {
        relues++
        return p
      }
      ids.push(p.id)
      return { ...p, texte }
    }),
  }))
  return { livre: { ...livre, chapitres }, ids, relues }
}
