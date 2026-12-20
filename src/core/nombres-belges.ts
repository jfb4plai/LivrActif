// Nombres à la belge pour la voix seulement : 70 septante, 90 nonante ; 80 reste quatre-vingts.
const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
const DIZAINES: Record<number, string> = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante', 7: 'septante', 8: 'quatre-vingt', 9: 'nonante' }

// 0 à 99. `final` : le nombre s'arrête là (« quatre-vingts » prend son s seulement alors).
function moinsDeCent(n: number, final: boolean): string {
  if (n <= 16) return UNITES[n]
  if (n < 20) return `dix-${UNITES[n - 10]}`
  const d = Math.floor(n / 10)
  const u = n % 10
  const base = DIZAINES[d]
  if (u === 0) return d === 8 && final ? 'quatre-vingts' : base
  if (u === 1 && d !== 8) return `${base} et un`
  return `${base}-${UNITES[u]}`
}

// 0 à 999 ; « cent » prend son s seulement s'il termine le nombre.
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100)
  const reste = n % 100
  const centaines = c === 0 ? '' : c === 1 ? 'cent' : `${UNITES[c]} cent${reste === 0 && final ? 's' : ''}`
  if (reste === 0) return centaines
  const mots = moinsDeCent(reste, final)
  return centaines === '' ? mots : `${centaines} ${mots}`
}

/** Entier de 0 à 999 999 en mots, formes belges (septante, nonante) ; 80 et 81-89 comme en France. */
export function nombreEnMotsBelge(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999999) throw new RangeError(`Nombre hors limites : ${n}`)
  if (n < 1000) return n === 0 ? 'zéro' : moinsDeMille(n, true)
  const milliers = Math.floor(n / 1000)
  const reste = n % 1000
  const devant = milliers === 1 ? 'mille' : `${moinsDeMille(milliers, false)} mille`
  return reste === 0 ? devant : `${devant} ${moinsDeMille(reste, true)}`
}

// Suite de chiffres isolée, ou groupes de milliers séparés par espace, insécable ou fine (comme `motsAVerifier`).
// Écartés : collée à une lettre ou à un chiffre, partie d'un décimal (3,75 ; 70.5).
const NOMBRE_ISOLE = /(?<![\p{L}\p{N}])(?<![\d][.,])(\d{1,3}(?:[ \u00A0\u202F]\d{3})+|\d+)(?![\p{L}\p{N}])(?![.,]\d)/gu

/** Réécrit en mots les nombres entiers (< 1 000 000) dont les deux derniers chiffres sont 70-79 ou 90-99. Le reste est inchangé. */
export function nombresALaBelge(texte: string): string {
  return texte.replace(NOMBRE_ISOLE, (tout, brut: string) => {
    const chiffres = brut.replace(/[ \u00A0\u202F]/g, '')
    if (chiffres.startsWith('0') || chiffres.length > 6) return tout
    const n = Number(chiffres)
    const fin = n % 100
    return (fin >= 70 && fin <= 79) || fin >= 90 ? nombreEnMotsBelge(n) : tout
  })
}
