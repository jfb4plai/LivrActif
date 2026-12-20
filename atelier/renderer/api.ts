// La seule porte entre l'interface et le disque / Handy. Le processus principal la fournit via le pont (preload).
import type { Projet } from '../../src/core/assemblage'
import type { Moteur } from '../../src/core/handy'
import type { Journal } from '../../src/core/transcription'

export interface ApiAtelier {
  choisirDossier(titre: string): Promise<string | null>
  choisirFichier(titre: string, extensions: string[]): Promise<string | null>
  lireFichier(chemin: string): Promise<Uint8Array>
  /** Fenêtre de choix d'un .epub ; renvoie le nom du fichier (sans dossier) et son contenu. Le chemin n'est pas transmis. */
  choisirEpub(): Promise<{ nom: string; octets: Uint8Array } | null>
  existe(chemin: string): Promise<boolean>
  /** Handy trouvé (réglage de l'enseignant ou emplacement habituel) et les emplacements essayés. */
  handy(): Promise<{ chemin: string | null; essais: string[] }>
  definirHandy(chemin: string): Promise<void>
  /** Piper trouvé (réglage ou emplacement habituel), sa voix, le locuteur et les emplacements essayés. */
  piper(): Promise<{ programme: string | null; modele: string | null; locuteur: number; essais: string[] }>
  definirPiper(programme: string, modele: string, locuteur: number): Promise<void>
  /** Un WAV par phrase, dans l'ordre. Le programme, la voix et le locuteur viennent du réglage. */
  synthetiserChapitre(textes: string[], vitesse: number): Promise<Uint8Array[]>
  /** Écrit audio/chapitre-NNN.mp3 (NNN = chapitre + 1) dans le dossier du projet, sans jamais laisser de fichier à moitié écrit. */
  ecrireAudioChapitre(dossier: string, chapitre: number, mp3: Uint8Array): Promise<void>
  lireAudioChapitre(dossier: string, chapitre: number): Promise<Uint8Array | null>
  transcrire(wav: string, moteur: Moteur): Promise<string>
  ecrireWav(octets: Uint8Array): Promise<string>
  projets(): Promise<{ id: string; titre: string; dossier: string }[]>
  /** Dossier où l'atelier range le projet d'un livre (créé au besoin). */
  dossierDe(idLivre: string): Promise<string>
  lireProjet(dossier: string): Promise<Projet | null>
  sauverProjet(dossier: string, p: Projet): Promise<void>
  journal(dossier: string): Journal
  ecrireFichier(chemin: string, octets: Uint8Array): Promise<void>
  choisirSortie(nomSuggere: string): Promise<string | null>
  /** Montre le fichier dans le gestionnaire de fichiers du système. */
  ouvrirDossier(chemin: string): Promise<void>
}

declare global {
  interface Window {
    atelier: ApiAtelier
  }
}
