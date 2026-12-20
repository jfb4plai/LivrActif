// Essai de Piper et de l'encodage MP3 (mesure, pas de code livré).
// Usage : npx tsx tools/essai-piper.ts <dossier-piper> <passage.txt> [jessica|pierre]
//   <dossier-piper> = ~/livractif-piper (venv312/, voix/fr_FR-upmc-medium.onnx), hors dépôt.
// Prérequis : npm install --no-save lamejs. ffmpeg ne sert qu'à RE-DÉCODER pour mesurer (outil de mesure).
// Écrit dans <dossier-piper>/essais/ : clips WAV, MP3 48/64, rapport.json.
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const require = createRequire(import.meta.url)
// Le point d'entrée npm de lamejs 1.2.1 plante (MPEGMode non défini) : on charge le bundle lame.all.js
// et on récupère la fonction globale `lamejs` qu'il définit. À reprendre à la tâche 6.
const lamejs = new Function(`${readFileSync(require.resolve('lamejs/lame.all.js'), 'utf8')}; return lamejs`)()

const [dossierArg, passageArg, voixArg = 'jessica'] = process.argv.slice(2)
const racine = resolve(dossierArg)
const essais = join(racine, 'essais')
const PAUSE_S = 0.35
const SPEAKER: Record<string, number> = { jessica: 0, pierre: 1 }
const modele = join(racine, 'voix', 'fr_FR-upmc-medium.onnx')
await mkdir(essais, { recursive: true })

// Découpage rudimentaire pour l'essai (le vrai découpage est la tâche 3) : Intl.Segmenter,
// puis les guillemets fermants isolés sont rattachés à la phrase précédente.
function phrases(texte: string): string[] {
  const out: string[] = []
  for (const p of texte.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    for (const s of new Intl.Segmenter('fr', { granularity: 'sentence' }).segment(p)) {
      const t = s.segment.trim()
      if (!t) continue
      if (t.startsWith('»') && out.length) out[out.length - 1] += ' ' + t
      else out.push(t)
    }
  }
  return out
}

// WAV 16 bits mono -> Int16Array + fréquence (cherche le bloc « data », ne suppose pas 44 octets).
function lireWav(buf: Buffer): { pcm: Int16Array; hz: number } {
  const hz = buf.readUInt32LE(24)
  let i = 12
  while (i + 8 <= buf.length) {
    const id = buf.toString('ascii', i, i + 4)
    const taille = buf.readUInt32LE(i + 4)
    if (id === 'data') {
      const fin = Math.min(buf.length, i + 8 + taille)
      const octets = buf.subarray(i + 8, fin)
      return { pcm: new Int16Array(octets.buffer.slice(octets.byteOffset, octets.byteOffset + (octets.length & ~1))), hz }
    }
    i += 8 + taille + (taille & 1)
  }
  throw new Error('WAV sans bloc data')
}

async function synthetiser(texte: string, sortie: string, voix: string): Promise<number> {
  const t0 = performance.now()
  // Commande retenue : une phrase par appel, texte sur stdin (-i via fichier évite les soucis de quotes).
  const entree = sortie.replace(/\.wav$/, '.txt')
  await writeFile(entree, texte + '\n', 'utf8')
  await exec(join(racine, 'venv312/bin/python'), [
    '-m', 'piper', '-m', modele, '-s', String(SPEAKER[voix]), '-i', entree, '-f', sortie,
  ])
  return performance.now() - t0
}

function encoder(pcm: Int16Array, hz: number, kbps: number): Uint8Array {
  const enc = new lamejs.Mp3Encoder(1, hz, kbps)
  const morceaux: Uint8Array[] = []
  for (let i = 0; i < pcm.length; i += 1152) {
    const m = enc.encodeBuffer(pcm.subarray(i, i + 1152))
    if (m.length) morceaux.push(m)
  }
  const f = enc.flush()
  if (f.length) morceaux.push(f)
  const total = morceaux.reduce((n, m) => n + m.length, 0)
  const out = new Uint8Array(total)
  let o = 0
  for (const m of morceaux) { out.set(m, o); o += m.length }
  return out
}

async function decoder(mp3: string, hz: number): Promise<Int16Array> {
  const { stdout } = await exec('ffmpeg', ['-v', 'error', '-i', mp3, '-f', 's16le', '-ac', '1', '-ar', String(hz), '-'],
    { encoding: 'buffer', maxBuffer: 1 << 29 })
  const b = stdout as unknown as Buffer
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1)))
}

