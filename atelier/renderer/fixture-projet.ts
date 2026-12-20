// Projet d'essai partagé par les tests des écrans (relecture, remplacer partout, export).
import { assemblerLivre, type ProjetDaisy } from '../../src/core/assemblage'
import { lireDaisyAudio } from '../../src/core/daisy-audio'
import { fichiersMiniAudio, sourceDe } from '../../src/core/__fixtures__/mini-daisy-audio'
import type { Resultat } from '../../src/core/transcription'

const pk = (id: string, texte: string): Resultat => ({ id, moteur: 'parakeet', texte })
const wh = (id: string, texte: string): Resultat => ({ id, moteur: 'whisper', texte })

/**
 * Chapitre « Deux » : c2-0004 vide (priorité maximale), c2-0002 « Oui. » contre « Thank you for watching » sur 1,5 s
 * (divergence + court), c2-0001 et c2-0003 sans signal. Chapitre « Un » : c1-0001 court. Chapitre « Trois » : c3-0001 sans signal.
 */
export async function projetEssai(): Promise<ProjetDaisy> {
  const daisy = await lireDaisyAudio(sourceDe(fichiersMiniAudio()))
  const p = assemblerLivre(daisy, [
    pk('c1-0001', 'Un.'), pk('c1-0002', 'Il dort.'),
    pk('c2-0001', 'Elle rit.'), pk('c2-0002', 'Oui.'), wh('c2-0002', 'Thank you for watching'), pk('c2-0003', 'Il pleut dehors.'), pk('c2-0004', ''),
    pk('c3-0001', 'Fin.'),
  ])
  return { ...p, dossierSource: '/src' }
}
