import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dossierProjet, journalFichier, lireProjet, sauverProjet } from './projet'
import type { ProjetDaisy } from '../../src/core/assemblage'
import { construireLivreEpub } from '../../src/core/livre-epub'

let racine: string
beforeEach(async () => void (racine = await mkdtemp(join(tmpdir(), 'atelier-'))))
afterEach(async () => rm(racine, { recursive: true, force: true }))

const projet = (titre = 'Firmin'): ProjetDaisy => ({
  kind: 'daisy-audio',
  daisy: { id: 'X', titre, auteur: 'A', langue: 'fr', chapitres: [{ titre: 'Un', smil: 'a.smil' }], clips: [{ id: 'c1-0001', chapitre: 1, fichier: 'a.mp3', debut: 0, fin: 1 }], fichiers: ['a.mp3'], ignores: 0 },
  livre: { format: 1, id: 'X', titre, auteur: 'A', langue: 'fr', source: { type: 'daisy-audio' }, audios: ['audio/a.mp3'], chapitres: [] },
  signaux: { 'c1-0001': ['court'] },
  alternatives: { 'c1-0001': { parakeet: 'Oui.' } },
})

describe('dossierProjet', () => {
  it('reste dans la racine, quoi que contienne l’identifiant', () => {
    for (const id of ['FR-1', '../../etc', 'a/b', '..', '..\\x', '', 'Pôle:territorial']) {
      const d = dossierProjet(racine, id)
      expect(relative(racine, d).startsWith('..')).toBe(false)
      expect(relative(racine, d)).not.toContain('/')
      expect(relative(racine, d)).not.toBe('')
    }
  })
})

describe('sauverProjet / lireProjet', () => {
  it('un projet sauvé se relit identique', async () => {
    const d = dossierProjet(racine, 'X')
    await sauverProjet(d, projet())
    expect(await lireProjet(d)).toEqual(projet())
  })
  it('un projet enregistré avant l’EPUB (sans kind) est relu comme DAISY', async () => {
    const d = dossierProjet(racine, 'ancien')
    const { kind: _k, ...ancien } = projet()
    await mkdir(d, { recursive: true })
    await writeFile(join(d, 'projet.json'), JSON.stringify(ancien))
    const p = await lireProjet(d)
    expect(p?.kind).toBe('daisy-audio')
    expect(p).toEqual(projet())
  })
  it('un projet EPUB fait l’aller-retour disque', async () => {
    const d = dossierProjet(racine, 'epub')
    const e = construireLivreEpub({ id: 'urn:e', titre: 'Mon EPUB', auteur: 'A', langue: 'fr', avertissements: [], chapitres: [{ id: 'x', titre: 'Un', blocs: [{ type: 'paragraphe', texte: 'Oui.' }] }] }, 'upmc-pierre')
    await sauverProjet(d, { ...e, dossierSource: '/epub' })
    const p = await lireProjet(d)
    expect(p).toEqual({ ...e, dossierSource: '/epub' })
    expect(p?.kind).toBe('epub')
  })
  it('rend null quand il n’y a rien', async () => {
    expect(await lireProjet(dossierProjet(racine, 'absent'))).toBeNull()
  })
  it('une écriture interrompue (.partiel seul) laisse l’ancien projet lisible', async () => {
    const d = dossierProjet(racine, 'X')
    await sauverProjet(d, projet('Ancien'))
    await writeFile(join(d, 'projet.json.partiel'), '{"daisy":{"tit')
    expect((await lireProjet(d))?.livre.titre).toBe('Ancien')
    await sauverProjet(d, projet('Nouveau'))
    expect((await lireProjet(d))?.livre.titre).toBe('Nouveau')
  })
  it('un dossier dont le chemin contient des accents fonctionne', async () => {
    const d = join(racine, 'pôle territorial', 'élève')
    await sauverProjet(d, projet())
    expect(((await lireProjet(d)) as ProjetDaisy).daisy.titre).toBe('Firmin')
  })
})

describe('journalFichier', () => {
  it('ajoute puis relit dans l’ordre', async () => {
    const d = join(racine, 'j')
    const j = journalFichier(d)
    expect(await j.lire()).toEqual([])
    await j.ajouter({ id: 'a', moteur: 'parakeet', texte: 'un' })
    await j.ajouter({ id: 'b', moteur: 'whisper', texte: 'deux', erreur: 'x' })
    expect((await journalFichier(d).lire()).map((r) => r.id)).toEqual(['a', 'b'])
  })
  it('ignore une dernière ligne tronquée et la suivante s’ajoute sur une nouvelle ligne', async () => {
    const d = join(racine, 'j')
    await mkdir(d, { recursive: true })
    await writeFile(join(d, 'journal.jsonl'), '{"id":"a","moteur":"parakeet","texte":"un"}\n{"id":"c1-00')
    const j = journalFichier(d)
    expect((await j.lire()).map((r) => r.id)).toEqual(['a'])
    await j.ajouter({ id: 'b', moteur: 'parakeet', texte: 'deux' })
    expect((await j.lire()).map((r) => r.id)).toEqual(['a', 'b'])
    const lignes = (await readFile(join(d, 'journal.jsonl'), 'utf8')).split('\n')
    expect(lignes.at(-2)).toBe('{"id":"b","moteur":"parakeet","texte":"deux"}')
  })
})
