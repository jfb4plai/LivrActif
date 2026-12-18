// Lanceur de Handy (transcription locale en ligne de commande). Rien ne quitte l'ordinateur.
export type Moteur = 'parakeet' | 'whisper'

// Ids de départ, à confirmer avec `handy --list-models` (tâche 2, mesure sur Handy monté).
export const MODELES: Record<Moteur, string> = {
  parakeet: 'handy-computer/parakeet-ultra-gguf/parakeet-ultra-Q8_0.gguf',
  whisper: 'handy-computer/whisper-medium-gguf/whisper-medium-Q8_0.gguf',
}

export type Executer = (cmd: string, args: string[], delaiMs: number) => Promise<{ code: number; sortie: string; erreur: string }>

export class ErreurHandy extends Error {
  constructor(message: string, readonly cause_: 'introuvable' | 'delai' | 'echec' | 'sortie') {
    super(message)
    this.name = 'ErreurHandy'
  }
}

export async function trouverHandy(candidats: string[], existe: (c: string) => Promise<boolean>): Promise<string | null> {
  for (const c of candidats) if (await existe(c)) return c
  return null
}

export async function candidatsHandy(
  plateforme: 'darwin' | 'win32',
  env: Record<string, string | undefined>,
  glob: (motif: string) => Promise<string[]>,
): Promise<string[]> {
  if (plateforme === 'darwin') {
    return [
      '/Volumes/Handy/Handy.app/Contents/MacOS/handy',
      '/Applications/Handy.app/Contents/MacOS/handy',
      ...(await glob('/private/var/folders/*/*/T/AppTranslocation/*/d/Handy.app/Contents/MacOS/handy')),
    ]
  }
  // Emplacements Windows non vérifiés : l'enseignant peut toujours choisir le fichier à la main.
  return [env.LOCALAPPDATA && `${env.LOCALAPPDATA}\\Handy\\handy.exe`, env.ProgramFiles && `${env.ProgramFiles}\\Handy\\handy.exe`].filter(
    (c): c is string => !!c,
  )
}

export async function transcrireClip(o: { handy: string; wav: string; moteur: Moteur; executer: Executer; delaiMs: number }): Promise<string> {
  let r
  try {
    r = await o.executer(o.handy, ['--transcribe-file', o.wav, '--model', MODELES[o.moteur], '--json'], o.delaiMs)
  } catch (e) {
    if (e instanceof ErreurHandy) throw e
    if ((e as { code?: string }).code === 'ENOENT') throw new ErreurHandy(`Handy est introuvable : ${o.handy}`, 'introuvable')
    throw new ErreurHandy(`Handy n’a pas pu démarrer : ${(e as Error).message}`, 'echec')
  }
  if (r.code !== 0) {
    const fin = r.erreur.trim().split('\n').slice(-3).join(' | ')
    throw new ErreurHandy(`Handy a échoué (code ${r.code}) : ${fin}`, 'echec')
  }
  const ligne = r.sortie.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('{')).pop()
  if (!ligne) throw new ErreurHandy('Handy n’a rendu aucun résultat lisible.', 'sortie')
  try {
    const texte = (JSON.parse(ligne) as { text?: unknown }).text
    if (typeof texte !== 'string') throw new Error('pas de champ text')
    return texte.trim()
  } catch {
    throw new ErreurHandy('Handy a rendu un résultat illisible.', 'sortie')
  }
}
