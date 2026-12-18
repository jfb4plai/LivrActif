// Essai sans interface du cœur de l'atelier sur un vrai DAISY audio, avec Handy réel.
// Usage : npx tsx tools/essai-firmin.ts <dossier-daisy> <dossier-travail> passe <parakeet|whisper> [nb-clips]
//         npx tsx tools/essai-firmin.ts <dossier-daisy> <dossier-travail> bilan [sortie.zip]
// Décodage par ffmpeg (l'interface utilise Web Audio : même signal, vérifié dans docs/atelier-mesure-handy.md).
import { DOMParser } from 'linkedom'
import { execFile, spawn } from 'node:child_process'
import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

;(globalThis as unknown as { DOMParser: unknown }).DOMParser = DOMParser
const { lireDaisyAudio } = await import('../src/core/daisy-audio')
const { assemblerLivre } = await import('../src/core/assemblage')
const { transcrireLivre } = await import('../src/core/transcription')
const { enWav16 } = await import('../src/core/audio-clip')
const { MODELES, transcrireClip } = await import('../src/core/handy')
const { executerHandy } = await import('../atelier/main/handy-ipc')
const { journalFichier, sauverProjet } = await import('../atelier/main/projet')
const { exporterLivre } = await import('../atelier/renderer/exporter')
void enWav16

const [dossierArg, travailArg, commande, a, b] = process.argv.slice(2)
const dossier = resolve(dossierArg)
const travail = resolve(travailArg)
const HANDY = '/Applications/Handy.app/Contents/MacOS/handy'
await mkdir(travail, { recursive: true })

const daisy = await lireDaisyAudio({
  lire: async (c) => new Uint8Array(await readFile(join(dossier, c))),
  existe: (c) => access(join(dossier, c)).then(() => true, () => false),
})
const journal = journalFichier(travail)

function decoderFfmpeg(octets: Uint8Array) {
  return new Promise<{ echantillons: Float32Array; frequence: number }>((ok, ko) => {
    const p = spawn('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ar', '16000', '-ac', '1', 'pipe:1'])
    const morceaux: Buffer[] = []
    p.stdout.on('data', (d) => morceaux.push(d))
    p.on('close', (code) => {
      if (code !== 0) return ko(new Error(`ffmpeg ${code}`))
      const buf = Buffer.concat(morceaux)
      ok({ echantillons: new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4).slice(), frequence: 16000 })
    })
    p.stdin.on('error', () => {})
    p.stdin.end(octets)
  })
}

if (commande === 'passe') {
  const moteur = a as 'parakeet' | 'whisper'
  const limite = b ? Number(b) : daisy.clips.length
  const clips = daisy.clips.slice(0, limite)
  const wav = join(tmpdir(), `essai-firmin-${moteur}.wav`)
  const t0 = Date.now()
  let dernierPrint = 0
  const r = await transcrireLivre(
    clips,
    moteur,
    {
      lireFichier: async (nom) => new Uint8Array(await readFile(join(dossier, nom))),
      decoder: decoderFfmpeg,
      ecrireWav: async (o) => (await writeFile(wav, o), wav),
      transcrire: (w, m) => transcrireClip({ handy: HANDY, wav: w, moteur: m, executer: executerHandy, delaiMs: 60_000 }),
      journal,
    },
    {
      progression: (p) => {
        if (p.faits - dernierPrint >= 100 || p.faits === p.total) {
          dernierPrint = p.faits
          console.log(`${new Date().toISOString()} ${p.moteur} ${p.faits}/${p.total} erreurs=${p.erreurs} (${Math.round((Date.now() - t0) / 1000)} s) ${p.fichier}`)
        }
      },
    },
  )
  console.log(`FIN passe ${moteur} : ${JSON.stringify(r)} en ${Math.round((Date.now() - t0) / 1000)} s ; modèle ${MODELES[moteur]}`)
} else if (commande === 'bilan') {
  const projet = assemblerLivre(daisy, await journal.lire())
  projet.dossierSource = dossier
  await sauverProjet(travail, projet)
  const phrases = projet.livre.chapitres.flatMap((c) => c.phrases)
  const signaux = { vide: 0, erreur: 0, divergence: 0, un_moteur_vide: 0, court: 0 } as Record<string, number>
  for (const s of Object.values(projet.signaux) as unknown[]) for (const k of (Array.isArray(s) ? s : [s]) as string[]) signaux[k] = (signaux[k] ?? 0) + 1
  console.log(JSON.stringify({ clips: daisy.clips.length, phrases: phrases.length, vides: phrases.filter((p) => p.texte === '').length, signaux, avecAlternative: Object.keys(projet.alternatives).length }))
  if (a) {
    const blob = await exporterLivre({ projet, lireAudio: async (n) => new Uint8Array(await readFile(join(dossier, n))), destinataire: 'E01', motDePasse: 'essai-firmin-2026' })
    await writeFile(resolve(a), new Uint8Array(await blob.arrayBuffer()))
    console.log(`export ${a} : ${(blob.size / 1e6).toFixed(1)} Mo`)
  }
}
void execFile
