import { describe, it, expect } from 'vitest'
import { annulerRemplacement, assemblerLivre, corrigerParDictionnaire, idDuProjet, remplacerPartout, titreDuProjet } from './assemblage'
import { construireLivreEpub } from './livre-epub'
import { lireDaisyAudio } from './daisy-audio'
import { validerLivre, type Livre } from './format'
import { fichiersMiniAudio, sourceDe } from './__fixtures__/mini-daisy-audio'
import type { Resultat } from './transcription'

const daisy = () => lireDaisyAudio(sourceDe(fichiersMiniAudio()))
const r = (id: string, texte: string, moteur: 'parakeet' | 'whisper' = 'parakeet'): Resultat => ({ id, moteur, texte })

describe('assemblerLivre', () => {
  it('construit un livre daisy-audio valide, tout à relire, texte de Parakeet normalisé', async () => {
    const d = await daisy()
    const projet = assemblerLivre(d, [r('c2-0002', 'Il  dort ,  là.'), r('c2-0002', 'AUTRE', 'whisper')])
    const l = projet.livre
    expect(() => validerLivre(l)).not.toThrow()
    expect(l.source).toEqual({ type: 'daisy-audio', editeur: 'Éditions Voix', voix: 'Michèle Thomas' })
    expect(l.id).toBe('FR-MINI-AUDIO-1')
    expect(l.audios).toEqual(['audio/a000001.mp3', 'audio/a000002.mp3'])
    expect(l.chapitres.map((c) => c.titre)).toEqual(['Un', 'Deux', 'Trois'])
    const p = l.chapitres[1].phrases[1]
    expect(p).toMatchObject({ id: 'c2-0002', texte: 'Il dort, là.', type: 'texte', audio: 1, debut: 2, fin: 3.5, statut: 'a_relire' })
    expect(l.chapitres.flatMap((c) => c.phrases).every((x) => x.statut === 'a_relire')).toBe(true)
  })

  it('applique le dictionnaire', async () => {
    const projet = assemblerLivre(await daisy(), [r('c1-0001', 'fermin dort')], [{ correct: 'Firmin', variantes: ['Fermin'] }])
    expect(projet.livre.chapitres[0].phrases[0].texte).toBe('firmin dort')
  })

  it('un clip sans résultat Parakeet : texte vide et signal vide', async () => {
    const projet = assemblerLivre(await daisy(), [])
    expect(projet.livre.chapitres[0].phrases[0].texte).toBe('')
    expect(projet.signaux['c1-0001']).toContain('vide')
  })

  it('garde les textes bruts des deux moteurs et calcule les signaux avec la durée', async () => {
    const projet = assemblerLivre(await daisy(), [r('c2-0002', 'Oui .'), r('c2-0002', 'Thank you for watching', 'whisper')])
    expect(projet.alternatives['c2-0002']).toEqual({ parakeet: 'Oui .', whisper: 'Thank you for watching' })
    expect(projet.signaux['c2-0002']).toEqual(expect.arrayContaining(['divergence']))
    // durée de c2-0002 = 1,5 s : court
    expect(projet.signaux['c2-0002']).toContain('court')
  })

  it('paragraphes : +1 après . ! ? … » ; pas après une virgule ou une lettre ; repart de 1 à chaque chapitre', async () => {
    const projet = assemblerLivre(await daisy(), [
      r('c2-0001', 'Il dort.'),
      r('c2-0002', 'Il rêve,'),
      r('c2-0003', 'et il sourit »'),
      r('c2-0004', 'Puis quoi'),
      r('c3-0001', 'Autre chapitre'),
    ])
    expect(projet.livre.chapitres[1].phrases.map((p) => p.para)).toEqual([1, 2, 2, 3])
    expect(projet.livre.chapitres[2].phrases[0].para).toBe(1)
    for (const fin of ['!', '?', '…']) {
      const q = assemblerLivre({ ...projet.daisy }, [r('c2-0001', `Ah${fin}`)])
      expect(q.livre.chapitres[1].phrases.map((p) => p.para).slice(0, 2)).toEqual([1, 2])
    }
  })
})

function livre(): Livre {
  const ph = (id: string, texte: string, statut: 'relue' | 'a_relire' = 'a_relire') => ({ id, texte, type: 'texte' as const, para: 1, audio: 0, debut: 0, fin: 1, statut })
  return { format: 1, id: 'L', titre: 'T', auteur: '', langue: 'fr', source: { type: 'daisy-audio' }, audios: ['audio/a.mp3'], chapitres: [{ id: 'c1', titre: 'C', phrases: [ph('1', 'Lou court.'), ph('2', 'Le Loup dort.'), ph('3', 'lou et LOU', 'relue'), ph('4', 'Coût (.*) ?')] }] }
}
const textes = (l: Livre) => l.chapitres[0].phrases.map((p) => p.texte)

