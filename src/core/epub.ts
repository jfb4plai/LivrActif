// Lecture d'un EPUB (texte reflowable) : métadonnées, ordre de lecture, blocs de texte.
// S'appuie sur le DOMParser global (jsdom/navigateur). Ne décrypte jamais rien.
import { unzipSync } from 'fflate'
import { decoderTexte } from './daisy-outils'
import { normaliserTexte } from './normaliser'

export type Bloc = { type: 'titre' | 'paragraphe'; texte: string }

export interface EpubLu {
  id: string
  titre: string
  auteur: string
  langue: string
  chapitres: { id: string; titre: string; blocs: Bloc[] }[]
  avertissements: string[]
}

export class ErreurEpub extends Error {
  cause_: 'protege' | 'illisible' | 'sans_texte'
  constructor(cause: 'protege' | 'illisible' | 'sans_texte', message: string) {
    super(message)
    this.name = 'ErreurEpub'
    this.cause_ = cause
  }
}

const SEUIL_TEXTE = 200
// Obscurcissement des polices : ce n'est pas une protection du texte.
const ALGOS_POLICES = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']
const MSG_PROTEGE =
  "Ce livre est protégé (DRM). L'atelier ne contourne pas les protections : utilisez un exemplaire sans protection ou demandez-le à l'éditeur."

const SAUTES = new Set(['script', 'style', 'nav', 'head', 'template'])
const TITRES = /^h[1-6]$/
const BLOCS_CONTENEURS = new Set(['div', 'section', 'article', 'body', 'ul', 'ol', 'blockquote', 'figure', 'main', 'header', 'footer', 'table', 'tbody', 'tr', 'dl', 'details'])
const BLOCS_FEUILLES = new Set(['p', 'li', 'dt', 'dd', 'td', 'th', 'figcaption', 'pre'])

function ouvrir(octets: Uint8Array): Record<string, Uint8Array> {
  try {
    return unzipSync(octets)
  } catch {
    throw new ErreurEpub('illisible', "Ce fichier n'est pas un EPUB lisible (archive illisible).")
  }
}

function parser(texte: string): Document {
  const xml = new DOMParser().parseFromString(texte, 'application/xhtml+xml')
  if (!xml.querySelector('parsererror')) return xml
  // XHTML mal formé (entités HTML, etc.) : repli sur l'analyse HTML tolérante.
  return new DOMParser().parseFromString(texte, 'text/html')
}

const nomLocal = (el: Element) => (el.localName ?? el.tagName).toLowerCase()

function enfants(el: Element, nom: string): Element[] {
  return Array.from(el.getElementsByTagName('*')).filter((e) => nomLocal(e) === nom)
}

function resoudre(base: string, href: string): string {
  const sans = href.split('#')[0]
  let dec = sans
  try {
    dec = decodeURIComponent(sans)
  } catch {
    /* href tel quel */
  }
  const parts = (dec.startsWith('/') ? dec.slice(1) : base + dec).split('/')
  const sortie: string[] = []
  for (const p of parts) {
    if (p === '..') sortie.pop()
    else if (p !== '.' && p !== '') sortie.push(p)
  }
  return sortie.join('/')
}

