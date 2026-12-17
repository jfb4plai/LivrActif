// Usage : npx tsx tools/daisy-vers-livre.ts <dossier-daisy> <sortie.zip>
// Convertit un DAISY 2.02 « texte intégral » en livre préparé (.zip) pour LivrActif.
import { DOMParser } from 'linkedom'
import { readFile, writeFile, access, rename } from 'node:fs/promises'
import { join, resolve } from 'node:path'

;(globalThis as unknown as { DOMParser: unknown }).DOMParser = DOMParser

const { lireDaisyTexte, ErreurDaisy } = await import('../src/core/daisy-texte')
const { construireZip } = await import('../src/core/zip')
const { compterARelire } = await import('../src/core/format')

const [dossierArg, sortieArg] = process.argv.slice(2)
if (!dossierArg || !sortieArg) {
  console.error('Usage : npx tsx tools/daisy-vers-livre.ts <dossier-daisy> <sortie.zip>')
  process.exit(2)
}
const dossier = resolve(dossierArg)
const sortie = resolve(sortieArg)

const source = {
  lire: async (chemin: string) => new Uint8Array(await readFile(join(dossier, chemin))),
  existe: (chemin: string) => access(join(dossier, chemin)).then(() => true, () => false),
}

function duree(s: number): string {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.round(s % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

try {
  const { livre, sourcesAudio } = await lireDaisyTexte(source)
  const audios = await Promise.all(sourcesAudio.map(source.lire))
  const zip = construireZip(livre, audios)
  // Écriture dans un fichier temporaire puis renommage : aucun zip partiel en cas d'erreur.
  const temporaire = `${sortie}.partiel`
  await writeFile(temporaire, zip)
  await rename(temporaire, sortie)

  const phrases = livre.chapitres.flatMap((c) => c.phrases)
  const totalAudio = livre.audios.map((_, i) => Math.max(0, ...phrases.filter((p) => p.audio === i).map((p) => p.fin)))
  console.log(`Livre : ${livre.titre} (${livre.auteur})`)
  console.log(`Chapitres : ${livre.chapitres.length}`)
  console.log(`Phrases : ${phrases.length} (dont ${phrases.filter((p) => p.type === 'titre').length} titres)`)
  console.log(`Durée : ${duree(totalAudio.reduce((a, b) => a + b, 0))}`)
  console.log(`Phrases à relire : ${compterARelire(livre)}`)
  console.log(`Fichier : ${sortie} (${(zip.length / 1e6).toFixed(1)} Mo)`)
} catch (e) {
  console.error(e instanceof ErreurDaisy ? `Erreur : ${e.message}` : e)
  process.exit(1)
}
