// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { chiffrer, dechiffrer, ErreurConteneur, estConteneurChiffre } from './conteneur'

const MIO = 1024 * 1024
const alea = (n: number) => {
  const o = new Uint8Array(n)
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(o.subarray(i, Math.min(n, i + 65536)))
  return o
}
const octets = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
const egaux = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])
const attraper = async (p: Promise<unknown>) => p.then(() => null, (e) => e as ErreurConteneur)

/** Découpe un fichier chiffré en en-tête (28 octets) et blocs [longueur 4 o + chiffré]. */
function blocs(f: Uint8Array) {
  const entete = f.subarray(0, 28)
  const liste: Uint8Array[] = []
  for (let p = 28; p < f.length; ) {
    const n = new DataView(f.buffer, f.byteOffset + p, 4).getUint32(0)
    liste.push(f.subarray(p, p + 4 + n))
    p += 4 + n
  }
  return { entete, liste }
}
const assembler = (entete: Uint8Array, l: Uint8Array[]) => new Blob([entete as BlobPart, ...(l as BlobPart[])])

describe('conteneur chiffré', () => {
  it('aller-retour d’un blob de 3 Mio + 17 octets', async () => {
    const clair = alea(3 * MIO + 17)
    const chiffre = await chiffrer(new Blob([clair as BlobPart]), 'mot de passe d’essai')
    expect(egaux(await octets(await dechiffrer(chiffre, 'mot de passe d’essai')), clair)).toBe(true)
    expect(chiffre.size).toBeGreaterThan(clair.length)
  }, 60_000)

  it('blob vide : aller-retour correct', async () => {
    const chiffre = await chiffrer(new Blob([]), 'abcdefgh')
    expect((await dechiffrer(chiffre, 'abcdefgh')).size).toBe(0)
  })

  it('mauvais mot de passe : cause mot_de_passe', async () => {
    const chiffre = await chiffrer(new Blob([alea(1000) as BlobPart]), 'le bon mot de passe')
    const e = await attraper(dechiffrer(chiffre, 'le mauvais'))
    expect(e).toBeInstanceOf(ErreurConteneur)
    expect(e?.cause_).toBe('mot_de_passe')
  })

  it('deux chiffrements du même blob donnent des fichiers différents', async () => {
    const clair = new Blob([alea(500) as BlobPart])
    const a = await octets(await chiffrer(clair, 'abcdefgh'))
    const b = await octets(await chiffrer(clair, 'abcdefgh'))
    expect(egaux(a, b)).toBe(false)
  })

  it('estConteneurChiffre : vrai sur un chiffré, faux sur un zip', async () => {
    const chiffre = await octets(await chiffrer(new Blob([alea(10) as BlobPart]), 'abcdefgh'))
    expect(estConteneurChiffre(chiffre.subarray(0, 8))).toBe(true)
    expect(estConteneurChiffre(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0]))).toBe(false)
    expect(estConteneurChiffre(new Uint8Array([]))).toBe(false)
  })

  describe('fichier abîmé', () => {
    const clair = alea(2 * MIO + 5)
    let chiffre: Uint8Array
    const preparer = async () => (chiffre ??= await octets(await chiffrer(new Blob([clair as BlobPart]), 'abcdefgh')))

    it('tronqué au milieu d’un bloc', async () => {
      const f = await preparer()
      const e = await attraper(dechiffrer(new Blob([f.subarray(0, f.length - 20) as BlobPart]), 'abcdefgh'))
      expect(e?.cause_).toBe('abime')
    }, 60_000)

    it('dernier bloc retiré proprement', async () => {
      const { entete, liste } = blocs(await preparer())
      const e = await attraper(dechiffrer(assembler(entete, liste.slice(0, -1)), 'abcdefgh'))
      expect(e?.cause_).toBe('abime')
    }, 60_000)

    it('réduit à l’en-tête et au bloc de vérification : abîmé, pas « mauvais mot de passe »', async () => {
      const { entete, liste } = blocs(await preparer())
      const e = await attraper(dechiffrer(assembler(entete, liste.slice(0, 1)), 'abcdefgh'))
      expect(e?.cause_).toBe('abime')
    }, 60_000)

    it('deux blocs échangés', async () => {
      const { entete, liste } = blocs(await preparer())
      const l = [...liste]
      ;[l[1], l[2]] = [l[2], l[1]]
      expect((await attraper(dechiffrer(assembler(entete, l), 'abcdefgh')))?.cause_).toBe('abime')
    }, 60_000)

    it('un octet modifié', async () => {
      const f = new Uint8Array(await preparer())
      f[f.length - 40] ^= 1
      expect((await attraper(dechiffrer(new Blob([f as BlobPart]), 'abcdefgh')))?.cause_).toBe('abime')
    }, 60_000)

    it('un fichier sans l’en-tête, un fichier vide', async () => {
      expect((await attraper(dechiffrer(new Blob([alea(100) as BlobPart]), 'abcdefgh')))?.cause_).toBe('abime')
      expect((await attraper(dechiffrer(new Blob([]), 'abcdefgh')))?.cause_).toBe('abime')
    })

    it('une autre version du format : cause version', async () => {
      const f = new Uint8Array(await preparer())
      f[7] = '2'.charCodeAt(0)
      expect((await attraper(dechiffrer(new Blob([f as BlobPart]), 'abcdefgh')))?.cause_).toBe('version')
    }, 60_000)
  })
})
