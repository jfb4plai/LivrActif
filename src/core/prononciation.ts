// Prononciation : corrige ce que dit la voix, jamais ce qui est affiché.
import { motEntierRegex } from './dictionnaire'
import { nombresALaBelge } from './nombres-belges'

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

const ROMAIN_1_199 = /^C?(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/

/** Chiffre romain majuscule bien formé de 1 à 199 (formes soustractives usuelles) ; sinon null. */
export function romainVersEntier(romain: string): number | null {
  if (romain === '' || !ROMAIN_1_199.test(romain)) return null
  const valeur: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
  let total = 0
  for (let i = 0; i < romain.length; i++) {
    const v = valeur[romain[i]]
    total += i + 1 < romain.length && v < valeur[romain[i + 1]] ? -v : v
  }
  return total
}

// Mot de titre + espace (y compris insécable) + chiffre romain entier. Lettres de mot : bornes Unicode.
const TITRE_ROMAIN = /(?<![\p{L}\p{N}])((?:chapitre|livre|tome|partie|acte|sc[eè]ne|volume|section|canto)[ \u00A0\u202F]+)([IVXLC]+)(?![\p{L}\p{N}])/giu
// « wagon » se dit « ouagon » en Belgique ; Piper (voix de France) dit « vagon » : on lui écrit « ouagon ».
const WAGON = /(?<![\p{L}\p{N}])w(agon(?:nets?|s)?(?:-(?:lits?|restaurants?)s?)?)(?![\p{L}\p{N}])/giu
const ouagon = (tout: string, suite: string) => (tout[0] === 'w' ? 'ou' : tout === tout.toUpperCase() ? 'OU' : 'Ou') + suite
// Marque protégée : zone d'usage privé, ni lettre ni chiffre, donc jamais reprise par une entrée du dictionnaire.
const MARQUE = '\uE000'
const BASE_INDEX = 0xe100

/**
 * Texte pour la voix : mots entiers, sensible à la casse, entrées longues d'abord, remplacement littéral.
 * Ensuite seulement, « Chapitre I », « Livre II »… passent en chiffres arabes ; ce que le dictionnaire
 * de l'enseignant a écrit est protégé et n'est pas retraité. Avec `nombresBelges`, 70-79 et 90-99 passent en mots (septante, nonante).
 */
export function pourLaVoix(texte: string, dico: EntreePrononciation[], options?: { nombresBelges?: boolean }): string {
  const dits: string[] = []
  let t = texte
  for (const { ecrit, dit } of [...dico].sort((a, b) => b.ecrit.length - a.ecrit.length)) {
    if (ecrit === '') continue
    t = t.replace(motEntierRegex(ecrit, 'gu'), () => {
      dits.push(dit)
      return MARQUE + String.fromCharCode(BASE_INDEX + dits.length - 1)
    })
  }
  t = t.replace(TITRE_ROMAIN, (tout, mot: string, romain: string) => {
    const n = romainVersEntier(romain)
    return n === null ? tout : `${mot}${n}`
  })
  t = t.replace(WAGON, ouagon)
  if (options?.nombresBelges) t = nombresALaBelge(t)
  return dits.length === 0 ? t : t.replace(/\uE000([\uE100-\uF8FF])/g, (_, c: string) => dits[c.charCodeAt(0) - BASE_INDEX])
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