const dossierDe = (chemin: string) => (chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/') + 1) : '')

// Notes et appels de note : norme EPUB (epub:type), rôles ARIA (role="doc-…") et classes d'InDesign (_idFootnote…).
function estNote(el: Element): boolean {
  const t = (el.getAttribute('epub:type') ?? el.getAttribute('type') ?? '').toLowerCase()
  if (/\b(footnote|endnote|rearnote)s?\b|\bnoteref\b/.test(t)) return true
  if (/\bdoc-(noteref|footnote|endnotes?)\b/.test(el.getAttribute('role') ?? '')) return true
  return /(^|\s)_id(Footnote|Endnote)(s|Link)?(\s|$)/.test(el.getAttribute('class') ?? '')
}

/** Comme textContent, sans les notes ni leurs appels. */
function texteSansNotes(n: Node): string {
  if (n.nodeType === 3) return n.textContent ?? ''
  if (n.nodeType !== 1 || estNote(n as Element)) return ''
  return Array.from(n.childNodes).map(texteSansNotes).join('')
}

function nettoyer(s: string): string {
  return normaliserTexte(s.replace(/[\u00ad\u200b]/g, '').replace(/[ \t\r\n\f]+/g, ' '))
}

/** Texte d'un élément ; chaque <br> coupe une ligne. */
function lignesDe(el: Element): string[] {
  let courant = ''
  const lignes: string[] = []
  const marche = (n: Node) => {
    if (n.nodeType === 3) courant += n.textContent ?? ''
    else if (n.nodeType === 1) {
      const e = n as Element
      const nom = nomLocal(e)
      if (SAUTES.has(nom) || estNote(e)) return
      if (nom === 'br') {
        lignes.push(courant)
        courant = ''
        return
      }
      e.childNodes.forEach(marche)
    }
  }
  el.childNodes.forEach(marche)
  lignes.push(courant)
  return lignes.map(nettoyer).filter((l) => l !== '')
}

function aDescendantBloc(el: Element): boolean {
  return Array.from(el.getElementsByTagName('*')).some((e) => {
    const n = nomLocal(e)
    return TITRES.test(n) || BLOCS_CONTENEURS.has(n) || BLOCS_FEUILLES.has(n)
  })
}

function extraireBlocs(corps: Element): Bloc[] {
  const blocs: Bloc[] = []
  const visite = (el: Element) => {
    const nom = nomLocal(el)
    if (SAUTES.has(nom) || estNote(el)) return
    if (TITRES.test(nom)) {
      const t = lignesDe(el).join(' ')
      if (t) blocs.push({ type: 'titre', texte: t })
    } else if (BLOCS_FEUILLES.has(nom) && !(nom !== 'p' && aDescendantBloc(el))) {
      for (const l of lignesDe(el)) blocs.push({ type: 'paragraphe', texte: l })
    } else if (BLOCS_CONTENEURS.has(nom) || BLOCS_FEUILLES.has(nom)) {
      if (!aDescendantBloc(el)) {
        for (const l of lignesDe(el)) blocs.push({ type: 'paragraphe', texte: l })
      } else {
        // Texte nu entre blocs : regroupé en paragraphe, dans l'ordre du document.
        let nu = ''
        const vider = () => {
          const t = nettoyer(nu)
          if (t) blocs.push({ type: 'paragraphe', texte: t })
          nu = ''
        }
        el.childNodes.forEach((n) => {
          if (n.nodeType === 3) nu += n.textContent ?? ''
          else if (n.nodeType === 1) {
            const e = n as Element
            const nn = nomLocal(e)
            if (TITRES.test(nn) || BLOCS_CONTENEURS.has(nn) || BLOCS_FEUILLES.has(nn) || SAUTES.has(nn) || estNote(e)) {
              vider()
              visite(e)
            } else nu += texteSansNotes(e)
          }
        })
        vider()
      }
    } else {
      for (const l of lignesDe(el)) blocs.push({ type: 'paragraphe', texte: l })
    }
  }
  visite(corps)
  return blocs
}

function tableDesMatieres(zip: Record<string, Uint8Array>, items: Map<string, { href: string; type: string; props: string }>, baseOpf: string): Map<string, string> {
  const titres = new Map<string, string>()
  // Les href du nav et du NCX sont relatifs au dossier de ce fichier, pas à celui de l'OPF.
  const ajoute = (base: string, href: string, titre: string) => {
    const chemin = resoudre(base, href)
    const t = nettoyer(titre)
    if (t && !titres.has(chemin)) titres.set(chemin, t)
  }
  const navItem = [...items.values()].find((i) => i.props.split(/\s+/).includes('nav'))
  const cheminNav = navItem ? resoudre(baseOpf, navItem.href) : ''
  const navOctets = navItem && zip[cheminNav]
  if (navOctets) {
    const baseNav = dossierDe(cheminNav)
    const doc = parser(decoderTexte(navOctets))
    const navs = enfants(doc.documentElement, 'nav')
    const toc = navs.find((n) => /\btoc\b/.test(n.getAttribute('epub:type') ?? ''))
    if (toc) enfants(toc, 'a').forEach((a) => a.getAttribute('href') && ajoute(baseNav, a.getAttribute('href')!, a.textContent ?? ''))
  }
  const ncxItem = [...items.values()].find((i) => i.type === 'application/x-dtbncx+xml')
  const cheminNcx = ncxItem ? resoudre(baseOpf, ncxItem.href) : ''
  const ncxOctets = ncxItem && zip[cheminNcx]
  if (ncxOctets) {
    const baseNcx = dossierDe(cheminNcx)
    const doc = parser(decoderTexte(ncxOctets))
    enfants(doc.documentElement, 'navpoint').forEach((p) => {
      const label = enfants(p, 'text')[0]
      const contenu = enfants(p, 'content')[0]
      if (label && contenu?.getAttribute('src')) ajoute(baseNcx, contenu.getAttribute('src')!, label.textContent ?? '')
    })
  }
  return titres
}

export function lireEpub(octets: Uint8Array): EpubLu {
  const zip = ouvrir(octets)

  // Protection : contrôlée avant toute lecture de chapitre.
  if (zip['META-INF/rights.xml']) throw new ErreurEpub('protege', MSG_PROTEGE)
  if (zip['META-INF/encryption.xml']) {
    const algos = [...decoderTexte(zip['META-INF/encryption.xml']).matchAll(/Algorithm\s*=\s*["']([^"']+)["']/g)].map((m) => m[1])
    if (algos.some((a) => !ALGOS_POLICES.includes(a))) throw new ErreurEpub('protege', MSG_PROTEGE)
  }

  if (!zip['META-INF/container.xml']) throw new ErreurEpub('illisible', "Ce fichier n'est pas un EPUB lisible (container.xml absent).")
  const container = parser(decoderTexte(zip['META-INF/container.xml']))
  const cheminOpf = enfants(container.documentElement, 'rootfile')[0]?.getAttribute('full-path')
  const octetsOpf = cheminOpf ? zip[cheminOpf] : undefined
  if (!cheminOpf || !octetsOpf) throw new ErreurEpub('illisible', "Ce fichier n'est pas un EPUB lisible (fichier de description introuvable).")
  const baseOpf = cheminOpf.includes('/') ? cheminOpf.slice(0, cheminOpf.lastIndexOf('/') + 1) : ''
  const opf = parser(decoderTexte(octetsOpf)).documentElement

  const meta = (nom: string) => nettoyer(enfants(opf, nom)[0]?.textContent ?? '')
  const titre = meta('title') || 'Sans titre'
  const items = new Map<string, { href: string; type: string; props: string }>()
  enfants(opf, 'item').forEach((i) => {
    const id = i.getAttribute('id')
    if (id) items.set(id, { href: i.getAttribute('href') ?? '', type: i.getAttribute('media-type') ?? '', props: i.getAttribute('properties') ?? '' })
  })
  const ordre = enfants(opf, 'itemref').map((r) => r.getAttribute('idref') ?? '')
  if (ordre.length === 0) throw new ErreurEpub('illisible', "Ce fichier n'est pas un EPUB lisible (aucun chapitre dans l'ordre de lecture).")

  const titresToc = tableDesMatieres(zip, items, baseOpf)
  const chapitres: EpubLu['chapitres'] = []
  let ecartes = 0
  for (const idref of ordre) {
    const item = items.get(idref)
    const chemin = item ? resoudre(baseOpf, item.href) : ''
    const contenu = zip[chemin]
    if (!item || !contenu || !/xhtml|html/.test(item.type)) {
      ecartes++
      continue
    }
    const doc = parser(decoderTexte(contenu))
    const corps = doc.body ?? enfants(doc.documentElement, 'body')[0]
    const blocs = corps ? extraireBlocs(corps) : []
    if (blocs.length === 0) {
      ecartes++
      continue
    }
    const premierTitre = blocs.find((b) => b.type === 'titre')?.texte
    chapitres.push({ id: idref, titre: titresToc.get(chemin) ?? premierTitre ?? `Chapitre ${chapitres.length + 1}`, blocs })
  }

  const caracteres = chapitres.reduce((n, c) => n + c.blocs.reduce((m, b) => m + b.texte.length, 0), 0)
  if (caracteres < SEUIL_TEXTE) {
    throw new ErreurEpub(
      'sans_texte',
      `Ce livre ne contient pas de texte exploitable : ${caracteres} caractères lus (minimum ${SEUIL_TEXTE}) dans ${chapitres.length} chapitre${chapitres.length > 1 ? 's' : ''} lisible${chapitres.length > 1 ? 's' : ''} sur ${ordre.length} (${ecartes} sans texte). Un livre en images ou à mise en page fixe n'est pas pris en charge.`,
    )
  }

  const avertissements: string[] = []
  if (ecartes > 0) avertissements.push(`${ecartes} chapitre${ecartes > 1 ? 's' : ''} sans texte écarté${ecartes > 1 ? 's' : ''} (images, page vide ou fichier absent).`)

  return {
    id: meta('identifier') || titre,
    titre,
    auteur: meta('creator'),
    langue: meta('language') || 'fr',
    chapitres,
    avertissements,
  }
}
