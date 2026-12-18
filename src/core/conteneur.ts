// Conteneur chiffré d'un livre (.zip protégé par mot de passe).
//
// Format : « LIVRACT1 » · sel 16 o · préfixe de nonce 4 o · blocs.
// Un bloc : longueur du chiffré (4 o, grand-boutiste) · chiffré AES-256-GCM.
//   nonce = préfixe ‖ compteur (8 o) ; donnée associée = compteur ‖ octet « dernier bloc » (0 ou 1).
// Le compteur 0 est un bloc de vérification (texte connu) : il distingue un mauvais mot de passe d'un fichier abîmé.
// Les blocs de données (1 Mio de clair) portent les compteurs 1, 2, 3… ; le dernier est marqué : un fichier tronqué ne s'authentifie pas.
// Clé : PBKDF2-SHA-256, 600 000 itérations. Le mot de passe protège le fichier en transit, pas la copie importée.

export class ErreurConteneur extends Error {
  constructor(message: string, readonly cause_: 'mot_de_passe' | 'abime' | 'version') {
    super(message)
    this.name = 'ErreurConteneur'
  }
}

const MAGIE = new TextEncoder().encode('LIVRACT')
const VERSION = '1'.charCodeAt(0)
const TAILLE_ENTETE = 8 + 16 + 4
const TAILLE_BLOC = 1024 * 1024
const TAILLE_TAG = 16
const ITERATIONS = 600_000
const VERIFICATION = new TextEncoder().encode('LIVRACT1-OK')

export function estConteneurChiffre(debut: Uint8Array): boolean {
  return debut.length >= 8 && MAGIE.every((o, i) => debut[i] === o) && debut[7] === VERSION
}

async function deriveCle(motDePasse: string, sel: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sel as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

function nonceEtDonnee(prefixe: Uint8Array, compteur: number, dernier: boolean) {
  const nonce = new Uint8Array(12)
  nonce.set(prefixe, 0)
  new DataView(nonce.buffer).setBigUint64(4, BigInt(compteur))
  const donnee = new Uint8Array(9)
  new DataView(donnee.buffer).setBigUint64(0, BigInt(compteur))
  donnee[8] = dernier ? 1 : 0
  return { nonce, donnee }
}

async function chiffrerBloc(cle: CryptoKey, prefixe: Uint8Array, compteur: number, dernier: boolean, clair: Uint8Array): Promise<Uint8Array> {
  const { nonce, donnee } = nonceEtDonnee(prefixe, compteur, dernier)
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: donnee }, cle, clair as BufferSource))
  const sortie = new Uint8Array(4 + chiffre.length)
  new DataView(sortie.buffer).setUint32(0, chiffre.length)
  sortie.set(chiffre, 4)
  return sortie
}

export async function chiffrer(zip: Blob, motDePasse: string): Promise<Blob> {
  const sel = crypto.getRandomValues(new Uint8Array(16))
  const prefixe = crypto.getRandomValues(new Uint8Array(4))
  const cle = await deriveCle(motDePasse, sel)
  const parties: BlobPart[] = [new Uint8Array([...MAGIE, VERSION]), sel as BufferSource, prefixe as BufferSource]
  parties.push((await chiffrerBloc(cle, prefixe, 0, false, VERIFICATION)) as BufferSource)
  let compteur = 1
  let debut = 0
  do {
    const fin = Math.min(zip.size, debut + TAILLE_BLOC)
    const clair = new Uint8Array(await zip.slice(debut, fin).arrayBuffer())
    parties.push((await chiffrerBloc(cle, prefixe, compteur++, fin >= zip.size, clair)) as BufferSource)
    debut = fin
  } while (debut < zip.size)
  return new Blob(parties, { type: 'application/octet-stream' })
}

const abime = () => new ErreurConteneur('Le fichier est abîmé.', 'abime')

export async function dechiffrer(fichier: Blob, motDePasse: string): Promise<Blob> {
  if (fichier.size < TAILLE_ENTETE) throw abime()
  const entete = new Uint8Array(await fichier.slice(0, TAILLE_ENTETE).arrayBuffer())
  if (!MAGIE.every((o, i) => entete[i] === o)) throw abime()
  if (entete[7] !== VERSION) throw new ErreurConteneur('Ce fichier a été fait par une version plus récente de l’atelier.', 'version')
  const sel = entete.subarray(8, 24)
  const prefixe = entete.subarray(24, 28)
  const cle = await deriveCle(motDePasse, sel)

  const sorties: BlobPart[] = []
  let position = TAILLE_ENTETE
  let compteur = 0
  while (position < fichier.size) {
    if (position + 4 > fichier.size) throw abime()
    const longueur = new DataView(await fichier.slice(position, position + 4).arrayBuffer()).getUint32(0)
    if (longueur < TAILLE_TAG || longueur > TAILLE_BLOC + TAILLE_TAG || position + 4 + longueur > fichier.size) throw abime()
    const chiffre = new Uint8Array(await fichier.slice(position + 4, position + 4 + longueur).arrayBuffer())
    position += 4 + longueur
    const dernier = position === fichier.size
    // Le bloc de vérification n'est jamais « le dernier » : un fichier réduit à lui seul est abîmé, pas protégé par un autre mot de passe.
    const { nonce, donnee } = nonceEtDonnee(prefixe, compteur, compteur === 0 ? false : dernier)
    let clair: Uint8Array
    try {
      clair = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: donnee }, cle, chiffre as BufferSource))
    } catch {
      throw compteur === 0 ? new ErreurConteneur('Mot de passe incorrect.', 'mot_de_passe') : abime()
    }
    if (compteur === 0) {
      if (clair.length !== VERIFICATION.length || !VERIFICATION.every((o, i) => clair[i] === o)) throw abime()
      if (dernier) throw abime() // aucun bloc de données
    } else sorties.push(clair as BufferSource)
    compteur++
  }
  if (compteur < 2) throw abime()
  return new Blob(sorties, { type: 'application/zip' })
}
