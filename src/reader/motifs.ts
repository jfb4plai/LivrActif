import type { Couleur } from './annotations'

/** La couleur n'est jamais la seule information : chaque couleur a son propre motif de soulignement. */
export const SURLIGNAGES: Record<Couleur, { nom: string; fond: string; motif: 'solid' | 'dotted' | 'dashed' | 'wavy'; motifNom: string }> = {
  jaune: { nom: 'jaune', fond: '#fef08a', motif: 'solid', motifNom: 'trait plein' },
  vert: { nom: 'vert', fond: '#bbf7d0', motif: 'dotted', motifNom: 'pointillé' },
  rose: { nom: 'rose', fond: '#fbcfe8', motif: 'dashed', motifNom: 'tirets' },
  bleu: { nom: 'bleu', fond: '#bfdbfe', motif: 'wavy', motifNom: 'ondulé' },
}
/**
 * La phrase lue : un halo de la couleur choisie et un trait dessous. Le trait (>= 3:1 sur la page) la fait repérer même
 * quand le halo est pâle. Le contour des thèmes à contraste forcé et du clavier est dans index.css.
 */
export function marqueLecture(fond = 'var(--lecture-phrase, #fde68a)') {
  return { borderRadius: 6, boxShadow: `0 0 0 3px ${fond}, 0 4px 0 3px var(--lecture-contour, #0f6e56)` }
}
/** Un titre lu n'a que le trait : il reste un titre. */
export const MARQUE_TITRE = { boxShadow: '0 4px 0 0 var(--lecture-contour, #0f6e56)' }

export const COULEURS: Couleur[] = ['jaune', 'vert', 'rose', 'bleu']
