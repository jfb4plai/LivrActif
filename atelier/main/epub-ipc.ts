// Lecture du fichier .epub choisi : ne renvoie que le nom du fichier et son contenu, jamais le chemin.
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

export async function lireEpubDisque(chemin: string): Promise<{ nom: string; octets: Uint8Array }> {
  return { nom: basename(chemin), octets: new Uint8Array(await readFile(chemin)) }
}
