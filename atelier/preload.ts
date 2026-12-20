import { contextBridge, ipcRenderer } from 'electron'
import type { ApiAtelier } from './renderer/api'

const appeler = <T>(canal: string, ...args: unknown[]) => ipcRenderer.invoke(canal, ...args) as Promise<T>

const api: ApiAtelier = {
  choisirDossier: (t) => appeler('dialogue:dossier', t),
  choisirFichier: (t, ext) => appeler('dialogue:fichier', t, ext),
  lireFichier: async (c) => new Uint8Array(await appeler<Uint8Array>('fs:lire', c)),
  choisirEpub: async () => {
    const r = await appeler<{ nom: string; octets: Uint8Array } | null>('dialogue:epub')
    return r ? { nom: r.nom, octets: new Uint8Array(r.octets) } : null
  },
  existe: (c) => appeler('fs:existe', c),
  handy: () => appeler('handy:trouver'),
  definirHandy: (c) => appeler('handy:definir', c),
  piper: () => appeler('piper:trouver'),
  definirPiper: (p, m, l) => appeler('piper:definir', p, m, l),
  synthetiserChapitre: async (t, v) => (await appeler<Uint8Array[]>('piper:synthetiser', t, v)).map((o) => new Uint8Array(o)),
  ecrireAudioChapitre: (d, c, m) => appeler('piper:ecrire-audio', d, c, m),
  lireAudioChapitre: async (d, c) => {
    const o = await appeler<Uint8Array | null>('piper:lire-audio', d, c)
    return o ? new Uint8Array(o) : null
  },
  transcrire: (wav, moteur) => appeler('handy:transcrire', wav, moteur),
  ecrireWav: (o) => appeler('handy:ecrire-wav', o),
  projets: () => appeler('projet:liste'),
  dossierDe: (id) => appeler('projet:dossier', id),
  lireProjet: (d) => appeler('projet:lire', d),
  sauverProjet: (d, p) => appeler('projet:sauver', d, p),
  journal: (d) => ({ lire: () => appeler('journal:lire', d), ajouter: (r) => appeler('journal:ajouter', d, r) }),
  ecrireFichier: (c, o) => appeler('fs:ecrire', c, o),
  choisirSortie: (n) => appeler('dialogue:sortie', n),
  ouvrirDossier: (c) => appeler('systeme:montrer-fichier', c),
}
contextBridge.exposeInMainWorld('atelier', api)
