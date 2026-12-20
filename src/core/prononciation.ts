// Prononciation : corrige ce que dit la voix, jamais ce qui est affiché.
import { motEntierRegex } from './dictionnaire'

export interface EntreePrononciation {
  ecrit: string
  dit: string
}

export interface MotAVerifier {
  mot: string
  raison: 'chiffre_romain' | 'sigle' | 'nombre' | 'ordinal' | 'majuscules'
  occurrences: number
  exemple: string
}

// Découpe une ligne CSV sur « ; » avec guillemets (même logique que le dictionnaire du livre).
function champs(ligne: string): string[] {
  const sortie: string[] = []
  let cur = ''
  let guillemets = false
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]
    if (guillemets) {
      if (c === '"' && ligne[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') guillemets = false
      else cur += c
    } else if (c === '"') guillemets = true
    else if (c === ';') {
      sortie.push(cur)
      cur = ''
    } else cur += c
  }
  sortie.push(cur)
  return sortie.map((x) => x.trim())
}

/** CSV « écrit;dit » ; en-tête `ecrit;dit` facultatif ; lignes vides ou sans « écrit » ignorées. */
export function lirePrononciation(csv: string): EntreePrononciation[] {
  return csv
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map(champs)
    .filter(([ecrit, dit], i) => ecrit !== '' && !(i === 0 && ecrit.toLowerCase() === 'ecrit' && (dit ?? '').toLowerCase() === 'dit'))
    .map(([ecrit, dit]) => ({ ecrit, dit: dit ?? '' }))
}

/** Texte pour la voix : mots entiers, sensible à la casse, entrées longues d'abord, remplacement littéral. */
export function pourLaVoix(texte: string, dico: EntreePrononciation[]): string {
  let t = texte
  for (const { ecrit, dit } of [...dico].sort((a, b) => b.ecrit.length - a.ecrit.length)) {
    if (ecrit === '') continue
    t = t.replace(motEntierRegex(ecrit, 'gu'), () => dit)
  }
  return t
}

const ROMAIN = /^[IVXLCDM]{2,}$/
// Une seule lettre romaine n'est admise qu'avec suffixe et seulement I, V, X (Ier, Ve, Xe) : Le, De, Ce, Me restent exclus.
const ROMAIN_SUFFIXE = /^(?:[IVX]|[IVXLCDM]{2,})(?:er|ère|ème|e)$/
const ORDINAL_ARABE = /^\d+(?:er|ère|ème|re|e)$/
const NOMBRE = /^\d+(?:[.,\s]\d+)*$/u

function raisonDuMot(mot: string): MotAVerifier['raison'] | null {
  if (ROMAIN.test(mot)) return 'chiffre_romain'
  if (ROMAIN_SUFFIXE.test(mot) || ORDINAL_ARABE.test(mot)) return 'ordinal'
  if (NOMBRE.test(mot)) return 'nombre'
  if (/^\p{Lu}{2,6}$/u.test(mot)) return 'sigle'
  if (/^\p{Lu}{7,}$/u.test(mot)) return 'majuscules'
  return null
}

/** Mots que la voix risque de mal dire. Propose seulement : l'enseignant décide. */
export function motsAVerifier(textes: string[]): MotAVerifier[] {
  const trouves = new Map<string, MotAVerifier>()
  for (const texte of textes) {
    // Groupes de milliers (« 1 000 », espace, insécable, fine) : un seul jeton, séparateur normalisé en espace.
    const protege = texte.replace(/(?<!\d)\d{1,3}(?:[\s\u00A0\u202F]\d{3})+(?!\d)/gu, (g) => g.replace(/[\s\u00A0\u202F]/gu, '\u0001'))
    for (const brut of protege.split(/[\s'’]+/u)) {
      const mot = brut.replace(/\u0001/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
      if (mot === '') continue
      const raison = raisonDuMot(mot)
      if (!raison) continue
      const deja = trouves.get(mot)
      if (deja) deja.occurrences++
      else trouves.set(mot, { mot, raison, occurrences: 1, exemple: texte.trim() })
    }
  }
  return [...trouves.values()].sort((a, b) => b.occurrences - a.occurrences || a.mot.localeCompare(b.mot, 'fr'))
}

/** Vrai si `pourLaVoix` remplacerait `ecrit` dans ce texte (même correspondance : mot entier, casse respectée). */
export function contientEntree(texte: string, ecrit: string): boolean {
  return ecrit !== '' && motEntierRegex(ecrit, 'u').test(texte)
}
