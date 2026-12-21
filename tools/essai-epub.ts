// Essai complet de l'atelier EPUB, sans interface : enchaîne les vrais modules du cœur comme le fait l'atelier.
//   lireEpub -> construireLivreEpub -> prononciation -> synthetiserLivre (vrai Piper, vrai encodeur MP3)
//   -> exporterLivre (sans puis avec mot de passe) -> lireZipLivre (aller-retour du lecteur).
// Usage : npx tsx tools/essai-epub.ts <livre.epub> <dossier-de-travail> [--depuis I] [--chapitres N] [--mots] [--piper <dossier-piper>]
//   <livre.epub>  = fichier NON FIABLE (téléchargé) : lu seulement, jamais exécuté.
//   <dossier-de-travail> = hors dépôt et hors OneDrive (zones temporaires de la session).
//   --piper = dossier contenant venv312/bin/piper et voix/fr_FR-upmc-medium.onnx (défaut ~/livractif-piper).
//   --depuis = rang (0-based) du premier chapitre essayé : saute l'en-tête de Project Gutenberg (défaut 0).
//   --mots  = affiche seulement les mots à vérifier, sans synthèse.
// Locuteur 0 = Jessica, vitesse 1, MP3 48 kbit/s : réglages provisoires du plan 3.
// @ts-expect-error jsdom n'a pas de déclarations de types installées ; il ne sert qu'à cet outil
import { JSDOM } from 'jsdom'
import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

;(globalThis as unknown as { DOMParser: unknown }).DOMParser = new JSDOM('').window.DOMParser // comme les tests du cœur (environnement jsdom)

const { lireEpub } = await import('../src/core/epub')
const { construireLivreEpub } = await import('../src/core/livre-epub')
const { motsAVerifier } = await import('../src/core/prononciation')
const { validerLivre } = await import('../src/core/format')
const { dechiffrer } = await import('../src/core/conteneur')
const { lireZipLivre } = await import('../src/reader/import-zip')
const { synthetiserLivre } = await import('../atelier/renderer/synthese')
const { exporterLivre } = await import('../atelier/renderer/exporter')
const { ecrireAudioChapitreMain, lireAudioChapitreMain, synthetiserChapitreMain } = await import('../atelier/main/piper-ipc')
type ProjetEpub = import('../src/core/assemblage').ProjetEpub
type EntreePrononciation = import('../src/core/prononciation').EntreePrononciation

const exec = promisify(execFile)
const args = process.argv.slice(2)
const drapeau = (n: string) => args.includes(n)
const valeur = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined)
const positionnels = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--chapitres', '--piper', '--depuis'].includes(args[i - 1])))
const [epubArg, travailArg] = positionnels
if (!epubArg || !travailArg) {
  console.error('Usage : npx tsx tools/essai-epub.ts <livre.epub> <dossier-de-travail> [--chapitres N] [--mots] [--piper <dossier>]')
  process.exit(2)
}
const NB_CHAPITRES = Number(valeur('--chapitres') ?? 3)
const DEPUIS = Number(valeur('--depuis') ?? 0)
const racinePiper = resolve(valeur('--piper') ?? join(homedir(), 'livractif-piper'))
const piper = { programme: join(racinePiper, 'venv312/bin/piper'), modele: join(racinePiper, 'voix/fr_FR-upmc-medium.onnx'), locuteur: 0 }
const travail = resolve(travailArg)