describe('remplacerPartout', () => {
  it('mot entier par défaut : Lou ne touche pas Loup', () => {
    const { livre: l, ids } = remplacerPartout(livre(), { ancien: 'Lou', nouveau: 'Loup' })
    expect(textes(l)).toEqual(['Loup court.', 'Le Loup dort.', 'Loup et Loup', 'Coût (.*) ?'])
    expect(ids).toEqual(['1', '3'])
  })
  it('hors mot entier, touche aussi l’intérieur des mots', () => {
    expect(textes(remplacerPartout(livre(), { ancien: 'Lou', nouveau: 'X', motEntier: false }).livre)[1]).toBe('Le Xp dort.')
  })
  it('texte littéral : .* et ( ne sont pas des motifs', () => {
    const { livre: l, ids } = remplacerPartout(livre(), { ancien: '(.*)', nouveau: '[x]', motEntier: false })
    expect(textes(l)[3]).toBe('Coût [x] ?')
    expect(ids).toEqual(['4'])
    expect(() => remplacerPartout(livre(), { ancien: '(', nouveau: 'a', motEntier: false })).not.toThrow()
  })
  it('la casse est ignorée sauf casse: true', () => {
    expect(remplacerPartout(livre(), { ancien: 'Lou', nouveau: 'Z', casse: true }).ids).toEqual(['1'])
  })
  it('le texte de remplacement est littéral ($& n’est pas un motif)', () => {
    expect(textes(remplacerPartout(livre(), { ancien: 'Lou court', nouveau: '$& $1', motEntier: false }).livre)[0]).toBe('$& $1.')
  })
  it('ne modifie ni le statut des phrases ni le livre d’origine', () => {
    const l0 = livre()
    const { livre: l } = remplacerPartout(l0, { ancien: 'Lou', nouveau: 'Loup' })
    expect(l.chapitres[0].phrases.map((p) => p.statut)).toEqual(['a_relire', 'a_relire', 'relue', 'a_relire'])
    expect(textes(l0)[0]).toBe('Lou court.')
  })
  it('un ancien vide ne change rien', () => {
    expect(remplacerPartout(livre(), { ancien: '', nouveau: 'x' }).ids).toEqual([])
  })
})

describe('annulerRemplacement', () => {
  it('restaure exactement le texte d’avant sur les phrases touchées, même casse différente', () => {
    const l0 = livre()
    const res = remplacerPartout(l0, { ancien: 'Lou', nouveau: 'Loup' })
    expect(textes(annulerRemplacement(res.livre, res.ids, 'Lou', 'Loup', res.avant))).toEqual(textes(l0))
  })
  it('sans sauvegarde, remet l’ancien texte là où le nouveau a été écrit', () => {
    const res = remplacerPartout(livre(), { ancien: 'Lou court', nouveau: 'Loup court', motEntier: false })
    expect(textes(annulerRemplacement(res.livre, res.ids, 'Lou court', 'Loup court'))[0]).toBe('Lou court.')
  })
})

describe('corrigerParDictionnaire', () => {
  it('corrige les phrases non relues, compte les relues à part et les laisse', () => {
    const { livre: l, ids, relues } = corrigerParDictionnaire(livre(), [{ correct: 'Loup', variantes: ['Lou'] }])
    expect(textes(l)).toEqual(['Loup court.', 'Le Loup dort.', 'lou et LOU', 'Coût (.*) ?'])
    expect(ids).toEqual(['1'])
    expect(relues).toBe(1)
    expect(l.chapitres[0].phrases.map((p) => p.statut)).toEqual(['a_relire', 'a_relire', 'relue', 'a_relire'])
  })
})

describe('titreDuProjet / idDuProjet', () => {
  it('lit le titre et l’identifiant d’un projet DAISY', async () => {
    const p = assemblerLivre(await daisy(), [])
    expect(p.kind).toBe('daisy-audio')
    expect(titreDuProjet(p)).toBe(p.daisy.titre)
    expect(idDuProjet(p)).toBe(p.daisy.id)
  })
  it('lit le titre et l’identifiant d’un projet EPUB', () => {
    const p = construireLivreEpub({ id: 'urn:e', titre: 'Mon EPUB', auteur: 'A', langue: 'fr', avertissements: [], chapitres: [{ id: 'x', titre: 'Un', blocs: [{ type: 'paragraphe', texte: 'Oui.' }] }] }, 'v')
    expect(titreDuProjet(p)).toBe('Mon EPUB')
    expect(idDuProjet(p)).toBe('urn:e')
  })
})
