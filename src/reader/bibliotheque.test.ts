// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { Bibliotheque, ErreurStockage } from './bibliotheque'
import type { Livre } from '../core/format'

let n = 0
const nomBase = () => `test-${++n}`

function livre(id = 'L1', extra: Partial<Livre> = {}): Livre {
  return {
    format: 1, id, titre: 'Titre ' + id, auteur: 'Auteur', langue: 'fr',
    source: { type: 'daisy-texte' },
    audios: ['audio/a.mp3', 'audio/b.mp3'],
    chapitres: [
      { id: 'c1', titre: 'C1', phrases: [
        { id: 'p1', texte: 'Un.', type: 'texte', para: 1, audio: 0, debut: 0, fin: 4, statut: 'source' },
        { id: 'p2', texte: 'Deux.', type: 'texte', para: 1, audio: 0, debut: 4, fin: 10, statut: 'a_relire' },
      ] },
      { id: 'c2', titre: 'C2', phrases: [
        { id: 'p3', texte: 'Trois.', type: 'texte', para: 1, audio: 1, debut: 0, fin: 5, statut: 'a_relire' },
      ] },
    ],
    ...extra,
  }
}
const audios = (taille = 3) => [new Blob([new Uint8Array(taille).fill(1)]), new Blob([new Uint8Array(taille).fill(2)])]

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('Bibliotheque', () => {
  it('enregistre et relit un livre', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre(), audios())
    expect((await b.livre('L1'))?.titre).toBe('Titre L1')
    const a = await b.audio('L1', 1)
    expect(a?.size).toBe(3)
    expect(new Uint8Array(await a!.arrayBuffer())[0]).toBe(2)
    expect(await b.livre('absent')).toBeUndefined()
    expect(await b.audio('L1', 9)).toBeUndefined()
  })

  it('lister donne titre, nbARelire et durée', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre(), audios(5))
    const [r] = await b.lister()
    expect(r).toMatchObject({ id: 'L1', titre: 'Titre L1', auteur: 'Auteur', nbARelire: 2, dureeSecondes: 15, octets: 10 })
    expect(r.importeLe).toBeGreaterThan(0)
  })

  it('la position est mémorisée', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre(), audios())
    expect(await b.position('L1')).toBeNull()
    await b.enregistrerPosition('L1', 'p2')
    expect(await b.position('L1')).toBe('p2')
  })

  it('réimporter conserve la position si la phrase existe encore, sinon la remet à null', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre(), audios())
    await b.enregistrerPosition('L1', 'p2')
    await b.enregistrer(livre(), audios(4))
    expect(await b.position('L1')).toBe('p2')
    expect((await b.audio('L1', 0))?.size).toBe(4)
    const sans = livre('L1')
    sans.chapitres[0].phrases = sans.chapitres[0].phrases.filter((p) => p.id !== 'p2')
    await b.enregistrer(sans, audios())
    expect(await b.position('L1')).toBeNull()
  })

  it('supprimer retire le livre et ses audios', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre('L1'), audios())
    await b.enregistrer(livre('L2'), audios())
    await b.supprimer('L1')
    expect(await b.livre('L1')).toBeUndefined()
    expect(await b.audio('L1', 0)).toBeUndefined()
    expect((await b.lister()).map((r) => r.id)).toEqual(['L2'])
    expect(await b.audio('L2', 0)).toBeDefined()
  })

  it('un identifiant contenant « / » ne gêne pas un autre livre', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre('a'), audios())
    await b.enregistrer(livre('a/b'), audios())
    await b.supprimer('a')
    expect(await b.audio('a/b', 0)).toBeDefined()
  })

  describe('quota', () => {
    function simulerQuota(apres: number) {
      let appels = 0
      const original = IDBObjectStore.prototype.put
      vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
        if (++appels > apres) throw new DOMException('plein', 'QuotaExceededError')
        return original.apply(this, args)
      })
    }

    it('une erreur de quota ne laisse rien d’enregistré', async () => {
      const b = await Bibliotheque.ouvrir(nomBase())
      simulerQuota(1) // le premier put (un audio) passe, le suivant échoue
      await expect(b.enregistrer(livre(), audios())).rejects.toBeInstanceOf(ErreurStockage)
      vi.restoreAllMocks()
      expect(await b.lister()).toEqual([])
      expect(await b.audio('L1', 0)).toBeUndefined()
    })

    it('garde l’ancienne version intacte', async () => {
      const b = await Bibliotheque.ouvrir(nomBase())
      await b.enregistrer(livre('L1', { titre: 'Ancien' }), audios(3))
      simulerQuota(1)
      await expect(b.enregistrer(livre('L1', { titre: 'Nouveau' }), audios(7))).rejects.toBeInstanceOf(ErreurStockage)
      vi.restoreAllMocks()
      expect((await b.livre('L1'))?.titre).toBe('Ancien')
      expect((await b.audio('L1', 0))?.size).toBe(3)
    })

    it('dit combien d’espace libérer quand le navigateur le permet', async () => {
      vi.stubGlobal('navigator', { storage: { estimate: async () => ({ quota: 100e6, usage: 90e6 }) } })
      const b = await Bibliotheque.ouvrir(nomBase())
      simulerQuota(0)
      const e = await b.enregistrer(livre(), [new Blob([new Uint8Array(30e6)]), new Blob([new Uint8Array(10e6)])]).catch((x) => x)
      expect(e).toBeInstanceOf(ErreurStockage)
      expect(e.octetsManquants).toBe(30e6)
      expect(e.message).toMatch(/Il manque environ 30 Mo/)
    })
  })

  it('mémorise les chapitres lus, sans doublon, et les garde à la réimportation', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre(), audios())
    expect(await b.chapitresLus('L1')).toEqual([])
    await b.marquerChapitreLu('L1', 1)
    await b.marquerChapitreLu('L1', 0)
    await b.marquerChapitreLu('L1', 1)
    expect(await b.chapitresLus('L1')).toEqual([0, 1])
    await b.enregistrer(livre(), audios())
    expect(await b.chapitresLus('L1')).toEqual([0, 1])
    expect(await b.chapitresLus('absent')).toEqual([])
  })
})

describe('Bibliotheque.reprise : le livre à reprendre', () => {
  it('aucune position enregistrée : rien à reprendre', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre('L1'), audios())
    expect(await b.reprise()).toBeNull()
  })

  it('donne le livre, le chapitre et l’avancée à partir de la position', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre('L1'), audios())
    await b.enregistrerPosition('L1', 'p3')
    expect(await b.reprise()).toEqual({ id: 'L1', titre: 'Titre L1', numeroChapitre: 2, titreChapitre: 'C2', pourcent: 67 })
  })

  it('plusieurs livres : le dernier dont la position a été enregistrée', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre('L1'), audios())
    await b.enregistrer(livre('L2'), audios())
    const maintenant = vi.spyOn(Date, 'now')
    maintenant.mockReturnValue(1000)
    await b.enregistrerPosition('L2', 'p2')
    maintenant.mockReturnValue(2000)
    await b.enregistrerPosition('L1', 'p1')
    expect((await b.reprise())?.id).toBe('L1')
  })

  it('livre importé avant cet ajout (position sans date) : repris quand même', async () => {
    const b = await Bibliotheque.ouvrir(nomBase())
    await b.enregistrer(livre('L1'), audios())
    const tx = b.base.transaction('livres', 'readwrite')
    const e = await tx.store.get('L1')
    await tx.store.put({ ...e!, position: 'p2' })
    await tx.done
    expect((await b.reprise())?.pourcent).toBe(33)
  })
})
