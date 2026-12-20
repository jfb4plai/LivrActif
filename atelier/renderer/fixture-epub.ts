// Projet EPUB d'essai partagé par les tests de l'écran Voix.
import type { ProjetEpub } from '../../src/core/assemblage'
import type { EpubLu } from '../../src/core/epub'
import type { Chapitre, Phrase } from '../../src/core/format'

const phrase = (id: string, texte: string, para = 1): Phrase => ({ id, texte, type: 'texte', para, audio: 0, debut: 0, fin: 0.3, statut: 'source' })

/** Un livre par chapitres : `textes[i]` = phrases du chapitre i. Voix à jour partout si `aJour`. */
export function projetEpubEssai(textes: string[][], aJour = false): ProjetEpub {
  const chapitres: Chapitre[] = textes.map((ts, i) => ({
    id: `c${i + 1}`, titre: `Chapitre ${i + 1}`, phrases: ts.map((t, k) => phrase(`c${i + 1}-p${k + 1}`, t)),
  }))
  return {
    kind: 'epub',
    epub: {} as EpubLu,
    livre: { format: 1, id: 'livre-essai', titre: 'Livre', auteur: 'A', langue: 'fr', source: { type: 'epub', voix: 'fr_FR-upmc-medium (locuteur 0)' }, audios: chapitres.map((_, i) => `audio/chapitre-00${i + 1}.mp3`), chapitres },
    prononciation: [],
    voixAJour: Object.fromEntries(chapitres.map((c) => [c.id, aJour])),
    voix: 'fr_FR-upmc-medium (locuteur 0)',
  }
}

export const TROIS_CHAPITRES = [
  ['Sous Louis XIV, la cour.', 'Le XIVe siècle commence à Liège.'],
  ['Rien ici.'],
  ['Henri IV et Louis XIV.'],
]
