// Lanceur de Piper (synthèse vocale locale en ligne de commande). Rien ne quitte l'ordinateur.
// Un processus par chapitre : une phrase par ligne, un WAV par ligne, noms triés = ordre des lignes.
import type { Pcm } from './audio-clip'
import { ErreurHandy, type Executer } from './handy'

export type ExecuterPiper = Executer

export class ErreurPiper extends Error {
  constructor(message: string, readonly cause_: 'introuvable' | 'modele' | 'delai' | 'echec' | 'sortie') {
    super(message)
    this.name = 'ErreurPiper'
  }
}

// Le programme se cherche comme Handy : `trouverHandy` est générique, on le réutilise tel quel.
export function candidatsPiper(plateforme: 'darwin' | 'win32', env: Record<string, string | undefined>): string[] {
  if (plateforme === 'darwin') {
    return [
      env.HOME && `${env.HOME}/livractif-piper/venv312/bin/piper`,
      '/opt/homebrew/bin/piper',
      '/usr/local/bin/piper',
    ].filter((c): c is string => !!c)
  }
  // Emplacements Windows non vérifiés : l'enseignant peut toujours choisir le fichier à la main.
  return [
    env.LOCALAPPDATA && `${env.LOCALAPPDATA}\\livractif-piper\\venv\\Scripts\\piper.exe`,
    env.ProgramFiles && `${env.ProgramFiles}\\Piper\\piper.exe`,
  ].filter((c): c is string => !!c)
}

// Piper prononce « *** » et les emoji, et rend un WAV vide pour « — » : ces phrases ne lui sont jamais envoyées.
export function estMuet(texte: string): boolean {
  return !/[\p{L}\p{N}]/u.test(texte)
}

export async function synthetiserLot(o: {
  piper: string
  modele: string
  locuteur: number
  textes: string[]
  vitesse: number // 1 = normal, 1.5 = plus rapide, 0.5 = plus lent (--length-scale = 1 / vitesse)
  dossier: string
  executer: ExecuterPiper
  // Doit écrire en UTF-8 sans BOM (le BOM serait lu comme un caractère de la première phrase).
  ecrireTexte(chemin: string, contenu: string): Promise<void>
  // Le tri par nom suppose des noms de même longueur et un dossier vide fourni par l'appelant
  // (un reste d'un lot précédent fausserait le nombre de fichiers).
  lireDossier(dossier: string): Promise<{ nom: string; octets: Uint8Array }[]>
  delaiMs: number
  separateur?: string // '/' par défaut ; le processus principal Windows peut passer '\\'
}): Promise<Uint8Array[]> {
  if (!Number.isFinite(o.vitesse) || o.vitesse <= 0) throw new ErreurPiper(`Piper : vitesse invalide (${o.vitesse}).`, 'echec')
  if (!Number.isInteger(o.locuteur) || o.locuteur < 0) throw new ErreurPiper(`Piper : locuteur invalide (${o.locuteur}).`, 'echec')
  const lignes = o.textes.map((t, i) => {
    const l = t.replace(/\s+/g, ' ').trim()
    if (!l) throw new ErreurPiper(`La phrase ${i + 1} est vide : une ligne vide décalerait toutes les suivantes.`, 'sortie')
    return l
  })
  const fichierTexte = `${o.dossier}${o.separateur ?? '/'}textes.txt`
  try {
    await o.ecrireTexte(fichierTexte, lignes.join('\n'))
  } catch (e) {
    throw new ErreurPiper(`Piper : écriture impossible dans ${o.dossier} : ${(e as Error).message}`, 'echec')
  }
  const echelle = Math.round((1 / o.vitesse) * 1000) / 1000
  let r
  try {
    // Contrat de délai (comme Handy) : l'exécuteur rejette par une ErreurHandy 'delai' quand le temps est dépassé.
    r = await o.executer(
      o.piper,
      ['-m', o.modele, '-s', String(o.locuteur), '--length-scale', String(echelle), '-i', fichierTexte, '-d', o.dossier],
      o.delaiMs,
    )
  } catch (e) {
    if (e instanceof ErreurPiper) throw e
    if (e instanceof ErreurHandy && e.cause_ === 'delai') throw new ErreurPiper(`Piper a dépassé le délai : ${e.message}`, 'delai')
    if ((e as { code?: string }).code === 'ENOENT') throw new ErreurPiper(`Piper est introuvable : ${o.piper}`, 'introuvable')
    throw new ErreurPiper(`Piper n’a pas pu démarrer : ${(e as Error).message}`, 'echec')
  }
  if (r.code !== 0) {
    const fin = r.erreur.trim().split('\n').slice(-3).join(' | ')
    // Le cœur ne sait pas tester l'existence d'un fichier : on lit le message d'erreur du programme.
    if (r.erreur.includes(o.modele) || /no such file|not found|does not exist/i.test(r.erreur))
      throw new ErreurPiper(`Piper n’a pas trouvé la voix (${o.modele}) : ${fin}`, 'modele')
    throw new ErreurPiper(`Piper a échoué (code ${r.code}) : ${fin}`, 'echec')
  }
  let fichiers
  try {
    fichiers = await o.lireDossier(o.dossier)
  } catch (e) {
    throw new ErreurPiper(`Piper : lecture impossible dans ${o.dossier} : ${(e as Error).message}`, 'echec')
  }
  const wavs = fichiers
    .filter((f) => f.nom.endsWith('.wav') && f.nom !== 'textes.txt')
    .sort((a, b) => (a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0))
  if (wavs.length !== o.textes.length)
    throw new ErreurPiper(`Piper a rendu ${wavs.length} fichier(s) audio pour ${o.textes.length} phrase(s).`, 'sortie')
  return wavs.map((f) => f.octets)
}

export function lireWav(octets: Uint8Array): Pcm {
  const sortie = (m: string) => new ErreurPiper(`WAV illisible : ${m}`, 'sortie')
  if (octets.length < 12) throw sortie('fichier trop court.')
  const v = new DataView(octets.buffer, octets.byteOffset, octets.byteLength)
  const tag = (p: number) => String.fromCharCode(octets[p], octets[p + 1], octets[p + 2], octets[p + 3])
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw sortie('en-tête RIFF/WAVE absent.')
  let frequence = 0
  let p = 12
  while (p + 8 <= octets.length) {
    const nom = tag(p)
    const taille = v.getUint32(p + 4, true)
    const debut = p + 8
    if (nom === 'fmt ') {
      if (taille < 16 || debut + 16 > octets.length) throw sortie('bloc fmt tronqué.')
      if (v.getUint16(debut, true) !== 1 || v.getUint16(debut + 2, true) !== 1 || v.getUint16(debut + 14, true) !== 16)
        throw sortie('seul le PCM 16 bits mono est accepté.')
      frequence = v.getUint32(debut + 4, true)
    } else if (nom === 'data') {
      if (!frequence) throw sortie('bloc fmt absent avant les données.')
      const reste = octets.length - debut
      // Disque plein ou processus tué : jamais de résultat tronqué pris pour complet.
      if (taille > reste) throw sortie(`WAV tronqué : le bloc data annonce ${taille} octets, il n’en reste que ${reste}.`)
      const n = Math.floor(taille / 2)
      if (n === 0) throw sortie('WAV vide.')
      const echantillons = new Float32Array(n)
      for (let i = 0; i < n; i++) echantillons[i] = v.getInt16(debut + 2 * i, true) / 32768
      return { echantillons, frequence }
    }
    p = debut + taille + (taille % 2) // les blocs sont alignés sur un nombre pair d'octets
  }
  throw sortie('bloc data absent.')
}