const sec = (ms: number) => (ms / 1000).toFixed(1)
const mo = (o: number) => (o / 1024 / 1024).toFixed(2)
const hms = (s: number) => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min ${String(Math.round(s % 60)).padStart(2, '0')} s`

// --- 1. Ouverture et découpage
const octetsEpub = new Uint8Array(await readFile(resolve(epubArg)))
const epub = lireEpub(octetsEpub)
const complet = construireLivreEpub(epub, 'upmc Jessica')
const phrasesTotal = complet.livre.chapitres.reduce((n, c) => n + c.phrases.length, 0)
console.log(`EPUB : « ${epub.titre} », ${epub.auteur}, langue ${epub.langue}`)
console.log(`Chapitres lus : ${epub.chapitres.length} ; chapitres avec phrases : ${complet.livre.chapitres.length} ; phrases : ${phrasesTotal} ; avertissements : ${epub.avertissements.length}`)
for (const a of epub.avertissements.slice(0, 10)) console.log(`  avertissement : ${a}`)
const caracteres = complet.livre.chapitres.reduce((n, c) => n + c.phrases.reduce((m, p) => m + p.texte.length, 0), 0)
console.log(`Caractères : ${caracteres} (environ ${Math.round(caracteres / 6)} mots)`)

// --- 2. Mots à vérifier
const mots = motsAVerifier(complet.livre.chapitres.slice(DEPUIS, DEPUIS + NB_CHAPITRES).flatMap((c) => c.phrases.map((p) => p.texte)))
console.log(`Mots à vérifier (chapitres essayés) : ${mots.length}`)
for (const m of mots.slice(0, 25)) console.log(`  ${m.mot}\t${m.raison}\t×${m.occurrences}\t${m.exemple.slice(0, 70)}`)
if (drapeau('--mots')) process.exit(0)

// Les cinq mots corrigés sont choisis parmi les premiers résultats du détecteur ; « dit » = lecture plausible.
const LECTURES: Record<string, string> = {
  XIVe: 'quatorzième', XVe: 'quinzième', XVIe: 'seizième', XVIIe: 'dix-septième', XVIIIe: 'dix-huitième',
  XIV: 'quatorze', XV: 'quinze', XVI: 'seize', XVII: 'dix-sept', XVIII: 'dix-huit', XIX: 'dix-neuf', XX: 'vingt',
  II: 'deux', III: 'trois', IV: 'quatre', VI: 'six', VII: 'sept', VIII: 'huit', IX: 'neuf', XI: 'onze', XII: 'douze', XIII: 'treize',
  Ier: 'premier', '1er': 'premier', '2e': 'deuxième', '1re': 'première',
  '30': 'trente', '100': 'cent', '1000': 'mille', '1 000': 'mille',
  '1759': 'dix-sept cent cinquante-neuf', '1755': 'dix-sept cent cinquante-cinq',
  '1738': 'dix-sept cent trente-huit', '1768': 'dix-sept cent soixante-huit', XXVII: 'vingt-sept',
  XXX: 'trente', M: 'monsieur', MM: 'messieurs', NB: 'notez bien',
}
const prononciation: EntreePrononciation[] = []
for (const m of mots) {
  const dit = LECTURES[m.mot]
  if (dit && prononciation.length < 5) prononciation.push({ ecrit: m.mot, dit })
}
if (prononciation.length < 5) {
  for (const m of mots) {
    if (prononciation.length >= 5) break
    if (!prononciation.some((e) => e.ecrit === m.mot)) prononciation.push({ ecrit: m.mot, dit: m.mot.toLowerCase() })
  }
}
console.log(`Entrées de prononciation appliquées (${prononciation.length}) : ${prononciation.map((e) => `${e.ecrit} -> ${e.dit}`).join(' ; ')}`)

// --- 3. Projet limité aux N premiers chapitres (essai) : même structure qu'un livre court
function limiter(p: ProjetEpub, n: number, depuis = DEPUIS): ProjetEpub {
  // Rang audio renuméroté : le chapitre k de l'essai porte l'audio k (comme construireLivreEpub).
  const chapitres = p.livre.chapitres.slice(depuis, depuis + n).map((c, k) => ({ ...c, phrases: c.phrases.map((ph) => ({ ...ph, audio: k })) }))
  return {
    ...p,
    prononciation,
    livre: { ...p.livre, chapitres, audios: p.livre.audios.slice(0, chapitres.length) },
    voixAJour: Object.fromEntries(chapitres.map((c) => [c.id, false])),
  }
}
const projet0 = limiter(complet, NB_CHAPITRES)
const phrasesEssai = projet0.livre.chapitres.reduce((n, c) => n + c.phrases.length, 0)
console.log(`Essai sur ${projet0.livre.chapitres.length} chapitre(s) : ${phrasesEssai} phrases (${projet0.livre.chapitres.map((c) => `${c.titre.slice(0, 40)} [${c.phrases.length}]`).join(' ; ')})`)

// --- 4. Adaptateur : les vraies fonctions du processus principal à la place de l'API Electron
await rm(travail, { recursive: true, force: true })
const verifier = (c: string) => c
function adaptateur(compteur: { appels: number[]; chapitresVus: number }) {
  return {
    synthetiserChapitre: async (textes: string[], vitesse: number) => {
      compteur.appels.push(textes.length)
      return synthetiserChapitreMain({ piper, textes, vitesse })
    },
    ecrireAudioChapitre: (d: string, i: number, mp3: Uint8Array) => ecrireAudioChapitreMain(verifier, d, i, mp3),
    lireAudioChapitre: (d: string, i: number) => lireAudioChapitreMain(verifier, d, i),
  }
}

// --- 5. Scénario de reprise (dossier séparé) : arrêt après le premier chapitre, relance
{
  const dossier = join(travail, 'reprise')
  await mkdir(dossier, { recursive: true })
  const c1 = { appels: [] as number[], chapitresVus: 0 }
  const ctl = new AbortController()
  const petit = limiter(complet, Math.min(2, projet0.livre.chapitres.length))
  const apres1 = await synthetiserLivre({
    api: adaptateur(c1), dossier, projet: petit, vitesse: 1, signal: ctl.signal,
    progression: (f) => { if (f.chapitre === 1) c1.chapitresVus++; if (c1.chapitresVus >= 2) ctl.abort() }, // 2 appels = départ + fin du chapitre 1
  })
  const faits1 = Object.values(apres1.voixAJour).filter(Boolean).length
  const c2 = { appels: [] as number[], chapitresVus: 0 }
  const fin = await synthetiserLivre({ api: adaptateur(c2), dossier, projet: apres1, vitesse: 1, signal: new AbortController().signal, progression: () => {} })
  const faits2 = Object.values(fin.voixAJour).filter(Boolean).length
  console.log(`REPRISE : 1re passe = ${c1.appels.length} appel(s) Piper, ${faits1}/${petit.livre.chapitres.length} chapitre(s) fait(s) ; relance = ${c2.appels.length} appel(s) Piper, ${faits2}/${petit.livre.chapitres.length} fait(s)`)
  console.log(`REPRISE ${c1.appels.length === 1 && c2.appels.length === petit.livre.chapitres.length - 1 && faits2 === petit.livre.chapitres.length ? 'OK' : 'ECHEC'} : seuls les chapitres restants ont été refaits`)
}

// --- 6. Synthèse complète de l'essai, chronométrée
const dossier = join(travail, 'projet')
await mkdir(dossier, { recursive: true })
const cmp = { appels: [] as number[], chapitresVus: 0 }
const t0 = performance.now()
const projet = await synthetiserLivre({
  api: adaptateur(cmp), dossier, projet: projet0, vitesse: 1, signal: new AbortController().signal,
  progression: (f) => console.log(`  chapitre ${f.chapitre}/${f.total} (${f.phrases} phrases) ${sec(performance.now() - t0)} s`),
})
const dureeSynthese = performance.now() - t0
const audioS = projet.livre.chapitres.reduce((n, c) => n + c.phrases[c.phrases.length - 1].fin, 0)
console.log(`SYNTHÈSE : ${sec(dureeSynthese)} s de calcul pour ${hms(audioS)} d'audio (${audioS.toFixed(0)} s) -> ${((dureeSynthese / 1000) / (audioS / 3600)).toFixed(0)} s de calcul par heure d'audio (${(audioS / (dureeSynthese / 1000)).toFixed(1)} fois le temps réel)`)
console.log(`Appels Piper : ${cmp.appels.length} (phrases envoyées par appel : ${cmp.appels.join(', ')}), non envoyées car muettes : ${phrasesEssai - cmp.appels.reduce((a, b) => a + b, 0)}`)
console.log(`Estimation du livre entier (${phrasesTotal} phrases, ~${Math.round(audioS * (phrasesTotal / phrasesEssai) / 3600 * 10) / 10} h d'audio) : ~${Math.round(dureeSynthese / 1000 * (phrasesTotal / phrasesEssai) / 60)} min de calcul (proportionnel aux phrases)`)

// --- 7. Bornes : cohérence, et durée réelle du MP3 (ffprobe sert seulement de mesure, jamais de dépendance)
let bornesOk = true
for (const [i, c] of projet.livre.chapitres.entries()) {
  let prec = -1
  for (const p of c.phrases) {
    if (!(p.fin > p.debut) || p.debut < prec) bornesOk = false
    prec = p.fin
  }
  const f = join(dossier, 'audio', `chapitre-${String(i + 1).padStart(3, '0')}.mp3`)
  let reelle = NaN
  try {
    const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f])
    reelle = Number(stdout)
  } catch { /* ffprobe absent : mesure ignorée */ }
  const derniere = c.phrases[c.phrases.length - 1].fin
  console.log(`  chapitre ${i + 1} : ${c.phrases.length} phrases, dernière fin ${derniere.toFixed(2)} s, MP3 ${reelle.toFixed(2)} s (écart ${(reelle - derniere).toFixed(3)} s), ${mo((await stat(f)).size)} Mo`)
}
console.log(`BORNES : ${bornesOk ? 'OK (fin > debut, croissantes)' : 'INCOHÉRENTES'}`)
console.log(`Premier debut chapitre 1 = ${projet.livre.chapitres[0].phrases[0].debut.toFixed(4)} s (attendu RETARD_MP3_S = 0,0501)`)

