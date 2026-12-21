import { strToU8, zipSync } from 'fflate'
import type { Livre } from '../core/format'
import { nomNote, type Annotation } from './annotations'
import { notesParChapitre } from './notes-par-chapitre'

export const TYPE_WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

// XML 1.0 refuse la plupart des caractères de contrôle : un seul rendrait le document illisible.
const INTERDITS = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu
const echapper = (s: string) => s.replace(INTERDITS, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Un paragraphe par ligne de texte ; les tabulations deviennent des taquets. */
function paragraphe(texte: string, style?: string): string {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''
  return texte
    .split(/\r\n|\r|\n/)
    .map((ligne) => {
      const contenu = ligne
        .split('\t')
        .map((t) => `<w:t xml:space="preserve">${echapper(t)}</w:t>`)
        .join('<w:tab/>')
      return `<w:p>${pPr}<w:r>${contenu}</w:r></w:p>`
    })
    .join('')
}

function entree(a: Annotation, cite?: string): string {
  const morceaux = [cite ? paragraphe(cite, 'Citation') : '']
  const portee = a.portee ? ` (${nomNote(a).toLowerCase()})` : ''
  morceaux.push(paragraphe(`Ma réflexion${portee}`, 'Titre2'))
  if (a.texte) morceaux.push(paragraphe(a.texte))
  if (a.voix) morceaux.push(paragraphe(a.texte ? '(Tu as aussi enregistré ta voix : écoute-la dans LivrActif.)' : '(Note à la voix : écoute-la dans LivrActif.)'))
  else if (!a.texte) morceaux.push(paragraphe('Cette note n’a pas de texte.'))
  // Une ligne vide pour compléter la réflexion.
  morceaux.push('<w:p/>')
  return morceaux.join('')
}

const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PAQUET = 'http://schemas.openxmlformats.org/package/2006'
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml'

const style = (id: string, nom: string, pPr: string, rPr: string) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nom}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`

// Aménagements universels : Arial 14 points, interligne 1,5, texte aligné à gauche, pas d'italique.
// Répétés dans « Normal » : certains logiciels ignorent les réglages par défaut du document.
const POLICE = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="fr-BE"/>'
const INTERLIGNE = '<w:spacing w:after="120" w:line="360" w:lineRule="auto"/>'
const STYLES = `${ENTETE}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr>${POLICE}</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${INTERLIGNE}</w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr>${INTERLIGNE}</w:pPr><w:rPr>${POLICE}</w:rPr></w:style>${[
  style('Titre', 'Title', '<w:spacing w:after="240"/>', '<w:b/><w:color w:val="0F6E56"/><w:sz w:val="40"/><w:szCs w:val="40"/>'),
  style('Titre1', 'heading 1', '<w:keepNext/><w:spacing w:before="360"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="0F6E56"/><w:sz w:val="34"/><w:szCs w:val="34"/>'),
  style('Titre2', 'heading 2', '<w:keepNext/><w:outlineLvl w:val="1"/>', '<w:b/>'),
  style('Citation', 'Quote', '<w:keepNext/><w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="0F6E56"/></w:pBdr><w:ind w:left="340"/>', '<w:color w:val="4A463F"/>'),
].join('')}</w:styles>`

/** Document Word des notes (pas des surlignages ni des signets), dans l'ordre du livre. La voix n'y est pas. */
export function exporterNotesDocx(livre: Livre, annotations: Annotation[]): Uint8Array {
  const corps = [paragraphe(`Notes sur « ${livre.titre} »${livre.auteur ? `, ${livre.auteur}` : ''}`, 'Titre')]
  for (const c of notesParChapitre(livre, annotations)) {
    corps.push(paragraphe(c.titre, 'Titre1'), ...c.notes.map((n) => entree(n.a, n.cite)))
  }
  const page = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>'

  return zipSync({
    '[Content_Types].xml': strToU8(`${ENTETE}<Types xmlns="${PAQUET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WML}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WML}.styles+xml"/></Types>`),
    '_rels/.rels': strToU8(`${ENTETE}<Relationships xmlns="${PAQUET}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/_rels/document.xml.rels': strToU8(`${ENTETE}<Relationships xmlns="${PAQUET}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/></Relationships>`),
    'word/document.xml': strToU8(`${ENTETE}<w:document xmlns:w="${W}"><w:body>${corps.join('')}${page}</w:body></w:document>`),
    'word/styles.xml': strToU8(STYLES),
  })
}