// Premier échantillon dont l'énergie (fenêtre 2 ms) dépasse le seuil, à partir de `depuis`.
function debutSon(pcm: Int16Array, hz: number, depuis: number, seuilRel: number): number {
  const w = Math.round(hz * 0.002)
  let crete = 0
  for (let i = 0; i < pcm.length; i++) crete = Math.max(crete, Math.abs(pcm[i]))
  const seuil = crete * seuilRel
  for (let i = Math.max(0, Math.floor(depuis)); i + w < pcm.length; i += w) {
    let s = 0
    for (let k = 0; k < w; k++) s += pcm[i + k] ** 2
    if (Math.sqrt(s / w) > seuil) return i
  }
  return -1
}

// Décalage (en échantillons) qui maximise la corrélation entre une fenêtre de `ref` et de `dec`.
function decalage(ref: Int16Array, dec: Int16Array, debut: number, longueur: number, max: number): number {
  let meilleur = 0, score = -Infinity
  for (let d = -max; d <= max; d++) {
    let s = 0
    for (let i = 0; i < longueur; i += 2) {
      const a = ref[debut + i] ?? 0, b = dec[debut + i + d] ?? 0
      s += a * b
    }
    if (s > score) { score = s; meilleur = d }
  }
  return meilleur
}

const liste = phrases(await readFile(resolve(passageArg), 'utf8'))
console.log(`${liste.length} phrases, voix ${voixArg}`)

// 1. Synthèse phrase par phrase (une exécution de Piper par phrase).
const clips: Int16Array[] = []
const durees: number[] = []
let hz = 0
for (let i = 0; i < liste.length; i++) {
  const wav = join(essais, `${voixArg}-phrase-${String(i + 1).padStart(2, '0')}.wav`)
  const ms = await synthetiser(liste[i], wav, voixArg)
  const { pcm, hz: f } = lireWav(await readFile(wav))
  hz = f
  clips.push(pcm)
  durees.push(ms)
  console.log(`${i + 1}\t${(pcm.length / hz).toFixed(2)} s audio\t${(ms / 1000).toFixed(2)} s calcul`)
}
const audioS = clips.reduce((n, c) => n + c.length, 0) / hz
const calculS = durees.reduce((n, d) => n + d, 0) / 1000

// 2. Concaténation avec pauses ; instants de début calculés par comptage d'échantillons.
const pause = Math.round(PAUSE_S * hz)
const debuts: number[] = []
let n = 0
for (const c of clips) { debuts.push(n); n += c.length + pause }
const pcm = new Int16Array(n)
clips.forEach((c, i) => pcm.set(c, debuts[i]))
await writeFile(join(essais, `${voixArg}-reference.wav`), Buffer.concat([
  (() => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length * 2, 4); h.write('WAVEfmt ', 8)
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(hz, 24); h.writeUInt32LE(hz * 2, 28)
    h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length * 2, 40); return h })(),
  Buffer.from(pcm.buffer),
]))

const rapport: Record<string, unknown> = {
  voix: voixArg, hz, phrases: liste.length, audioS, calculS,
  calculParMinuteAudio: calculS / (audioS / 60), msParAppel: calculS * 1000 / liste.length,
}
const ref10 = debutSon(pcm, hz, debuts[9] - pause / 2, 0.02)
const ref20 = debutSon(pcm, hz, debuts[19] - pause / 2, 0.02)
rapport.silenceInitialPiperMs = { phrase10: (ref10 - debuts[9]) / hz * 1000, phrase20: (ref20 - debuts[19]) / hz * 1000 }

// 3. Encodage + ré-décodage + mesure du décalage.
for (const kbps of [48, 64]) {
  const t0 = performance.now()
  const mp3 = encoder(pcm, hz, kbps)
  const encMs = performance.now() - t0
  const chemin = join(essais, `${voixArg}-${kbps}.mp3`)
  await writeFile(chemin, mp3)
  const dec = await decoder(chemin, hz)
  const mesures: Record<string, number> = {}
  for (const [nom, debut] of [['phrase1', debuts[0]], ['phrase10', debuts[9]], ['phrase20', debuts[19]]] as const) {
    const xc = decalage(pcm, dec, debut, Math.min(hz, pcm.length - debut - 1), Math.round(hz * 0.2))
    mesures[`${nom}_xcorrMs`] = xc / hz * 1000
  }
  const dec10 = debutSon(dec, hz, debuts[9] - pause / 2, 0.02)
  const dec20 = debutSon(dec, hz, debuts[19] - pause / 2, 0.02)
  mesures.phrase10_energieMs = (dec10 - ref10) / hz * 1000
  mesures.phrase20_energieMs = (dec20 - ref20) / hz * 1000
  rapport[`mp3_${kbps}`] = {
    octets: mp3.length, MoParHeure: (mp3.length / (pcm.length / hz)) * 3600 / 1e6,
    dureeDecodeeS: dec.length / hz, dureeOrigineS: pcm.length / hz, encodageMs: encMs, ...mesures,
  }
}
await writeFile(join(essais, `${voixArg}-rapport.json`), JSON.stringify(rapport, null, 2))
console.log(JSON.stringify(rapport, null, 2))