// --- 8. Export sans puis avec mot de passe, puis aller-retour du lecteur
const lireAudioChapitre = (d: string, i: number) => lireAudioChapitreMain(verifier, d, i)
let refus = 'aucun'
try { await exporterLivre({ projet, lireAudioChapitre, dossier }) } catch (e) { refus = (e as Error).message }
console.log(`Export sans confirmation des droits : refusé -> ${refus}`)
const zip = await exporterLivre({ projet, lireAudioChapitre, dossier, droitsConfirmes: true })
const zipMdp = await exporterLivre({ projet, lireAudioChapitre, dossier, droitsConfirmes: true, motDePasse: 'essai-atelier' })
await writeFile(join(travail, 'candide-essai.zip'), new Uint8Array(await zip.arrayBuffer()))
await writeFile(join(travail, 'candide-essai-mdp.zip'), new Uint8Array(await zipMdp.arrayBuffer()))
console.log(`ZIP : sans mot de passe ${mo(zip.size)} Mo ; avec mot de passe ${mo(zipMdp.size)} Mo`)
const lu = await lireZipLivre(zip)
validerLivre(lu.livre)
const lu2 = await lireZipLivre(await dechiffrer(zipMdp, 'essai-atelier'))
validerLivre(lu2.livre)
const sig = (l: typeof lu) => `${l.livre.chapitres.length} chapitres, ${l.livre.chapitres.reduce((n, c) => n + c.phrases.length, 0)} phrases, ${l.audios.length} audios, source ${l.livre.source.type} / ${l.livre.source.voix}`
console.log(`ALLER-RETOUR lecteur (sans mdp) : validerLivre OK ; ${sig(lu)}`)
console.log(`ALLER-RETOUR lecteur (avec mdp) : validerLivre OK ; ${sig(lu2)}`)
const memeAudio = (await Promise.all(lu.audios.map(async (a, i) => a.size === (await lireAudioChapitreMain(verifier, dossier, i))!.length))).every(Boolean)
console.log(`Audios du zip = audios fabriqués : ${memeAudio ? 'oui (tailles identiques)' : 'NON'}`)
console.log(`Fichiers : ${join(travail, 'candide-essai.zip')} ; MP3 : ${join(dossier, 'audio')}`)
await writeFile(join(travail, 'livre.json'), JSON.stringify(projet.livre))
