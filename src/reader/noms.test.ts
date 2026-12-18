import { describe, it, expect } from 'vitest'
import { indexerNoms, nomsDansPhrase } from './noms'

const t = (...textes: string[]) => textes.map((texte) => ({ texte }))

describe('noms propres du livre', () => {
  const index = indexerNoms(t(
    'Il parla à Jonas hier soir.',
    'Asher et Jonas rirent ensemble.',
    'Plus tard, Asher revint chez Lily.',
    'Lily regarda Jonas sans un mot.',
    'Il revit Asher puis Lily.',
  ))

  it('retient les mots à majuscule rencontrés au moins deux fois en milieu de phrase', () => {
    expect([...index.values()].sort()).toEqual(['Asher', 'Jonas', 'Lily'])
  })

  it('retrouve un nom en début de phrase grâce au reste du livre', () => {
    expect(nomsDansPhrase('Jonas dit non.', index)).toEqual(['Jonas'])
  })

  it('un mot de début de phrase (Il, Plus) n’est pas un nom', () => {
    expect(nomsDansPhrase('Il revint. Plus tard.', index)).toEqual([])
  })

  it('un nom vu une seule fois est écarté', () => {
    const i = indexerNoms(t('Il rentra pour Noël.', 'Jonas et Lily rirent avec Jonas.', 'Lily et Jonas.'))
    expect(i.has('noel')).toBe(false)
  })

  it('insensible aux accents et à la casse, rend la forme du livre', () => {
    const i = indexerNoms(t('Il vit Élodie.', 'Puis Élodie sortit avec Marc.', 'Marc et Élodie.'))
    expect(nomsDansPhrase('élodie et ELODIE partirent', i)).toEqual(['Élodie'])
  })

  it('noms composés avec trait d’union, et nom après une apostrophe', () => {
    const i = indexerNoms(t('Il aida Jean-Pierre.', 'Puis Jean-Pierre sortit de l’Ancien Monde.', 'Le fils de Jean-Pierre vit l’Ancien Monde.'))
    expect(nomsDansPhrase('Jean-Pierre appela', i)).toEqual(['Jean-Pierre'])
    expect(nomsDansPhrase('dans l’Ancien Monde', i)).toEqual(['Ancien', 'Monde'])
  })

  it('une majuscule après un point, un point d’interrogation ou un guillemet ouvrant compte comme début de phrase', () => {
    const i = indexerNoms(t('Il partit. Marie resta.', 'Elle dit : « Marie viendra. »', 'Tout va bien ! Marie sourit.'))
    expect(i.size).toBe(0)
  })

  it('exclut les titres de politesse, les sigles et les lettres seules', () => {
    const i = indexerNoms(t('Il vit Monsieur Dupont ici.', 'Puis Monsieur Dupont sortit avec la CDI et A.', 'Avec la CDI, A ou Monsieur Dupont.'))
    expect([...i.values()]).toEqual(['Dupont'])
  })

  it('rend les noms dans l’ordre d’apparition, sans doublon', () => {
    expect(nomsDansPhrase('Lily parla à Asher puis à Lily.', index)).toEqual(['Lily', 'Asher'])
  })

  it('indexe 4000 phrases sans lenteur', () => {
    const grand = t(...Array.from({ length: 4000 }, (_, k) => `Il vit Jonas ${k} et Lily ${k}.`))
    const debut = Date.now()
    indexerNoms(grand)
    expect(Date.now() - debut).toBeLessThan(1000)
  })
})
