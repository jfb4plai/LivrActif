// Dictionnaire de corrections, même format que VolubilActif : « correct,variante,variante », guillemets CSV.
export interface Entree {
  correct: string
  variantes: string[]
}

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
    else if (c === ',') {
      sortie.push(cur)
      cur = ''
    } else cur += c
  }
  sortie.push(cur)
  return sortie.map((x) => x.trim())
}

export function lireDictionnaire(csv: string): Entree[] {
  return csv
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map(champs)
    .filter((c) => c[0] !== '')
    .map(([correct, ...variantes]) => ({ correct, variantes: variantes.filter(Boolean) }))
}

export const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Un mot « entier » : pas de lettre ni de chiffre juste avant ou juste après. */
export const motEntierRegex = (s: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{N}])${echapper(s)}(?![\\p{L}\\p{N}])`, flags)

export function appliquerDictionnaire(texte: string, d: Entree[]): string {
  const paires = d.flatMap((e) => e.variantes.map((v) => ({ v, correct: e.correct }))).sort((a, b) => b.v.length - a.v.length)
  let t = texte
  for (const { v, correct } of paires) {
    t = t.replace(motEntierRegex(v, 'giu'), (m) => {
      const [premier, ...reste] = [...correct]
      const ini = m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? premier.toUpperCase() : premier.toLowerCase()
      return ini + reste.join('')
    })
  }
  return t
}
