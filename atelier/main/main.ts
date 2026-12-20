// Processus principal : fenêtre, disque, Handy. L'interface n'a aucun accès direct à Node (contextIsolation).
import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { candidatsHandy, transcrireClip, trouverHandy, type Moteur } from '../../src/core/handy'
import { dossierAMemoriser, dossierSortieSuggere } from './export-dossier'
import { executerHandy, fichierExiste, globSimple } from './handy-ipc'
import { idDuProjet, titreDuProjet } from '../../src/core/assemblage'
import {
  ecrireAudioChapitreMain,
  lireAudioChapitreMain,
  lireReglagesPiper,
  memoriserPiper,
  synthetiserChapitreMain,
  trouverPiperConfigure,
} from './piper-ipc'
import { lireEpubDisque } from './epub-ipc'
import { dossierProjet, journalFichier, lireProjet, sauverProjet } from './projet'

const URL_DEV = process.env.ATELIER_DEV_URL
// Mesuré (docs/atelier-mesure-handy.md) : environ 2,4 s par clip de 8 s ; 60 s laissent une grande marge.
const DELAI_HANDY_MS = 60_000

const racineProjets = () => join(app.getPath('userData'), 'projets')
const fichierReglages = () => join(app.getPath('userData'), 'reglages.json')

async function lireReglages(): Promise<{ handy?: string; piper?: { programme: string; modele: string; locuteur: number }; sources?: string[]; dernierDossierExport?: string }> {
  try {
    return JSON.parse(await readFile(fichierReglages(), 'utf8'))
  } catch {
    return {}
  }
}

// L'interface ne lit et n'écrit que ce que l'enseignant a choisi (dialogues) et le dossier des projets.
const autorises = new Set<string>()
const estDans = (chemin: string, racine: string) => {
  const c = resolve(chemin)
  return c === racine || c.startsWith(racine + sep)
}
/** Un dossier DAISY choisi par l'enseignant reste lisible aux ouvertures suivantes (reprise d'un projet). */
async function memoriserSource(dossier: string) {
  autorises.add(resolve(dossier))
  const r = await lireReglages()
  if ((r.sources ?? []).includes(dossier)) return
  await mkdir(app.getPath('userData'), { recursive: true })
  await writeFile(fichierReglages(), JSON.stringify({ ...r, sources: [...(r.sources ?? []), dossier] }))
}
function verifier(chemin: string): string {
  const c = resolve(chemin)
  if (![...autorises, resolve(racineProjets())].some((r) => estDans(c, r))) throw new Error('Chemin non autorisé.')
  return c
}

function creerFenetre() {
  const fenetre = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'LivrActif — Atelier',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  if (URL_DEV) void fenetre.loadURL(URL_DEV)
  else void fenetre.loadFile(join(__dirname, 'renderer', 'index.html'))
}

