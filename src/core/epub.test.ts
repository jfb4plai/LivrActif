import { describe, it, expect } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { lireEpub, ErreurEpub } from './epub'
import { construireMiniEpub } from './__fixtures__/mini-epub'

function erreurDe(octets: Uint8Array): ErreurEpub {
  try {
    lireEpub(octets)
  } catch (e) {
    expect(e).toBeInstanceOf(ErreurEpub)
    return e as ErreurEpub
  }
  throw new Error("aucune erreur levée")
}

describe('lireEpub', () => {
  it("lit le titre, l'auteur, la langue et l'ordre de lecture (spine)", () => {
    const epub = lireEpub(construireMiniEpub())
    expect(epub.titre).toBe('Le livre test')
    expect(epub.auteur).toBe('Alice Martin')
    expect(epub.langue).toBe('fr-BE')
    expect(epub.id).toBe('urn:isbn:9780000000001')
    expect(epub.chapitres.map((c) => c.id)).toEqual(['b', 'c', 'a'])
  })

  it('prend le titre du chapitre dans nav.xhtml', () => {
    const epub = lireEpub(construireMiniEpub({ toc: 'nav' }))
    expect(epub.chapitres.map((c) => c.titre)).toEqual(['Le départ', 'La route', 'Le retour'])
  })

  it('à défaut de nav, prend toc.ncx', () => {
    const epub = lireEpub(construireMiniEpub({ toc: 'ncx' }))
    expect(epub.chapitres.map((c) => c.titre)).toEqual(['Départ NCX', 'Route NCX', 'Retour NCX'])
  })

  it('à défaut de table des matières, prend le premier titre du fichier', () => {
    const epub = lireEpub(construireMiniEpub({ toc: 'aucune' }))
    expect(epub.chapitres.map((c) => c.titre)).toEqual(['Titre du fichier B', 'Titre du fichier C', 'Titre du fichier A'])
  })

  it("les titres h1-h6 deviennent des blocs 'titre', les p et li des blocs 'paragraphe'", () => {
    const [b, c] = lireEpub(construireMiniEpub()).chapitres
    expect(b.blocs[0]).toEqual({ type: 'titre', texte: 'Titre du fichier B' })
    expect(b.blocs[1].type).toBe('paragraphe')
    expect(c.blocs[0]).toEqual({ type: 'titre', texte: 'Titre du fichier C' })
    expect(c.blocs[1]).toEqual({ type: 'paragraphe', texte: 'Premier point de la liste' })
    expect(c.blocs[2]).toEqual({ type: 'paragraphe', texte: 'Second point' })
  })

  it('les br dans un paragraphe de poème donnent un bloc par vers', () => {
    const c = lireEpub(construireMiniEpub()).chapitres[1]
    expect(c.blocs.map((x) => x.texte)).toContain('Roses rouges')
    expect(c.blocs.map((x) => x.texte)).toContain('Violettes bleues')
    expect(c.blocs.map((x) => x.texte)).toContain('Le soir tombe')
  })

  it('ignore script, style, nav et notes de bas de page', () => {
    const tout = lireEpub(construireMiniEpub()).chapitres.flatMap((c) => c.blocs.map((x) => x.texte)).join('|')
    expect(tout).not.toContain('secret')
    expect(tout).not.toContain('color: red')
    expect(tout).not.toContain('Menu caché')
    expect(tout).not.toContain('Note à ignorer')
  })

  it('normalise les espaces, césures parasites et ligatures', () => {
    const b = lireEpub(construireMiniEpub()).chapitres[0]
    expect(b.blocs[1].texte).toContain('Il pensait au retour\u00a0; la route semblait longue.')
    expect(b.blocs[1].texte).not.toContain('\u00ad')
    expect(b.blocs[2].texte).toBe('Le final approchait.')
  })

  it('refuse un EPUB protégé', () => {
    const e = erreurDe(construireMiniEpub({ drm: 'adobe' }))
    expect(e.cause_).toBe('protege')
    expect(e.message).toContain('protégé')
    expect(e.message).toContain('ne contourne pas')
  })

  it('refuse un EPUB avec rights.xml', () => {
    const zip = zipSync({ 'META-INF/rights.xml': strToU8('<rights/>') })
    expect(erreurDe(zip).cause_).toBe('protege')
  })

  it("lit normalement un EPUB dont seules les polices sont obscurcies", () => {
    const epub = lireEpub(construireMiniEpub({ drm: 'polices' }))
    expect(epub.chapitres).toHaveLength(3)
  })

  it('écarte un chapitre vide et un chapitre image, et le signale', () => {
    const epub = lireEpub(construireMiniEpub({ chapitreVide: true }))
    expect(epub.chapitres.map((c) => c.id)).toEqual(['b', 'c', 'a'])
    expect(epub.avertissements.join(' ')).toMatch(/2 chapitres sans texte écartés/)
  })

  it("lève 'sans_texte' sous 200 caractères", () => {
    const zip = zipSync({
      'META-INF/container.xml': strToU8(
        '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>',
      ),
      'c.opf': strToU8(
        '<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>T</dc:title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
      ),
      'a.xhtml': strToU8('<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Trop court.</p></body></html>'),
    })
    const e = erreurDe(zip)
    expect(e.cause_).toBe('sans_texte')
    expect(e.message).toContain('11 caractères')
    expect(e.message).toContain('200')
  })

  it('nav et NCX rangés dans un autre dossier que l\'OPF : titres issus de la table des matières', () => {
    const nav = lireEpub(construireMiniEpub({ toc: 'nav', tocSousDossier: true }))
    expect(nav.chapitres.map((c) => c.titre)).toEqual(['Le départ', 'La route', 'Le retour'])
    const ncx = lireEpub(construireMiniEpub({ toc: 'ncx', tocSousDossier: true }))
    expect(ncx.chapitres.map((c) => c.titre)).toEqual(['Départ NCX', 'Route NCX', 'Retour NCX'])
  })

  it('XHTML mal formé (&nbsp;, br non fermé) : repli HTML, le texte est rendu', () => {
    const a = lireEpub(construireMiniEpub({ malForme: true })).chapitres.find((c) => c.id === 'a')!
    const textes = a.blocs.map((b) => b.texte)
    expect(textes).toContain('Premier vers\u00a0calme')
    expect(textes[2]).toMatch(/^Second vers du soir\./)
  })

  it("un zip sans container.xml lève 'illisible'", () => {
    expect(erreurDe(construireMiniEpub({ sansContainer: true })).cause_).toBe('illisible')
  })

  it("un fichier qui n'est pas un zip lève 'illisible'", () => {
    expect(erreurDe(new Uint8Array([1, 2, 3, 4])).cause_).toBe('illisible')
  })
})
