const LIGATURES: Record<string, string> = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl' }

/** Corrige les défauts de saisie relevés dans les DAISY : ligatures Unicode, espace avant , et ., espaces multiples. */
export function normaliserTexte(s: string): string {
  return s
    .replace(/[ﬀﬁﬂﬃﬄ]/g, (c) => LIGATURES[c])
    .replace(/\s+([,.])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
