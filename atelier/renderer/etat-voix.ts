// Calculs de l'écran Voix, sans interface : quels chapitres deviennent périmés quand la prononciation change.
import type { ProjetEpub } from '../../src/core/assemblage'
import { motEntierRegex } from '../../src/core/dictionnaire'
import type { EntreePrononciation } from '../../src/core/prononciation'

/** Les chapitres dont au moins une phrase contient l'un des `ecrits` (même correspondance que `pourLaVoix`) passent « voix à refaire ». Le texte du livre n'est jamais touché. */
export function perimerChapitres(p: ProjetEpub, ecrits: string[]): ProjetEpub {
  if (ecrits.length === 0) return p
  const voixAJour = { ...p.voixAJour }
  // Une regex par entrée, construite une seule fois (même correspondance que pourLaVoix / contientEntree).
  const regex = ecrits.filter((e) => e !== '').map((e) => motEntierRegex(e, 'u'))
  for (const c of p.livre.chapitres) {
    if (c.phrases.some((ph) => regex.some((r) => r.test(ph.texte)))) voixAJour[c.id] = false
  }
  return { ...p, voixAJour }
}

/** Ajoute ou remplace par `ecrit` ; renvoie le projet et les `ecrit` réellement changés (nouveaux ou `dit` différent). */
export function fusionnerPrononciation(p: ProjetEpub, entrees: EntreePrononciation[]): { projet: ProjetEpub; changes: string[] } {
  const liste = [...p.prononciation]
  const changes: string[] = []
  for (const e of entrees) {
    const i = liste.findIndex((x) => x.ecrit === e.ecrit)
    if (i === -1) { liste.push({ ...e }); changes.push(e.ecrit) }
    else if (liste[i].dit !== e.dit) { liste[i] = { ...e }; changes.push(e.ecrit) }
  }
  return { projet: perimerChapitres({ ...p, prononciation: liste }, changes), changes }
}

export function retirerPrononciation(p: ProjetEpub, ecrit: string): ProjetEpub {
  return perimerChapitres({ ...p, prononciation: p.prononciation.filter((e) => e.ecrit !== ecrit) }, [ecrit])
}

export const chapitresAFabriquer = (p: ProjetEpub): number => p.livre.chapitres.filter((c) => !p.voixAJour[c.id]).length
