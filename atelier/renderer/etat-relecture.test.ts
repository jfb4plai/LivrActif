import { beforeEach, describe, expect, it } from 'vitest'
import type { Projet } from '../../src/core/assemblage'
import { corriger, decompte, filePour, phrasesDuChapitre, validerChapitre, validerPhrase } from './etat-relecture'
import { projetEssai } from './fixture-projet'

let p: Projet
beforeEach(async () => void (p = await projetEssai()))
const statuts = (q: Projet) => q.livre.chapitres.flatMap((c) => c.phrases.map((x) => `${x.id}:${x.statut}`))

describe('filePour', () => {
  it('signalée non relue : priorité ; sans signal non relue : non relues ; relue : relues', () => {
    expect(filePour(p, 'c2-0002')).toBe('priorite')
    expect(filePour(p, 'c2-0003')).toBe('non_relues')
    expect(filePour(validerPhrase(p, 'c2-0002'), 'c2-0002')).toBe('relues')
  })
})

describe('phrasesDuChapitre', () => {
  it('vide/erreur avant divergence avant court, puis l’ordre du livre', () => {
    expect(phrasesDuChapitre(p, 1, 'toutes')).toEqual(['c2-0004', 'c2-0002', 'c2-0001', 'c2-0003'])
  })
  it('filtre par file', () => {
    expect(phrasesDuChapitre(p, 1, 'priorite')).toEqual(['c2-0004', 'c2-0002'])
    expect(phrasesDuChapitre(p, 1, 'non_relues')).toEqual(['c2-0001', 'c2-0003'])
    expect(phrasesDuChapitre(p, 1, 'relues')).toEqual([])
    expect(phrasesDuChapitre(validerPhrase(p, 'c2-0001'), 1, 'relues')).toEqual(['c2-0001'])
  })
  it('chapitre inexistant : liste vide', () => {
    expect(phrasesDuChapitre(p, 9, 'toutes')).toEqual([])
  })
})

describe('corriger / validerPhrase / validerChapitre', () => {
  it('corriger change le texte et le statut, sans toucher aux autres phrases ni à l’entrée', () => {
    const avant = JSON.stringify(p)
    const q = corriger(p, 'c2-0001', 'Elle sourit.')
    expect(q.livre.chapitres[1].phrases.find((x) => x.id === 'c2-0001')).toMatchObject({ texte: 'Elle sourit.', statut: 'relue' })
    expect(statuts(q).filter((s) => s.endsWith(':relue'))).toEqual(['c2-0001:relue'])
    expect(JSON.stringify(p)).toBe(avant)
  })
  it('validerPhrase laisse le texte', () => {
    const q = validerPhrase(p, 'c2-0003')
    expect(q.livre.chapitres[1].phrases.find((x) => x.id === 'c2-0003')).toMatchObject({ texte: 'Il pleut dehors.', statut: 'relue' })
  })
  it('validerChapitre : toutes les phrases du chapitre, textes inchangés, autres chapitres intacts', () => {
    const q = validerChapitre(p, 1)
    expect(q.livre.chapitres[1].phrases.every((x) => x.statut === 'relue')).toBe(true)
    expect(q.livre.chapitres[1].phrases.map((x) => x.texte)).toEqual(p.livre.chapitres[1].phrases.map((x) => x.texte))
    expect(q.livre.chapitres[0].phrases.every((x) => x.statut === 'a_relire')).toBe(true)
  })
  it('un identifiant inconnu ne change rien', () => {
    expect(statuts(corriger(p, 'zzz', 'x'))).toEqual(statuts(p))
  })
})

describe('decompte', () => {
  it('compte juste, par chapitre et pour tout le livre', () => {
    expect(decompte(p, 1)).toEqual({ priorite: 2, non_relues: 2, relues: 0 })
    expect(decompte(p)).toEqual({ priorite: 3, non_relues: 4, relues: 0 })
    expect(decompte(validerPhrase(p, 'c2-0002'), 1)).toEqual({ priorite: 1, non_relues: 2, relues: 1 })
  })
})

describe('EPUB : voix périmée seulement si le texte change', () => {
  it('perimerSiTexteChange compare chapitre par chapitre ; un changement de statut seul ne périme rien', async () => {
    const { projetEpubEssai, TROIS_CHAPITRES } = await import('./fixture-epub')
    const { perimerSiTexteChange, validerPhrase, corriger: corr } = await import('./etat-relecture')
    const p = projetEpubEssai(TROIS_CHAPITRES, true)
    expect((perimerSiTexteChange(p, validerPhrase(p, 'c1-p1')) as typeof p).voixAJour).toEqual({ c1: true, c2: true, c3: true })
    const modifie = { ...p, livre: { ...p.livre, chapitres: p.livre.chapitres.map((c, i) => (i === 1 ? { ...c, phrases: c.phrases.map((x) => ({ ...x, texte: 'Autre.' })) } : c)) } }
    expect((perimerSiTexteChange(p, modifie) as typeof p).voixAJour).toEqual({ c1: true, c2: false, c3: true })
    expect((corr(p, 'c3-p1', 'Henri V.') as typeof p).voixAJour).toEqual({ c1: true, c2: true, c3: false })
    expect((corr(p, 'c3-p1', ' Henri IV et Louis XIV. ') as typeof p).voixAJour.c3).toBe(true)
  })
})
