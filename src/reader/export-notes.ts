import type { Livre } from '../core/format'
import { nomNote, passageCite, type Annotation } from './annotations'

const ECHAPPEMENTS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ECHAPPEMENTS[c])

/** Base64 construit par tranches : passer tous les octets d'un coup à fromCharCode dépasse la pile. */
async function enDataUrl(blob: Blob): Promise<string> {
  const octets = new Uint8Array(await blob.arrayBuffer())
  let binaire = ''
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000))
  return `data:${blob.type || 'audio/webm'};base64,${btoa(binaire)}`
}

const CSS = `
  body { margin: 0 auto; max-width: 760px; padding: 24px 16px; background: #faf9f7; color: #1a1814; font-family: "DM Sans", system-ui, sans-serif; font-size: 16px; line-height: 1.6; }
  h1, h2 { font-family: "DM Serif Display", Georgia, serif; font-weight: 400; line-height: 1.25; }
  h1 { font-size: 28px; }
  h2 { font-size: 22px; margin: 32px 0 8px; }
  article { background: #fff; border: 1px solid #d4cfc6; border-radius: 8px; padding: 12px 16px; margin: 0 0 12px; }
  h3 { font-size: 16px; margin: 0 0 4px; }
  blockquote { margin: 4px 0 0 8px; padding-left: 12px; border-left: 4px solid #4a463f; color: #4a463f; }
  .reflexion { margin-top: 8px; padding: 8px 12px; border-radius: 6px; background: #e1f5ee; }
  .reflexion p { margin: 0; }
  .texte { white-space: pre-wrap; }
  audio { display: block; width: 100%; margin-top: 8px; }
  .impression { display: none; }
  @media print {
    body { background: #fff; max-width: none; padding: 0; }
    h2 { break-after: avoid; }
    article { break-inside: avoid; }
    .reflexion { border: 1px solid #0f6e56; }
    audio { display: none; }
    .impression { display: block; }
  }
`

/** Page HTML autonome des notes (pas des surlignages ni des signets), dans l'ordre du livre, voix comprise. */
export async function exporterNotesHtml(livre: Livre, annotations: Annotation[]): Promise<string> {
  const parPhrase = new Map<string, Annotation[]>()
  for (const a of annotations) {
    if (a.type !== 'note') continue
    parPhrase.set(a.phraseId, [...(parPhrase.get(a.phraseId) ?? []), a])
  }

  async function entree(a: Annotation, cite?: string): Promise<string> {
    const texte = a.texte ? `<p class="texte">${echapper(a.texte)}</p>` : a.voix ? '' : '<p>Cette note n’a pas de texte.</p>'
    const voix = a.voix
      ? `<audio controls src="${echapper(await enDataUrl(a.voix))}"></audio><p class="impression">Cette note a un enregistrement : ouvre le fichier sur un écran pour l’écouter.</p>`
      : ''
    const citation = cite ? `<blockquote>${echapper(cite)}</blockquote>` : ''
    return `<article><h3>${nomNote(a)}</h3>${citation}<div class="reflexion"><p><strong>Ma réflexion</strong></p>${texte}${voix}</div></article>`
  }
  const section = (titre: string, entrees: string[]) => `<section><h2>${echapper(titre)}</h2>${entrees.join('\n')}</section>`

  const sections: string[] = []
  const connues = new Set<string>()
  for (const c of livre.chapitres) {
    const bloc: string[] = []
    for (const p of c.phrases) {
      connues.add(p.id)
      for (const a of parPhrase.get(p.id) ?? []) bloc.push(await entree(a, passageCite(c.phrases, p, a.portee)))
    }
    if (bloc.length > 0) sections.push(section(c.titre, bloc))
  }
  const retirees = [...parPhrase].filter(([id]) => !connues.has(id)).flatMap(([, v]) => v)
  if (retirees.length > 0) sections.push(section('Passages retirés', await Promise.all(retirees.map((a) => entree(a)))))

  const titre = `Notes sur « ${echapper(livre.titre)} »${livre.auteur ? `, ${echapper(livre.auteur)}` : ''}`
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titre}</title>
<style>${CSS}</style>
</head>
<body>
<h1>${titre}</h1>
${sections.join('\n')}
</body>
</html>
`
}
