// Lecture d'un DAISY 2.02 « texte intégral » (audioFullText) : le texte est déjà synchronisé
// avec l'audio par les fichiers .smil, aucune transcription n'est nécessaire.
import { decoderTexte, lireNcc, parserNpt } from './daisy-outils'
import { normaliserTexte } from './normaliser'
import { validerLivre, type Chapitre, type Livre, type Phrase } from './format'

export interface SourceDaisy {
  lire(chemin: string): Promise<Uint8Array>
  existe(chemin: string): Promise<boolean>
}

export class ErreurDaisy extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurDaisy'
  }
}

const basename = (chemin: string) => chemin.split('/').pop()!

export async function lireDaisyTexte(src: SourceDaisy): Promise<{ livre: Livre; sourcesAudio: string[] }> {
  const nomNcc = (await src.existe('ncc.html')) ? 'ncc.html' : 'NCC.HTML'
  if (!(await src.existe(nomNcc))) throw new ErreurDaisy('Ce dossier ne contient pas de fichier ncc.html : ce n’est pas un livre DAISY 2.02.')
  const { meta, entrees } = lireNcc(decoderTexte(await src.lire(nomNcc)))

  const type = meta['ncc:multimediaType'] ?? ''
  if (type.toLowerCase() !== 'audiofulltext') {
    throw new ErreurDaisy(
      `Ce DAISY est sans texte intégral (type : ${type || 'inconnu'}). Il faut transcrire l’audio dans l’atelier.`,
    )
  }
  if (!meta['dc:identifier']) throw new ErreurDaisy('Le fichier ncc.html ne donne pas d’identifiant (dc:identifier).')

  // Un chapitre par fichier smil, dans l'ordre de la table des matières.
  const chapitresSmil: { smil: string; titre: string }[] = []
  for (const e of entrees) {
    if (!chapitresSmil.some((c) => c.smil === e.smil)) chapitresSmil.push({ smil: e.smil, titre: e.titre })
  }

  const sourcesAudio: string[] = []
  const htmls = new Map<string, Document>()
  const chapitres: Chapitre[] = []

  async function html(fichier: string): Promise<Document> {
    let d = htmls.get(fichier)
    if (!d) {
      d = new DOMParser().parseFromString(decoderTexte(await src.lire(fichier)), 'text/html')
      htmls.set(fichier, d)
    }
    return d
  }

  for (const [i, { smil, titre }] of chapitresSmil.entries()) {
    const doc = new DOMParser().parseFromString(decoderTexte(await src.lire(smil)), 'text/xml')
    if (doc.querySelector('parsererror')) throw new ErreurDaisy(`Le fichier ${smil} est illisible.`)
    const phrases: Phrase[] = []
    const rangs = new Map<Element, number>()
    let prochainRang = 1

    for (const par of Array.from(doc.querySelectorAll('par'))) {
      const texteEl = par.querySelector('text')
      const audios = Array.from(par.querySelectorAll('audio'))
      if (!texteEl || audios.length === 0) continue
      const [fichierHtml, idTexte] = (texteEl.getAttribute('src') ?? '').split('#')
      const element = (await html(fichierHtml)).getElementById(idTexte)
      const texte = normaliserTexte(element?.textContent ?? '')
      if (!element || texte === '') continue

      const premier = audios[0]
      const fichierAudio = premier.getAttribute('src') ?? ''
      const debut = parserNpt(premier.getAttribute('clip-begin') ?? 'npt=0')
      const dernier = audios.filter((a) => a.getAttribute('src') === fichierAudio).pop()!
      const finBrute = dernier.getAttribute('clip-end')
      if (!finBrute) throw new ErreurDaisy(`Un extrait audio de ${smil} n’a pas de fin.`)
      let indexAudio = sourcesAudio.indexOf(fichierAudio)
      if (indexAudio < 0) {
        if (!(await src.existe(fichierAudio))) throw new ErreurDaisy(`Fichier audio introuvable : ${fichierAudio}`)
        sourcesAudio.push(fichierAudio)
        indexAudio = sourcesAudio.length - 1
      }

      const estTitre = /^h[1-6]$/i.test(element.tagName)
      let para = 0
      if (!estTitre) {
        const p = element.closest('p') ?? element
        if (!rangs.has(p)) rangs.set(p, prochainRang++)
        para = rangs.get(p)!
      }
      phrases.push({ id: idTexte, texte, type: estTitre ? 'titre' : 'texte', para, audio: indexAudio, debut, fin: parserNpt(finBrute), statut: 'source' })
    }
    chapitres.push({ id: `c${i + 1}`, titre, phrases })
  }

  const noms = sourcesAudio.map(basename)
  if (new Set(noms).size !== noms.length) throw new ErreurDaisy('Deux fichiers audio portent le même nom dans des dossiers différents.')

  const livre: Livre = {
    format: 1,
    id: meta['dc:identifier'],
    titre: meta['dc:title'] || chapitresSmil[0]?.titre || 'Sans titre',
    auteur: meta['dc:creator'] ?? '',
    langue: meta['dc:language'] || 'fr',
    source: {
      type: 'daisy-texte',
      ...(meta['dc:publisher'] ? { editeur: meta['dc:publisher'] } : {}),
      ...(meta['ncc:narrator'] ? { voix: meta['ncc:narrator'] } : {}),
    },
    audios: noms.map((n) => `audio/${n}`),
    chapitres,
  }
  return { livre: validerLivre(livre), sourcesAudio }
}
