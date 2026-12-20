import { describe, expect, it } from 'vitest'
import { DUREE_MUETTE } from './audio-chapitre'
import type { EpubLu } from './epub'
import { validerLivre } from './format'
import { appliquerAudio, construireLivreEpub, corrigerPhrase, RETARD_MP3_S } from './livre-epub'

const epub = (): EpubLu => ({
  id: 'urn:x', titre: 'Le Loup', auteur: 'A. Auteur', langue: 'fr', avertissements: [],
  chapitres: [
    { id: 'a', titre: 'Un', blocs: [{ type: 'titre', texte: 'Un' }, { type: 'paragraphe', texte: 'Il court. Il dort.' }] },
    { id: 'b', titre: 'Vide', blocs: [] },
    { id: 'c', titre: 'Deux', blocs: [{ type: 'paragraphe', texte: 'Oui. Oui.' }] },
  ],
})

describe('construireLivreEpub', () => {
  it('donne un livre accepté par validerLivre, source epub, audios alignés sur les chapitres', () => {
    const p = construireLivreEpub(epub(), 'upmc-pierre')
    expect(p.kind).toBe('epub')
    expect(() => validerLivre(p.livre)).not.toThrow()
    expect(p.livre.source).toEqual({ type: 'epub', voix: 'upmc-pierre' })
    expect(p.livre.format).toBe(1)
    expect(p.livre.id).toBe('urn:x')
    expect(p.voix).toBe('upmc-pierre')
    expect(p.prononciation).toEqual([])
  })
  it('abandonne un chapitre sans phrase et renumérote chapitres et audios ensemble', () => {
    const p = construireLivreEpub(epub(), 'v')
    expect(p.livre.chapitres.map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(p.livre.chapitres.map((c) => c.titre)).toEqual(['Un', 'Deux'])
    expect(p.livre.audios).toEqual(['audio/chapitre-001.mp3', 'audio/chapitre-002.mp3'])
    expect(p.livre.chapitres[1].phrases.every((ph) => ph.audio === 1)).toBe(true)
  })
  it('identifiants c{chapitre}-p{rang sur 4 chiffres}, distincts même pour deux phrases identiques', () => {
    const l = construireLivreEpub(epub(), 'v').livre
    expect(l.chapitres[1].phrases.map((ph) => ph.id)).toEqual(['c2-p0001', 'c2-p0002'])
    expect(l.chapitres[1].phrases.map((ph) => ph.texte)).toEqual(['Oui.', 'Oui.'])
    expect(l.chapitres[0].phrases[0].id).toBe('c1-p0001')
  })
  it('phrases : statut source, bornes provisoires, voixAJour faux par chapitre', () => {
    const p = construireLivreEpub(epub(), 'v')
    for (const ph of p.livre.chapitres.flatMap((c) => c.phrases)) {
      expect(ph.statut).toBe('source')
      expect(ph.debut).toBe(0)
      expect(ph.fin).toBe(DUREE_MUETTE)
    }
    expect(p.voixAJour).toEqual({ c1: false, c2: false })
    expect(p.livre.chapitres[0].phrases[0].type).toBe('titre')
  })
})

describe('appliquerAudio', () => {
  it('ajoute RETARD_MP3_S aux bornes, marque la voix à jour, sans muter l’entrée', () => {
    const p = construireLivreEpub(epub(), 'v')
    const avant = JSON.stringify(p)
    const q = appliquerAudio(p, 1, [{ debut: 0, fin: 1 }, { debut: 1.35, fin: 2.35 }])
    expect(JSON.stringify(p)).toBe(avant)
    const [a, b] = q.livre.chapitres[1].phrases
    expect(a.debut).toBe(RETARD_MP3_S)
    expect(a.fin).toBe(1 + RETARD_MP3_S)
    expect(b.debut).toBe(1.35 + RETARD_MP3_S)
    expect(b.fin).toBe(2.35 + RETARD_MP3_S)
    expect(q.voixAJour).toEqual({ c1: false, c2: true })
    expect(() => validerLivre(q.livre)).not.toThrow()
  })
  it('refuse un nombre de bornes différent du nombre de phrases', () => {
    expect(() => appliquerAudio(construireLivreEpub(epub(), 'v'), 1, [{ debut: 0, fin: 1 }])).toThrow(/bornes/)
  })
  it('RETARD_MP3_S vaut 1105 / 22050', () => expect(RETARD_MP3_S).toBe(1105 / 22050))
})

describe('corrigerPhrase', () => {
  it('relue, texte tel que saisi (rogné), seule la voix de son chapitre est périmée', () => {
    let p = construireLivreEpub(epub(), 'v')
    p = appliquerAudio(appliquerAudio(p, 0, [{ debut: 0, fin: 1 }, { debut: 1, fin: 2 }, { debut: 2, fin: 3 }]), 1, [{ debut: 0, fin: 1 }, { debut: 1, fin: 2 }])
    const q = corrigerPhrase(p, 'c2-p0002', '  Ouiii  !  ')
    const ph = q.livre.chapitres[1].phrases[1]
    expect(ph.texte).toBe('Ouiii  !')
    expect(ph.statut).toBe('relue')
    expect(q.livre.chapitres[1].phrases[0].statut).toBe('source')
    expect(q.voixAJour).toEqual({ c1: true, c2: false })
    expect(p.livre.chapitres[1].phrases[1].texte).toBe('Oui.')
    expect(p.voixAJour.c2).toBe(true)
  })
  it('refuse un identifiant inconnu', () => {
    expect(() => corrigerPhrase(construireLivreEpub(epub(), 'v'), 'zz', 'x')).toThrow(/introuvable/)
  })
})
