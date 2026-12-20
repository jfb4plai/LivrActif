// Assemblage de l'audio d'un chapitre (clips + pauses) et encodage MP3. Aucune E/S.
import type { Pcm } from './audio-clip'
import lameSource from 'lamejs/lame.all.js?raw'

export const PAUSE_PHRASE = 0.35
export const PAUSE_PARAGRAPHE = 0.8
export const DUREE_MUETTE = 0.3
export const DEBIT_MP3_KBPS = 48

export type EncodeurMp3 = (pcm: Pcm) => Uint8Array

export interface ClipChapitre { pcm: Pcm | null; para: number }
export interface Borne { debut: number; fin: number }

export function assemblerChapitre(
  clips: ClipChapitre[],
  frequenceParDefaut = 22050,
): { pcm: Pcm; bornes: Borne[] } {
  if (clips.length === 0) throw new Error("Aucune phrase à assembler : le chapitre est vide.")
  const frequences = new Set(clips.flatMap((c) => (c.pcm ? [c.pcm.frequence] : [])))
  if (frequences.size > 1) {
    throw new Error(`Les clips n'ont pas la même fréquence d'échantillonnage (${[...frequences].join(', ')} Hz).`)
  }
  const frequence = frequences.size === 1 ? [...frequences][0] : frequenceParDefaut

  const muet = Math.round(DUREE_MUETTE * frequence)
  const longueur = (c: ClipChapitre) => (c.pcm ? c.pcm.echantillons.length : muet)
  const pause = (i: number) =>
    Math.round((clips[i].para === clips[i - 1].para ? PAUSE_PHRASE : PAUSE_PARAGRAPHE) * frequence)

  // Positions entières en échantillons : bornes exactes, sans dérive cumulée.
  const debuts: number[] = []
  let total = 0
  clips.forEach((c, i) => {
    if (i > 0) total += pause(i)
    debuts.push(total)
    total += longueur(c)
  })

  const echantillons = new Float32Array(total)
  clips.forEach((c, i) => {
    if (c.pcm) echantillons.set(c.pcm.echantillons, debuts[i])
  })
  const bornes = clips.map((c, i) => ({ debut: debuts[i] / frequence, fin: (debuts[i] + longueur(c)) / frequence }))
  return { pcm: { echantillons, frequence }, bornes }
}

// L'entrée npm de lamejs plante (MPEGMode non défini) : on évalue le bundle lame.all.js, une seule fois.
type Mp3EncoderLame = {
  encodeBuffer(pcm: Int16Array): Int8Array
  flush(): Int8Array
}
type LameJs = { Mp3Encoder: new (canaux: number, frequence: number, kbps: number) => Mp3EncoderLame }
let lame: LameJs | undefined
function chargerLame(): LameJs {
  lame ??= new Function(`${lameSource}; return lamejs`)() as LameJs
  return lame
}

const FREQUENCES_MP3 = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000]

export function encoderMp3(pcm: Pcm): Uint8Array {
  if (!FREQUENCES_MP3.includes(pcm.frequence)) {
    throw new Error(`Fréquence d'échantillonnage non gérée pour le MP3 : ${pcm.frequence} Hz.`)
  }
  const entiers = new Int16Array(pcm.echantillons.length)
  for (let i = 0; i < entiers.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm.echantillons[i]))
    entiers[i] = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff)
  }
  const encodeur = new (chargerLame().Mp3Encoder)(1, pcm.frequence, DEBIT_MP3_KBPS)
  const morceaux: Uint8Array[] = []
  const ajouter = (m: Int8Array) => {
    if (m.length) morceaux.push(new Uint8Array(m.buffer, m.byteOffset, m.length))
  }
  for (let i = 0; i < entiers.length; i += 1152) ajouter(encodeur.encodeBuffer(entiers.subarray(i, i + 1152)))
  ajouter(encodeur.flush())
  const sortie = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0))
  let o = 0
  for (const m of morceaux) { sortie.set(m, o); o += m.length }
  return sortie
}
