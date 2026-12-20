// Mini EPUB 3 en mémoire. Les fichiers sont dans l'ordre alphabétique (a, b, c) mais le spine
// lit b, c, a : un test vérifie que l'ordre de lecture vient du spine.
import { zipSync, strToU8 } from 'fflate'

export interface OptionsMiniEpub {
  drm?: 'adobe' | 'polices'
  chapitreVide?: boolean
  toc?: 'nav' | 'ncx' | 'aucune'
  sansContainer?: boolean
  /** nav.xhtml et toc.ncx rangés dans OEBPS/Text/ (hrefs relatifs à leur propre dossier). */
  tocSousDossier?: boolean
  /** chap-a en XHTML mal formé : &nbsp; et <br> non fermé. */
  malForme?: boolean
}

const xhtml = (corps: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="fr"><head><title>x</title><style>p { color: red }</style><script>var secret = 1;</script></head><body>${corps}</body></html>`

const LOREM = 'Le vent soufflait sur la plaine et personne ne parlait depuis longtemps. '

export function construireMiniEpub(o: OptionsMiniEpub = {}): Uint8Array {
  const toc = o.toc ?? 'nav'
  const f: Record<string, Uint8Array> = {}
  f['mimetype'] = strToU8('application/epub+zip')
  if (!o.sansContainer) {
    f['META-INF/container.xml'] = strToU8(
      `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    )
  }
  if (o.drm === 'adobe') {
    f['META-INF/encryption.xml'] = strToU8(
      `<?xml version="1.0"?><encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><enc:CipherData><enc:CipherReference URI="OEBPS/chap-a.xhtml"/></enc:CipherData></enc:EncryptedData></encryption>`,
    )
  }
  if (o.drm === 'polices') {
    f['META-INF/encryption.xml'] = strToU8(
      `<?xml version="1.0"?><encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/><enc:CipherData><enc:CipherReference URI="OEBPS/police.otf"/></enc:CipherData></enc:EncryptedData><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://ns.adobe.com/pdf/enc#RC"/><enc:CipherData><enc:CipherReference URI="OEBPS/police2.otf"/></enc:CipherData></enc:EncryptedData></encryption>`,
    )
    f['OEBPS/police.otf'] = new Uint8Array([1, 2, 3])
  }

  const d = o.tocSousDossier ? 'Text/' : ''
  const r = o.tocSousDossier ? '../' : ''
  const manifest = [
    `<item id="a" href="chap-a.xhtml" media-type="application/xhtml+xml"/>`,
    `<item id="b" href="chap-b.xhtml" media-type="application/xhtml+xml"/>`,
    `<item id="c" href="chap%2Dc.xhtml" media-type="application/xhtml+xml"/>`,
    `<item id="img" href="image.xhtml" media-type="application/xhtml+xml"/>`,
    `<item id="ncx" href="${d}toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="nav" href="${d}nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
  ]
  const spine = ['b', 'c', 'a']
  if (o.chapitreVide) {
    manifest.push(`<item id="vide" href="vide.xhtml" media-type="application/xhtml+xml"/>`)
    spine.splice(1, 0, 'vide', 'img')
    f['OEBPS/vide.xhtml'] = strToU8(xhtml('<h1>   </h1><p>  </p>'))
  }
  f['OEBPS/content.opf'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:isbn:9780000000001</dc:identifier><dc:title>Le livre test</dc:title><dc:creator>Alice Martin</dc:creator><dc:language>fr-BE</dc:language></metadata><manifest>${manifest.join('')}</manifest><spine toc="ncx">${spine.map((i) => `<itemref idref="${i}"/>`).join('')}</spine></package>`,
  )

  f['OEBPS/chap-b.xhtml'] = strToU8(
    xhtml(
      `<h1>Titre du fichier B</h1><p>${LOREM}Il   pensait au retour&#160;;&#173; la route&#xAD;&#xAD; semblait longue .</p><nav><p>Menu caché</p></nav><aside epub:type="footnote"><p>Note à ignorer</p></aside><p>Le ﬁnal approchait.</p>`,
    ),
  )
  f['OEBPS/chap-c.xhtml'] = strToU8(
    xhtml(
      `<h2>Titre du fichier C</h2><div><ul><li>Premier point de la liste</li><li>Second point</li></ul></div><p class="poeme">Roses rouges<br/>Violettes bleues<br/>Le soir tombe</p><p>${LOREM}</p>`,
    ),
  )
  f['OEBPS/chap-a.xhtml'] = strToU8(
    o.malForme
      ? `<html><body><h3>Titre du fichier A</h3><p>Premier vers&nbsp;calme<br>Second vers du soir. ${LOREM}${LOREM}</p></body></html>`
      : xhtml(`<h3>Titre du fichier A</h3><p>${LOREM}${LOREM}</p><p>Dernier paragraphe de l'histoire, long et calme.</p>`),
  )
  f['OEBPS/image.xhtml'] = strToU8(xhtml('<div><img src="a.png" alt=""/></div>'))

  const lien = (href: string, t: string) => `<li><a href="${href}">${t}</a></li>`
  f[`OEBPS/${d}nav.xhtml`] = strToU8(
    xhtml(
      toc === 'nav'
        ? `<nav epub:type="toc"><ol>${lien(`${r}chap-b.xhtml`, 'Le départ')}${lien(`${r}chap%2Dc.xhtml#s1`, 'La route')}${lien(`${r}chap-a.xhtml`, 'Le retour')}</ol></nav>`
        : `<nav epub:type="landmarks"><ol>${lien('chap-a.xhtml', 'Début')}</ol></nav>`,
    ),
  )
  f[`OEBPS/${d}toc.ncx`] = strToU8(
    toc === 'ncx'
      ? `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap><navPoint id="1"><navLabel><text>Départ NCX</text></navLabel><content src="${r}chap-b.xhtml"/></navPoint><navPoint id="2"><navLabel><text>Route NCX</text></navLabel><content src="${r}chap%2Dc.xhtml"/></navPoint><navPoint id="3"><navLabel><text>Retour NCX</text></navLabel><content src="${r}chap-a.xhtml"/></navPoint></navMap></ncx>`
      : `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap/></ncx>`,
  )
  return zipSync(f)
}