function brancherPont() {
  ipcMain.handle('dialogue:dossier', async (_e, titre: string) => {
    const r = await dialog.showOpenDialog({ title: titre, properties: ['openDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    await memoriserSource(r.filePaths[0])
    return r.filePaths[0]
  })
  ipcMain.handle('dialogue:fichier', async (_e, titre: string, extensions: string[]) => {
    const r = await dialog.showOpenDialog({ title: titre, properties: ['openFile'], filters: [{ name: titre, extensions }] })
    if (r.canceled || !r.filePaths[0]) return null
    autorises.add(resolve(r.filePaths[0]))
    return r.filePaths[0]
  })
  ipcMain.handle('dialogue:epub', async () => {
    const r = await dialog.showOpenDialog({ title: 'Choisir un livre EPUB', properties: ['openFile'], filters: [{ name: 'Livre EPUB', extensions: ['epub'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    return lireEpubDisque(r.filePaths[0]) // le chemin reste dans le processus principal : il n'est pas ajouté à `autorises`
  })
  ipcMain.handle('dialogue:sortie', async (_e, nom: string) => {
    const reglages = await lireReglages()
    const proposition = dossierSortieSuggere(reglages, homedir())
    // Le dossier proposé est créé au besoin pour que la fenêtre s'y ouvre.
    await mkdir(proposition, { recursive: true }).catch(() => undefined)
    const r = await dialog.showSaveDialog({ title: 'Enregistrer le livre', defaultPath: join(proposition, nom) })
    if (r.canceled || !r.filePath) return null
    autorises.add(resolve(r.filePath))
    const aMemoriser = dossierAMemoriser(r.filePath)
    if (aMemoriser) {
      await mkdir(app.getPath('userData'), { recursive: true })
      await writeFile(fichierReglages(), JSON.stringify({ ...(await lireReglages()), dernierDossierExport: aMemoriser }))
    }
    return r.filePath
  })
  // Montre le fichier exporté dans le Finder ou l'Explorateur (aucun accès réseau).
  ipcMain.handle('systeme:montrer-fichier', (_e, chemin: string) => shell.showItemInFolder(verifier(chemin)))
  ipcMain.handle('fs:lire', async (_e, chemin: string) => new Uint8Array(await readFile(verifier(chemin))))
  ipcMain.handle('fs:existe', (_e, chemin: string) => fichierExiste(verifier(chemin)))
  ipcMain.handle('fs:ecrire', async (_e, chemin: string, octets: Uint8Array) => {
    const c = verifier(chemin)
    await mkdir(dirname(c), { recursive: true })
    await writeFile(c, octets)
  })

  ipcMain.handle('handy:trouver', async () => {
    const { handy } = await lireReglages()
    const essais = [...(handy ? [handy] : []), ...(await candidatsHandy(process.platform === 'win32' ? 'win32' : 'darwin', process.env, globSimple))]
    return { chemin: await trouverHandy(essais, fichierExiste), essais }
  })
  ipcMain.handle('handy:definir', async (_e, chemin: string) => {
    await mkdir(app.getPath('userData'), { recursive: true })
    await writeFile(fichierReglages(), JSON.stringify({ ...(await lireReglages()), handy: chemin }))
  })
  ipcMain.handle('handy:ecrire-wav', async (_e, octets: Uint8Array) => {
    const chemin = join(tmpdir(), 'livractif-atelier-clip.wav')
    await writeFile(chemin, octets)
    return chemin
  })
  ipcMain.handle('handy:transcrire', async (_e, wav: string, moteur: Moteur) => {
    const { handy } = await lireReglages()
    const essais = [...(handy ? [handy] : []), ...(await candidatsHandy(process.platform === 'win32' ? 'win32' : 'darwin', process.env, globSimple))]
    const chemin = await trouverHandy(essais, fichierExiste)
    return transcrireClip({ handy: chemin ?? essais[0] ?? 'handy', wav, moteur, executer: executerHandy, delaiMs: DELAI_HANDY_MS })
  })

  ipcMain.handle('piper:trouver', async () =>
    trouverPiperConfigure(await lireReglagesPiper(fichierReglages()), process.platform === 'win32' ? 'win32' : 'darwin', process.env, fichierExiste),
  )
  ipcMain.handle('piper:definir', (_e, programme: string, modele: string, locuteur: number) =>
    memoriserPiper(fichierReglages(), programme, modele, locuteur),
  )
  ipcMain.handle('piper:synthetiser', async (_e, textes: string[], vitesse: number) =>
    synthetiserChapitreMain({ piper: (await lireReglagesPiper(fichierReglages())).piper, textes, vitesse }),
  )
  ipcMain.handle('piper:ecrire-audio', (_e, d: string, chapitre: number, mp3: Uint8Array) => ecrireAudioChapitreMain(verifier, d, chapitre, mp3))
  ipcMain.handle('piper:lire-audio', (_e, d: string, chapitre: number) => lireAudioChapitreMain(verifier, d, chapitre))

  ipcMain.handle('projet:dossier', async (_e, id: string) => {
    const d = dossierProjet(racineProjets(), id)
    await mkdir(d, { recursive: true })
    return d
  })
  ipcMain.handle('projet:liste', async () => {
    const racine = racineProjets()
    let noms: string[] = []
    try {
      noms = await readdir(racine)
    } catch {
      return []
    }
    const liste = []
    for (const n of noms) {
      const p = await lireProjet(join(racine, n)).catch(() => null)
      if (p) liste.push({ id: idDuProjet(p), titre: titreDuProjet(p), dossier: join(racine, n) })
    }
    return liste
  })
  ipcMain.handle('projet:lire', (_e, d: string) => lireProjet(verifier(d)))
  ipcMain.handle('projet:sauver', (_e, d: string, p) => sauverProjet(verifier(d), p))
  ipcMain.handle('journal:lire', (_e, d: string) => journalFichier(verifier(d)).lire())
  ipcMain.handle('journal:ajouter', (_e, d: string, r) => journalFichier(verifier(d)).ajouter(r))
}

void app.whenReady().then(async () => {
  // Aucune requête réseau : ni l'audio ni le texte d'un livre de bibliothèque ne quittent l'ordinateur.
  session.defaultSession.webRequest.onBeforeRequest((d, rappel) => {
    const ok = /^(file|data|blob|devtools):/.test(d.url) || (!!URL_DEV && d.url.startsWith(URL_DEV)) || (!!URL_DEV && d.url.startsWith(URL_DEV.replace(/^http/, 'ws')))
    rappel({ cancel: !ok })
  })
  for (const d of (await lireReglages()).sources ?? []) autorises.add(resolve(d))
  brancherPont()
  creerFenetre()
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && creerFenetre())
})
app.on('window-all-closed', () => app.quit())
