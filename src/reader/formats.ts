export function formaterOctets(octets: number): string {
  if (octets < 1e6) return `${Math.max(1, Math.round(octets / 1e3))} ko`
  return `${(octets / 1e6).toLocaleString('fr-BE', { maximumFractionDigits: 1 })} Mo`
}

export function formaterDuree(secondes: number): string {
  const total = Math.round(secondes / 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}

export function nomFichierNotes(titre: string, extension: 'docx' | 'html'): string {
  return `notes-${titre.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'livre'}.${extension}`
}
