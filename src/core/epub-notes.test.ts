import { describe, it, expect } from 'vitest'
import { zipSync, strToU8, unzipSync } from 'fflate'
import { lireEpub } from './epub'
import { construireMiniEpub } from './__fixtures__/mini-epub'

// Mini-EPUB dont le premier chapitre lu est remplacé par le corps donné.
function textes(corps: string): string[] {
  const zip = unzipSync(construireMiniEpub())
  const chemin = Object.keys(zip).find((n) => /b\.x?html$/.test(n))!
  zip[chemin] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title></head><body>${corps}</body></html>`,
  )
  return lireEpub(zipSync(zip)).chapitres[0].blocs.map((b) => b.texte)
}

describe('lireEpub : notes de bas de page', () => {
  it("retire l'appel et le texte des notes d'InDesign", () => {
    expect(
      textes(`<p>Une pseudo-pédagogue<span><span id="n-b"><a class="_idFootnoteLink x" href="#n">1</a></span></span> parle.</p>
        <div class="_idFootnotes"><div class="_idFootnote" id="n"><p><a class="_idFootnoteAnchor" href="#n-b">1</a>. Une référence.</p></div></div>`),
    ).toEqual(['Une pseudo-pédagogue parle.'])
  })

  it('retire les appels et notes balisés par role ou epub:type', () => {
    expect(
      textes(`<p>Lit mou<sup><a role="doc-noteref" href="#a">4</a></sup> et dur<a epub:type="noteref" href="#b">5</a>.</p>
        <aside role="doc-footnote" id="a"><p>Note A</p></aside><section role="doc-endnotes"><p>Note B</p></section>`),
    ).toEqual(['Lit mou et dur.'])
  })

  it("retire l'appel dans du texte mêlé à des blocs", () => {
    expect(textes(`<div>Avant <span>mot<a epub:type="noteref" href="#a">2</a></span> après.<p>Suite.</p></div>`)).toEqual([
      'Avant mot après.',
      'Suite.',
    ])
  })

  it('garde les exposants et liens qui ne sont pas des notes', () => {
    expect(textes(`<p>Le XIX<sup>e</sup> siècle, 3 m<sup>2</sup>, voir <a href="#x">page 12</a>.</p>`)).toEqual([
      'Le XIXe siècle, 3 m2, voir page 12.',
    ])
  })
})
