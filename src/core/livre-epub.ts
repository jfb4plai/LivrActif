// Livre préparé à partir d'un EPUB : texte d'abord, audio (voix de synthèse) ensuite, chapitre par chapitre.
import type { ProjetEpub } from './assemblage'
import { DUREE_MUETTE } from './audio-chapitre'
import type { EpubLu } from './epub'
import type { Chapitre, Phrase } from './format'
import { decouperChapitre } from './segmentation'

/** Retard constant du décodeur MP3 (1105 échantillons à 22 050 Hz), mesuré à la tâche 1 : à ajouter aux bornes du chapitre assemblé. */
export const RETARD_MP3_S = 1105 / 22050

const rang = (n: number) => String(n).padStart(4, '0')

export const VOIX_PAR_DEFAUT = 'fr_FR-upmc-medium'

/** Nom court d'un modèle Piper : le fichier sans dossier ni extension .onnx. */
export const nomDuModele = (modele: string | null | undefined): string | null =>
  modele?.split(/[\\/]/).pop()?.replace(/\.onnx$/i, '') || null

/** Description de la voix inscrite dans le projet et dans le livre exporté ; une seule source pour l'accueil et l'écran Voix. */
export function voixDecrite(r: { modele: string | null; locuteur: number } | null): string {
  const m = nomDuModele(r?.modele)
  return m ? `${m} (locuteur ${r?.locuteur ?? 0})` : VOIX_PAR_DEFAUT
}

/** Chapitres de l'EPUB qui donneraient un chapitre du livre (au moins une phrase), pour que l'enseignant choisisse ceux à lire à voix haute. */
export function resumerChapitresEpub(epub: EpubLu): { id: string; titre: string; phrases: number; caracteres: number }[] {
  const r: { id: string; titre: string; phrases: number; caracteres: number }[] = []
  for (const c of epub.chapitres) {
    const brutes = decouperChapitre(c.blocs)
    if (brutes.length === 0) continue
    r.push({ id: c.id, titre: c.titre, phrases: brutes.length, caracteres: brutes.reduce((n, b) => n + b.texte.length, 0) })
  }
  return r
}

/**
 * `exclus` : identifiants (EpubLu.chapitres[].id) des chapitres que l'enseignant ne veut pas lire à voix haute.
 * Ils sont retirés avant tout calcul d'indice : ids c1.., audios et voixAJour restent contigus. `epub` reste entier dans le projet.
 */
export function construireLivreEpub(epub: EpubLu, voix: string, exclus: ReadonlySet<string> | readonly string[] = []): ProjetEpub {
  const ecartes = exclus instanceof Set ? exclus : new Set(exclus)
  const chapitres: Chapitre[] = []
  for (const c of epub.chapitres) {
    if (ecartes.has(c.id)) continue
    const brutes = decouperChapitre(c.blocs)
    if (brutes.length === 0) continue // un chapitre sans phrase n'a ni audio ni place dans le livre
    const i = chapitres.length
    const id = `c${i + 1}`
    const phrases: Phrase[] = brutes.map((b, k) => ({
      id: `${id}-p${rang(k + 1)}`, texte: b.texte, type: b.type, para: b.para,
      audio: i, debut: 0, fin: DUREE_MUETTE, statut: 'source',
    }))
    chapitres.push({ id, titre: c.titre, phrases })
  }
  return {
    kind: 'epub',
    epub,
    livre: {
      format: 1, id: epub.id, titre: epub.titre, auteur: epub.auteur, langue: epub.langue,
      source: { type: 'epub', voix },
      audios: chapitres.map((_, i) => `audio/chapitre-${String(i + 1).padStart(3, '0')}.mp3`),
      chapitres,
    },
    prononciation: [],
    voixAJour: Object.fromEntries(chapitres.map((c) => [c.id, false])),
    voix,
  }
}

/** `chapitre` : rang 0-based dans `livre.chapitres`. Une borne par phrase, dans l'ordre. */
export function appliquerAudio(p: ProjetEpub, chapitre: number, bornes: { debut: number; fin: number }[]): ProjetEpub {
  const c = p.livre.chapitres[chapitre]
  if (!c) throw new Error(`Chapitre ${chapitre} introuvable dans le livre.`)
  if (bornes.length !== c.phrases.length) {
    throw new Error(`Le chapitre « ${c.titre} » compte ${c.phrases.length} phrases mais ${bornes.length} bornes audio ont été fournies.`)
  }
  const phrases = c.phrases.map((ph, k) => ({ ...ph, debut: bornes[k].debut + RETARD_MP3_S, fin: bornes[k].fin + RETARD_MP3_S }))
  return {
    ...p,
    livre: { ...p.livre, chapitres: p.livre.chapitres.map((x, i) => (i === chapitre ? { ...x, phrases } : x)) },
    voixAJour: { ...p.voixAJour, [c.id]: true },
  }
}

/** Texte gardé tel que saisi (rogné) : l'enseignant décide de sa ponctuation. La voix du chapitre est à refaire. */
export function corrigerPhrase(p: ProjetEpub, idPhrase: string, texte: string): ProjetEpub {
  const cible = p.livre.chapitres.find((c) => c.phrases.some((ph) => ph.id === idPhrase))
  if (!cible) throw new Error(`Phrase ${idPhrase} introuvable dans le livre.`)
  return {
    ...p,
    livre: {
      ...p.livre,
      chapitres: p.livre.chapitres.map((c) =>
        c !== cible ? c : { ...c, phrases: c.phrases.map((ph) => (ph.id === idPhrase ? { ...ph, texte: texte.trim(), statut: 'relue' as const } : ph)) },
      ),
    },
    voixAJour: { ...p.voixAJour, [cible.id]: false },
  }
}
