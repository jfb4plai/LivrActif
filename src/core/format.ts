// Format du livre préparé (livre.json), version 1.
// Les champs inconnus sont acceptés et conservés : une version 1 peut recevoir
// de nouveaux champs facultatifs (glossaire, arrêts…) sans changer de numéro.

export const VERSION_FORMAT = 1

export type Statut = 'source' | 'relue' | 'a_relire'

export interface Phrase {
  id: string
  texte: string
  type: 'titre' | 'texte'
  /** Rang du paragraphe dans le chapitre : deux phrases consécutives de même rang forment un paragraphe. */
  para: number
  /** Indice dans Livre.audios. */
  audio: number
  /** Secondes dans ce fichier audio. */
  debut: number
  fin: number
  statut: Statut
}

export interface Chapitre {
  id: string
  titre: string
  phrases: Phrase[]
}

export interface Livre {
  format: 1
  id: string
  titre: string
  auteur: string
  langue: string
  source: { type: 'daisy-texte' | 'daisy-audio' | 'epub'; editeur?: string; voix?: string }
  audios: string[]
  chapitres: Chapitre[]
  /** Code anonyme de l'élève à qui le livre est destiné (facultatif, jamais un nom). */
  destinataire?: string
}

export interface PhraseIndexee extends Phrase {
  index: number
  chapitre: number
}

export class ErreurFormat extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurFormat'
  }
}

const SOURCES = ['daisy-texte', 'daisy-audio', 'epub']
const STATUTS = ['source', 'relue', 'a_relire']
const TYPES = ['titre', 'texte']

function objet(x: unknown, nom: string): Record<string, unknown> {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) throw new ErreurFormat(`${nom} : objet attendu.`)
  return x as Record<string, unknown>
}

function chaine(o: Record<string, unknown>, champ: string, nom: string): string {
  const v = o[champ]
  if (typeof v !== 'string' || v === '') throw new ErreurFormat(`${nom} : le champ « ${champ} » doit être un texte non vide.`)
  return v
}

function nombre(o: Record<string, unknown>, champ: string, nom: string): number {
  const v = o[champ]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ErreurFormat(`${nom} : le champ « ${champ} » doit être un nombre.`)
  return v
}

export function validerLivre(x: unknown): Livre {
  const l = objet(x, 'Livre')
  if (l.format !== VERSION_FORMAT) {
    throw new ErreurFormat(
      `Ce livre utilise une version du format (${String(l.format)}) que cette application ne connaît pas. Mettez l’application à jour.`,
    )
  }
  chaine(l, 'id', 'Livre')
  chaine(l, 'titre', 'Livre')
  if (typeof l.auteur !== 'string') throw new ErreurFormat('Livre : le champ « auteur » doit être un texte.')
  chaine(l, 'langue', 'Livre')
  if (l.destinataire !== undefined && typeof l.destinataire !== 'string') throw new ErreurFormat('Livre : le champ « destinataire » doit être un texte.')
  const source = objet(l.source, 'Livre.source')
  if (!SOURCES.includes(source.type as string)) throw new ErreurFormat('Livre.source : type de source inconnu.')
  if (!Array.isArray(l.audios) || l.audios.some((a) => typeof a !== 'string' || a === '')) {
    throw new ErreurFormat('Livre : le champ « audios » doit être une liste de chemins.')
  }
  const nbAudios = l.audios.length
  if (!Array.isArray(l.chapitres)) throw new ErreurFormat('Livre : le champ « chapitres » doit être une liste.')
  const vus = new Set<string>()
  l.chapitres.forEach((c, i) => {
    const nomC = `Chapitre ${i + 1}`
    const ch = objet(c, nomC)
    chaine(ch, 'id', nomC)
    chaine(ch, 'titre', nomC)
    if (!Array.isArray(ch.phrases)) throw new ErreurFormat(`${nomC} : le champ « phrases » doit être une liste.`)
    ch.phrases.forEach((p) => {
      const ph = objet(p, `${nomC}, phrase`)
      const id = chaine(ph, 'id', `${nomC}, phrase`)
      const nom = `Phrase ${id}`
      if (vus.has(id)) throw new ErreurFormat(`${nom} : identifiant en double.`)
      vus.add(id)
      if (typeof ph.texte !== 'string') throw new ErreurFormat(`${nom} : le champ « texte » doit être un texte.`)
      if (!TYPES.includes(ph.type as string)) throw new ErreurFormat(`${nom} : type inconnu.`)
      if (!STATUTS.includes(ph.statut as string)) throw new ErreurFormat(`${nom} : statut inconnu.`)
      const para = nombre(ph, 'para', nom)
      if (!Number.isInteger(para) || para < 0) throw new ErreurFormat(`${nom} : « para » doit être un entier positif ou nul.`)
      const audio = nombre(ph, 'audio', nom)
      if (!Number.isInteger(audio) || audio < 0 || audio >= nbAudios) {
        throw new ErreurFormat(`${nom} : l’indice audio ${audio} ne correspond à aucun fichier audio.`)
      }
      const debut = nombre(ph, 'debut', nom)
      const fin = nombre(ph, 'fin', nom)
      if (debut < 0 || fin <= debut) throw new ErreurFormat(`${nom} : la fin doit venir après le début.`)
    })
  })
  return x as Livre
}

export function aplatirPhrases(l: Livre): PhraseIndexee[] {
  const sortie: PhraseIndexee[] = []
  l.chapitres.forEach((c, chapitre) => {
    c.phrases.forEach((p) => sortie.push({ ...p, index: sortie.length, chapitre }))
  })
  return sortie
}

export function compterARelire(l: Livre): number {
  return l.chapitres.reduce((n, c) => n + c.phrases.filter((p) => p.statut === 'a_relire').length, 0)
}
