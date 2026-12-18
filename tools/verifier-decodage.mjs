// Vérifie le décodage Web Audio de l'atelier sur un vrai mp3 : durée comparée à ffprobe, contenu d'un extrait
// comparé à celui que coupe ffmpeg. Usage : atelier/node_modules/.bin/electron tools/verifier-decodage.mjs <fichier.mp3>
import { app, BrowserWindow } from 'electron'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const fichier = process.argv.find((a) => a.endsWith('.mp3'))
if (!fichier) {
  console.error('Donnez un fichier .mp3 en argument.')
  process.exit(2)
}
const DEBUT = 10
const LONGUEUR = 3 // secondes
const F = 16000

const dureeFfprobe = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', fichier]).toString())
const brut = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(DEBUT), '-t', String(LONGUEUR), '-i', fichier, '-ac', '1', '-ar', String(F), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 })
const reference = new Float32Array(brut.buffer, brut.byteOffset, brut.byteLength / 4)

// Pas de await au niveau du module : Electron attend la fin du chargement du module avant « ready » (blocage).
app.whenReady().then(verifier)

async function verifier() {
const fenetre = new BrowserWindow({ show: false, webPreferences: { contextIsolation: false, nodeIntegration: false } })
await fenetre.loadURL('about:blank')
const base64 = readFileSync(fichier).toString('base64')
const t0 = Date.now()
const r = await fenetre.webContents.executeJavaScript(`(async () => {
  const b = Uint8Array.from(atob(${JSON.stringify(base64)}), (c) => c.charCodeAt(0))
  const ctx = new AudioContext({ sampleRate: ${F} })
  const t = await ctx.decodeAudioData(b.buffer)
  await ctx.close()
  const c = t.getChannelData(0)
  const d = ${DEBUT} * ${F}
  return { duree: t.duration, frequence: t.sampleRate, extrait: Array.from(c.subarray(d, d + ${LONGUEUR} * ${F})), octetsPcm: t.length * 4 * t.numberOfChannels }
})()`)
const ms = Date.now() - t0
const metriques = app.getAppMetrics().map((m) => Math.round(m.memory.workingSetSize / 1024))

// Corrélation normalisée avec recherche d'un décalage (le décodeur de Chromium et ffmpeg ne coupent pas l'amorce MP3 pareil).
const x = Float32Array.from(r.extrait)
let meilleure = -1
for (let lag = -2400; lag <= 2400; lag += 1) {
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 3000; i < x.length - 3000; i += 3) {
    const a = x[i], b = reference[i + lag] ?? 0
    sxy += a * b; sxx += a * a; syy += b * b
  }
  const c = sxy / Math.sqrt(sxx * syy || 1)
  if (c > meilleure) meilleure = c
}
const ecart = Math.abs(r.duree - dureeFfprobe)
console.log(JSON.stringify({ fichier, dureeWebAudio: r.duree, dureeFfprobe, ecartSecondes: +ecart.toFixed(4), correlation: +meilleure.toFixed(4), msDecodage: ms, pcmMo: Math.round(r.octetsPcm / 1e6), memoireProcessusMo: Math.round(metriques.reduce((a, b) => a + b, 0) / 1024) }))
const ok = ecart < 0.05 && meilleure > 0.98
console.log(ok ? 'OK' : 'ECHEC')
app.exit(ok ? 0 : 1)
}
