import type { Couleur } from './annotations'

/** La couleur n'est jamais la seule information : chaque couleur a son propre motif de soulignement. */
export const SURLIGNAGES: Record<Couleur, { nom: string; fond: string; motif: 'solid' | 'dotted' | 'dashed' | 'wavy'; motifNom: string }> = {
  jaune: { nom: 'jaune', fond: '#fef08a', motif: 'solid', motifNom: 'trait plein' },
  vert: { nom: 'vert', fond: '#bbf7d0', motif: 'dotted', motifNom: 'pointillé' },
  rose: { nom: 'rose', fond: '#fbcfe8', motif: 'dashed', motifNom: 'tirets' },
  bleu: { nom: 'bleu', fond: '#bfdbfe', motif: 'wavy', motifNom: 'ondulé' },
}
export const COULEURS: Couleur[] = ['jaune', 'vert', 'rose', 'bleu']
