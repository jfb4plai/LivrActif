// Découpage d'un texte en phrases : Intl.Segmenter, fusions, découpe des phrases trop longues.
import type { Bloc } from './epub'

export const PHRASE_MAX = 280

// Abréviations après lesquelles un point ne termine pas la phrase.
export const ABREVIATIONS: string[] = [
  'M.', 'MM.', 'Mme', 'Mmes', 'Mlle', 'Mlles', 'Dr', 'Pr', 'Me', 'Mgr', 'St', 'Ste',
  'Cie', 'etc.', 'p.', 'pp.', 'n°', 'vol.', 'chap.', 'av.', 'apr.', 'J.-C.',
  'env.', 'cf.', 'fig.', 'no', 'éd.', 'tel.', 'Cdt', 'Gal', 'Lt',
]

const sansPoint = (s: string) => s.replace(/\.+$/, '')
const ABREV_NORMALISEES = new Set(ABREVIATIONS.map(sansPoint))

// Le dernier mot de la phrase est-il une abréviation (ou une initiale « J. ») ?
function finitParAbreviation(phrase: string): boolean {
  const mot = phrase.trim().split(/\s+/).pop() ?? ''
  if (!mot.endsWith('.')) return false
  if (/^\p{Lu}\.$/u.test(mot)) return true
  return ABREV_NORMALISEES.has(sansPoint(mot))
}

// Un segment qui ne peut pas commencer une phrase : minuscule, guillemet fermant, ponctuation seule.
function continuePrecedent(segment: string): boolean {
  const premier = segment[0]
  if (/\p{Ll}/u.test(premier)) return true
  if (/^[»”’)\]]/u.test(segment)) return true
  if (!/[\p{L}\p{N}]/u.test(segment)) return true
  return false
}

// Fin de phrase suivie d'un tiret cadratin : nouvelle réplique.
const REPLIQUE = /(?<=[.!?…»”])\s+(?=[—–])/u

function couperLong(phrase: string): string[] {
  if (phrase.length <= PHRASE_MAX) return [phrase]
  const milieu = phrase.length / 2
  let meilleur = -1
  for (let i = 0; i < phrase.length - 1; i++) {
    const c = phrase[i]
    if ((c === ',' || c === ';') && phrase.slice(i + 1).trim() !== '') {
      if (meilleur < 0 || Math.abs(i - milieu) < Math.abs(meilleur - milieu)) meilleur = i
    }
  }
  if (meilleur < 0) return [phrase]
  const gauche = phrase.slice(0, meilleur + 1).trim()
  const droite = phrase.slice(meilleur + 1).trim()
  return [...couperLong(gauche), ...couperLong(droite)]
}

export function segmenter(texte: string): string[] {
  const propre = texte.trim()
  if (!propre) return []
  const brut = Array.from(new Intl.Segmenter('fr', { granularity: 'sentence' }).segment(propre))
    .flatMap((s) => s.segment.split(REPLIQUE)) // ICU ne coupe pas avant un tiret de dialogue
    .map((s) => s.trim())
    .filter((s) => s !== '')
  const fusionnes: string[] = []
  for (const seg of brut) {
    const prec = fusionnes.length - 1
    if (prec >= 0 && (finitParAbreviation(fusionnes[prec]) || continuePrecedent(seg))) {
      fusionnes[prec] = `${fusionnes[prec]} ${seg}`
    } else {
      fusionnes.push(seg)
    }
  }
  return fusionnes.flatMap(couperLong)
}

export interface PhraseBrute {
  texte: string
  type: 'titre' | 'texte'
  para: number
}

export function decouperChapitre(blocs: Bloc[]): PhraseBrute[] {
  const phrases: PhraseBrute[] = []
  let para = 0
  for (const bloc of blocs) {
    if (bloc.type === 'titre') {
      const t = bloc.texte.trim()
      if (t) phrases.push({ texte: t, type: 'titre', para })
    } else {
      para++
      for (const texte of segmenter(bloc.texte)) phrases.push({ texte, type: 'texte', para })
    }
  }
  return phrases
}
