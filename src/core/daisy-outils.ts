// Outils de lecture DAISY 2.02. Ils s'appuient sur le DOMParser global :
// jsdom/navigateur en test et dans l'application, linkedom dans la commande Node.

/** Convertit 'npt=1.5s', 'npt=1.5' ou 'npt=0:01:05.652' en secondes. */
export function parserNpt(s: string): number {
  const v = s.trim().replace(/^npt=/i, '').replace(/s$/i, '')
  if (v.includes(':')) {
    return v.split(':').reduce((total, part) => total * 60 + parseFloat(part), 0)
  }
  return parseFloat(v)
}

/** Décode un fichier texte DAISY : UTF-8 par défaut, sinon l'encodage annoncé dans les 600 premiers octets. */
export function decoderTexte(octets: Uint8Array): string {
  const tete = new TextDecoder('latin1').decode(octets.subarray(0, 600))
  const m = tete.match(/encoding=["']([\w-]+)["']/i) ?? tete.match(/charset=["']?([\w-]+)/i)
  const etiquette = m ? m[1].toLowerCase() : 'utf-8'
  try {
    return new TextDecoder(etiquette).decode(octets)
  } catch {
    return new TextDecoder('utf-8').decode(octets)
  }
}

export interface EntreeNcc {
  titre: string
  smil: string
  ancre: string
  niveau: number
}

export function lireNcc(ncc: string): { meta: Record<string, string>; entrees: EntreeNcc[] } {
  const doc = new DOMParser().parseFromString(ncc, 'text/html')
  const meta: Record<string, string> = {}
  doc.querySelectorAll('meta[name]').forEach((m) => {
    meta[m.getAttribute('name')!] = m.getAttribute('content') ?? ''
  })
  const entrees: EntreeNcc[] = []
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => {
    const a = h.querySelector('a[href]')
    if (!a) return
    const [smil, ancre = ''] = a.getAttribute('href')!.split('#')
    entrees.push({ titre: (a.textContent ?? '').trim(), smil, ancre, niveau: Number(h.tagName[1]) })
  })
  return { meta, entrees }
}
