// Assemblage de l'audio d'un chapitre (clips + pauses) et encodage MP3. Aucune E/S.
import type { Pcm } from './audio-clip'
import lamejs from './vendor/lame.all.js'

export const PAUSE_PHRASE = 0.35
export const PAUSE_PARAGRAPHE = 0.8
export const DUREE_MUETTE = 0.3
export const DEBIT_MP3_KBPS = 48

export type EncodeurMp3 = (pcm: Pcm) => Uint8Array

export interface ClipChapitre { pcm: Pcm | null; para: number }
export interface Borne { debut: number; fin: number }

/** Les pauses et la phrase muette suivent la vitesse de lecture : plus lent = pauses plus longues. */
export function assemblerChapitre(
  clips: ClipChapitre[],
  frequenceParDefaut = 22050,
  vitesse = 1,
): { pcm: Pcm; bornes: Borne[] } {
  if (typeof vitesse !== 'number' || !Number.isFinite(vitesse) || vitesse <= 0) {
    throw new Error(`Vitesse de lecture invalide (${String(vitesse)}) : un nombre strictement positif est attendu.`)
  }
  if (clips.length === 0) throw new Error("Aucune phrase à assembler : le chapitre est vide.")
  const frequences = new Set(clips.flatMap((c) => (c.pcm ? [c.pcm.frequence] : [])))
  if (frequences.size > 1) {
    throw new Error(`Les clips n'ont pas la même fréquence d'échantillonnage (${[...frequences].join(', ')} Hz).`)
  }
  const frequence = frequences.size === 1 ? [...frequences][0] : frequenceParDefaut

  const muet = Math.round((DUREE_MUETTE / vitesse) * frequence)
  // Un clip absent ou vide (0 échantillon) compte comme une phrase muette.
  const plein = (c: ClipChapitre) => (c.pcm && c.pcm.echantillons.length > 0 ? c.pcm : null)
  const longueur = (c: ClipChapitre) => plein(c)?.echantillons.length ?? muet
  const pause = (i: number) =>
    Math.round(((clips[i].para === clips[i - 1].para ? PAUSE_PHRASE : PAUSE_PARAGRAPHE) / vitesse) * frequence)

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
    const p = plein(c)
    if (p) echantillons.set(p.echantillons, debuts[i])
  })
  const bornes = clips.map((c, i) => ({ debut: debuts[i] / frequence, fin: (debuts[i] + longueur(c)) / frequence }))
  return { pcm: { echantillons, frequence }, bornes }
}

const FREQUENCES_MP3 = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000]

export function encoderMp3(pcm: Pcm): Uint8Array {
  if (!FREQUENCES_MP3.includes(pcm.frequence)) {
    throw new Error(`Fréquence d'échantillonnage non gérée pour le MP3 : ${pcm.frequence} Hz.`)
  }
  let encodeur
  try {
    encodeur = new lamejs.Mp3Encoder(1, pcm.frequence, DEBIT_MP3_KBPS)
  } catch (e) {
    throw new Error(`Encodeur MP3 indisponible : ${e instanceof Error ? e.message : String(e)}`)
  }
  const morceaux: Uint8Array[] = []
  const ajouter = (m: Int8Array) => {
    if (m.length) morceaux.push(new Uint8Array(m.buffer, m.byteOffset, m.length))
  }
  // Conversion par blocs de 1152 dans un tampon réutilisé (lamejs copie ce qu'il garde).
  const bloc = new Int16Array(1152)
  const n = pcm.echantillons.length
  for (let i = 0; i < n; i += 1152) {
    const m = Math.min(1152, n - i)
    for (let j = 0; j < m; j++) {
      const v = Math.max(-1, Math.min(1, pcm.echantillons[i + j]))
      bloc[j] = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff)
    }
    ajouter(encodeur.encodeBuffer(bloc.subarray(0, m)))
  }
  ajouter(encodeur.flush())
  const sortie = new Uint8Array(morceaux.reduce((t, m) => t + m.length, 0))
  let o = 0
  for (const m of morceaux) { sortie.set(m, o); o += m.length }
  return sortie
}
