import { zipSync, strToU8, type Zippable } from 'fflate'
import type { Livre } from './format'

/** Assemble le livre préparé : livre.json en premier (compressé), puis les MP3 sans compression. */
export function construireZip(livre: Livre, audios: Uint8Array[]): Uint8Array {
  if (audios.length !== livre.audios.length) {
    throw new Error(`Le livre annonce ${livre.audios.length} fichier(s) audio, mais ${audios.length} ont été fournis.`)
  }
  const contenu: Zippable = { 'livre.json': [strToU8(JSON.stringify(livre)), { level: 6 }] }
  livre.audios.forEach((chemin, i) => {
    contenu[chemin] = [audios[i], { level: 0 }]
  })
  return zipSync(contenu)
}
