import { describe, it, expect } from 'vitest'
import { parserNpt, decoderTexte, lireNcc } from './daisy-outils'

describe('parserNpt', () => {
  it('lit des secondes avec suffixe s', () => {
    expect(parserNpt('npt=0.050022s')).toBeCloseTo(0.050022, 6)
  })
  it('lit des secondes sans suffixe', () => {
    expect(parserNpt('npt=12.5')).toBe(12.5)
  })
  it('lit le format heures:minutes:secondes', () => {
    expect(parserNpt('npt=0:01:05.652')).toBeCloseTo(65.652, 3)
  })
})

describe('decoderTexte', () => {
  it('décode de l’UTF-8 par défaut', () => {
    expect(decoderTexte(new TextEncoder().encode('é'))).toBe('é')
  })
  it('décode de l’iso-8859-1 annoncé par la déclaration XML', () => {
    const entete = new TextEncoder().encode('<?xml version="1.0" encoding="iso-8859-1"?><a>')
    const octets = new Uint8Array([...entete, 0xe9])
    expect(decoderTexte(octets)).toContain('é')
  })
  it('décode de l’iso-8859-1 annoncé par la balise meta charset', () => {
    const entete = new TextEncoder().encode('<html><head><meta http-equiv="content-type" content="text/html; charset=iso-8859-1"></head><body>')
    const octets = new Uint8Array([...entete, 0xe8])
    expect(decoderTexte(octets)).toContain('è')
  })
})

const NCC = `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="fr"><head><title>Le Passeur</title>
<meta name="dc:title" content="Le Passeur" />
<meta name="ncc:multimediaType" content="audioFullText" />
<meta name="ncc:narrator" content="Manon, HQ 22k, French, Acapela-cloud TTS" />
</head><body>
<h1 class="title" id="s_001"><a href="_001_Le_Passeur.smil#par__001_Le_Passeur_0_0">Le Passeur</a></h1>
<span class="page-normal" id="sp_001"><a href="_001_Le_Passeur.smil#par__001_Le_Passeur_0_0">1</a></span>
<h1 id="s_004"><a href="_004_Chapitre_1.smil#par__004_Chapitre_1_0_0">Chapitre 1</a></h1>
<span class="page-normal" id="sp_004"><a href="_004_Chapitre_1.smil#par__004_Chapitre_1_0_0">4</a></span>
<h2 id="s_005"><a href="_004_Chapitre_1.smil#par__004_Chapitre_1_9_0">Un sous-titre</a></h2>
</body></html>`

describe('lireNcc', () => {
  it('liste les titres dans l’ordre avec leur smil et leur ancre', () => {
    const { entrees } = lireNcc(NCC)
    expect(entrees).toEqual([
      { titre: 'Le Passeur', smil: '_001_Le_Passeur.smil', ancre: 'par__001_Le_Passeur_0_0', niveau: 1 },
      { titre: 'Chapitre 1', smil: '_004_Chapitre_1.smil', ancre: 'par__004_Chapitre_1_0_0', niveau: 1 },
      { titre: 'Un sous-titre', smil: '_004_Chapitre_1.smil', ancre: 'par__004_Chapitre_1_9_0', niveau: 2 },
    ])
  })
  it('n’inclut pas les marqueurs de page', () => {
    expect(lireNcc(NCC).entrees.map((e) => e.titre)).not.toContain('1')
  })
  it('lit les métadonnées', () => {
    const { meta } = lireNcc(NCC)
    expect(meta['ncc:multimediaType']).toBe('audioFullText')
    expect(meta['dc:title']).toBe('Le Passeur')
    expect(meta['ncc:narrator']).toContain('Manon')
  })
})
