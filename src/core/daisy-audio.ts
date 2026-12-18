// Lecture d'un DAISY 2.02 « audio seul » (audioNCC, audioOnly) : aucun texte, seulement des clips audio.
// Un .smil porte un seul <par> contenant des centaines de <audio> : un clip = une phrase.
import { decoderTexte, lireNcc, parserNpt } from './daisy-outils'
import { ErreurDaisy, type SourceDaisy } from './daisy-texte'

export interface ClipAudio {
  id: string
  chapitre: number
  fichier: string
  debut: number
  fin: number
}

export interface DaisyAudio {
  id: string
  titre: string
  auteur: string
  langue: string
  editeur?: string
  narrateur?: string
  chapitres: { titre: string; smil: string }[]
  clips: ClipAudio[]
  fichiers: string[]
  ignores: number
}

export async function lireDaisyAudio(src: SourceDaisy): Promise<DaisyAudio> {
  const nomNcc = (await src.existe('ncc.html')) ? 'ncc.html' : 'NCC.HTML'
  if (!(await src.existe(nomNcc))) throw new ErreurDaisy('Ce dossier ne contient pas de fichier ncc.html : ce n’est pas un livre DAISY 2.02.')
  const { meta, entrees } = lireNcc(decoderTexte(await src.lire(nomNcc)))

  const type = (meta['ncc:multimediaType'] ?? '').toLowerCase()
  if (type === 'audiofulltext') {
    throw new ErreurDaisy('Ce DAISY a déjà son texte : utilisez la commande daisy-vers-livre, il n’y a rien à transcrire.')
  }
  if (type !== 'audioncc' && type !== 'audioonly') {
    throw new ErreurDaisy(`Ce type de DAISY n’est pas pris en charge (type : ${meta['ncc:multimediaType'] || 'inconnu'}).`)
  }
  if (!meta['dc:identifier']) throw new ErreurDaisy('Le fichier ncc.html ne donne pas d’identifiant (dc:identifier).')

  const chapitres: { titre: string; smil: string }[] = []
  for (const e of entrees) {
    if (!chapitres.some((c) => c.smil === e.smil)) chapitres.push({ smil: e.smil, titre: e.titre })
  }

  const clips: ClipAudio[] = []
  const fichiers: string[] = []
  let ignores = 0
  for (const [i, { smil }] of chapitres.entries()) {
    const doc = new DOMParser().parseFromString(decoderTexte(await src.lire(smil)), 'text/xml')
    if (doc.querySelector('parsererror')) throw new ErreurDaisy(`Le fichier ${smil} est illisible.`)
    let rang = 0
    // Tous les <audio>, dans l'ordre, quel que soit le <par> qui les porte.
    for (const a of Array.from(doc.querySelectorAll('audio'))) {
      const fichier = a.getAttribute('src') ?? ''
      const debut = parserNpt(a.getAttribute('clip-begin') ?? 'npt=0')
      const fin = parserNpt(a.getAttribute('clip-end') ?? 'npt=0')
      if (!(fin > debut)) {
        ignores++
        continue
      }
      if (!fichiers.includes(fichier)) fichiers.push(fichier)
      rang++
      clips.push({ id: `c${i + 1}-${String(rang).padStart(4, '0')}`, chapitre: i + 1, fichier, debut, fin })
    }
  }

  for (const f of fichiers) {
    if (!(await src.existe(f))) throw new ErreurDaisy(`Fichier audio introuvable : ${f}`)
  }

  return {
    id: meta['dc:identifier'],
    titre: meta['dc:title'] || chapitres[0]?.titre || 'Sans titre',
    auteur: meta['dc:creator'] ?? '',
    langue: meta['dc:language'] || 'fr',
    ...(meta['dc:publisher'] ? { editeur: meta['dc:publisher'] } : {}),
    ...(meta['ncc:narrator'] ? { narrateur: meta['ncc:narrator'] } : {}),
    chapitres,
    clips,
    fichiers,
    ignores,
  }
}
