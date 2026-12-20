// Côté processus principal : lancer Piper (jamais de réseau), mémoriser son réglage, ranger l'audio des chapitres.
// Sans Electron : tout ce qui touche au système est injecté ou passé en paramètre, pour tester sous node.
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { ErreurHandy, trouverHandy } from '../../src/core/handy'
import { candidatsPiper, synthetiserLot, type ExecuterPiper } from '../../src/core/piper'

export interface ReglagePiper {
  programme: string
  modele: string
  locuteur: number
}

export const executerPiper: ExecuterPiper = (cmd, args, delaiMs) =>
  new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: delaiMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, sortie, erreur) => {
      if (err) {
        const e = err as NodeJS.ErrnoException & { killed?: boolean; code?: number | string }
        if (e.code === 'ENOENT') return reject(Object.assign(new Error(e.message), { code: 'ENOENT' }))
        // Contrat de src/core/piper.ts : un délai dépassé arrive comme une ErreurHandy 'delai'.
        if (e.killed) return reject(new ErreurHandy(`Piper n’a pas répondu en ${Math.round(delaiMs / 1000)} s.`, 'delai'))
        if (typeof e.code === 'number') return resolve({ code: e.code, sortie, erreur })
        return reject(err)
      }
      resolve({ code: 0, sortie, erreur })
    })
  })

// --- Réglage (même reglages.json que Handy ; lecture-modification-écriture, jamais d'écrasement des autres clés)

export async function lireReglagesPiper(fichier: string): Promise<Record<string, unknown> & { piper?: ReglagePiper }> {
  try {
    return JSON.parse(await readFile(fichier, 'utf8'))
  } catch {
    return {}
  }
}

/** Validation bon marché : le chemin existe et désigne un fichier (le « ~ » n'est pas développé : écrire le chemin complet). */
async function verifierFichier(chemin: string, nom: string): Promise<void> {
  let st
  try {
    st = await stat(chemin)
  } catch {
    throw new Error(`${nom} est introuvable : ${chemin}. Écrivez le chemin complet, sans « ~ ».`)
  }
  if (!st.isFile()) throw new Error(`${nom} n’est pas un fichier : ${chemin}.`)
}

export async function memoriserPiper(fichier: string, programme: string, modele: string, locuteur: number): Promise<void> {
  if (typeof programme !== 'string' || typeof modele !== 'string') throw new Error('Piper : le chemin du programme et celui de la voix doivent être du texte.')
  if (!Number.isInteger(locuteur) || locuteur < 0) throw new Error(`Piper : locuteur invalide (${locuteur}).`)
  await verifierFichier(programme, 'Le programme Piper')
  if (!/\.onnx$/i.test(modele)) throw new Error('Le modèle de voix doit être un fichier .onnx.')
  await verifierFichier(modele, 'Le modèle de voix')
  const actuel = await lireReglagesPiper(fichier)
  await mkdir(dirname(fichier), { recursive: true })
  await writeFile(fichier, JSON.stringify({ ...actuel, piper: { programme, modele, locuteur } }))
}

export async function trouverPiperConfigure(
  reglages: { piper?: Partial<ReglagePiper> },
  plateforme: 'darwin' | 'win32',
  env: Record<string, string | undefined>,
  existe: (c: string) => Promise<boolean>,
): Promise<{ programme: string | null; modele: string | null; locuteur: number; essais: string[] }> {
  const p = reglages.piper ?? {}
  const essais = [...(p.programme ? [p.programme] : []), ...candidatsPiper(plateforme, env)]
  return { programme: await trouverHandy(essais, existe), modele: p.modele ?? null, locuteur: p.locuteur ?? 0, essais }
}

// --- Synthèse d'un chapitre

// Ne sert qu'à détecter un Piper bloqué : large exprès pour les ordinateurs lents (Piper tourne environ 25 fois plus vite que le temps réel sur un ordinateur récent ; le chargement du modèle domine les chapitres courts).
export const delaiChapitreMs = (nbPhrases: number) => 60_000 + 6_000 * nbPhrases

export async function synthetiserChapitreMain(o: {
  piper: ReglagePiper | undefined
  textes: string[]
  vitesse: number
  executer?: ExecuterPiper
}): Promise<Uint8Array[]> {
  if (!o.piper?.programme || !o.piper.modele)
    throw new Error('Piper n’est pas réglé : indiquez le programme Piper et le fichier de la voix (.onnx) avant de fabriquer la voix.')
  const dossier = await mkdtemp(join(tmpdir(), 'livractif-piper-'))
  try {
    return await synthetiserLot({
      piper: o.piper.programme,
      modele: o.piper.modele,
      locuteur: o.piper.locuteur ?? 0,
      textes: o.textes,
      vitesse: o.vitesse,
      dossier,
      executer: o.executer ?? executerPiper,
      ecrireTexte: (chemin, contenu) => writeFile(chemin, contenu, 'utf8'), // UTF-8 sans BOM
      lireDossier: async (d) => {
        const noms = (await readdir(d)).filter((n) => n.endsWith('.wav'))
        return Promise.all(noms.map(async (nom) => ({ nom, octets: new Uint8Array(await readFile(join(d, nom))) })))
      },
      delaiMs: delaiChapitreMs(o.textes.length),
      separateur: process.platform === 'win32' ? '\\' : '/',
    })
  } finally {
    await rm(dossier, { recursive: true, force: true })
  }
}

// --- Audio des chapitres : <dossier>/audio/chapitre-NNN.mp3 (NNN = index + 1, trois chiffres)

function cheminAudio(verifier: (c: string) => string, dossier: string, chapitre: number): string {
  if (!Number.isInteger(chapitre) || chapitre < 0) throw new Error(`Numéro de chapitre invalide (${chapitre}).`)
  return join(verifier(dossier), 'audio', `chapitre-${String(chapitre + 1).padStart(3, '0')}.mp3`)
}

export async function ecrireAudioChapitreMain(
  verifier: (c: string) => string,
  dossier: string,
  chapitre: number,
  mp3: Uint8Array,
  ecrire: (chemin: string, octets: Uint8Array) => Promise<void> = (c, o) => writeFile(c, o), // injecté pour simuler une coupure
): Promise<void> {
  const final = cheminAudio(verifier, dossier, chapitre)
  // Nom unique : deux fabrications simultanées du même chapitre n'écrivent jamais dans le même fichier temporaire.
  const temporaire = `${final}.${process.pid}.${Date.now()}.tmp`
  await mkdir(dirname(final), { recursive: true })
  try {
    await ecrire(temporaire, mp3)
    await rename(temporaire, final) // atomique : jamais de MP3 à moitié écrit sous le nom final
  } catch (e) {
    await rm(temporaire, { force: true })
    throw e
  }
}

export async function lireAudioChapitreMain(verifier: (c: string) => string, dossier: string, chapitre: number): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(cheminAudio(verifier, dossier, chapitre)))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}
