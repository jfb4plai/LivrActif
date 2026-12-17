// Lecteur audio synchronisé avec les phrases. Aucun accès direct au navigateur :
// l'élément audio, les URL d'objet et l'animation sont injectés (voir `deps`), ce qui permet de le tester.
import type { PhraseIndexee } from '../core/format'

/** Dernière phrase du fichier dont `debut <= temps` (rend son index global), -1 si aucune. `liste` : phrases d'un seul fichier, triées par début. */
function chercher(liste: PhraseIndexee[], temps: number): number {
  let bas = 0
  let haut = liste.length - 1
  let trouve = -1
  while (bas <= haut) {
    const m = (bas + haut) >> 1
    if (liste[m].debut <= temps) {
      trouve = m
      bas = m + 1
    } else haut = m - 1
  }
  return trouve < 0 ? -1 : liste[trouve].index
}

export function phraseA(phrases: PhraseIndexee[], audio: number, temps: number): number {
  return chercher(phrases.filter((p) => p.audio === audio).sort((a, b) => a.debut - b.debut), temps)
}

export interface AudioLike {
  src: string
  currentTime: number
  playbackRate: number
  preservesPitch: boolean
  paused: boolean
  play(): Promise<void>
  pause(): void
  addEventListener(t: 'ended' | 'error', f: () => void): void
}

export type EtatLecteur = 'arret' | 'lecture' | 'pause' | 'erreur'

export interface DepsLecteur {
  creerAudio(): AudioLike
  urlDe(b: Blob): string
  revoquer(u: string): void
  /** requestAnimationFrame et son annulation. */
  planifier(f: () => void): () => void
}

export class LecteurAudio {
  private audio: AudioLike
  private phrases: PhraseIndexee[] = []
  private parFichier = new Map<number, PhraseIndexee[]>()
  private blobAudio: (i: number) => Promise<Blob | undefined> = async () => undefined
  private noms: string[] = []
  private fichier: number | null = null
  private url: string | null = null
  private courant = -1
  private vitesse = 1
  private jeton = 0
  private annuler: (() => void) | null = null
  private surPhrase: (i: number) => void = () => undefined
  private surEtat: (e: EtatLecteur, message?: string) => void = () => undefined

  constructor(private readonly deps: DepsLecteur) {
    this.audio = deps.creerAudio()
    this.audio.addEventListener('ended', () => void this.finDeFichier())
    this.audio.addEventListener('error', () => {
      this.arreterSuivi()
      this.surEtat('erreur', 'Le navigateur n’arrive pas à lire ce fichier audio. Le texte reste lisible.')
    })
  }

  /** `noms` (facultatif) : chemins des fichiers audio, pour nommer celui qui manque. */
  charger(phrases: PhraseIndexee[], blobAudio: (indexAudio: number) => Promise<Blob | undefined>, noms: string[] = []): void {
    this.phrases = phrases
    this.blobAudio = blobAudio
    this.noms = noms
    this.parFichier = new Map()
    for (const p of phrases) this.parFichier.set(p.audio, [...(this.parFichier.get(p.audio) ?? []), p])
    for (const liste of this.parFichier.values()) liste.sort((a, b) => a.debut - b.debut)
    this.courant = -1
  }

  onPhrase(f: (index: number) => void): void {
    this.surPhrase = f
  }

  onEtat(f: (e: EtatLecteur, message?: string) => void): void {
    this.surEtat = f
  }

  fixerVitesse(v: number): void {
    this.vitesse = v
    this.appliquerVitesse()
  }

  private appliquerVitesse(): void {
    this.audio.playbackRate = this.vitesse
    this.audio.preservesPitch = true
    // Anciens Safari : le nom préfixé.
    if ('webkitPreservesPitch' in this.audio) (this.audio as unknown as { webkitPreservesPitch: boolean }).webkitPreservesPitch = true
  }

  async lire(index: number): Promise<void> {
    const p = this.phrases[index]
    if (!p) return
    const jeton = ++this.jeton
    this.arreterSuivi()

    if (p.audio !== this.fichier) {
      const blob = await this.blobAudio(p.audio)
      if (jeton !== this.jeton) return // une lecture plus récente a pris le relais
      if (!blob) {
        const nom = this.noms[p.audio] ?? `numéro ${p.audio + 1}`
        this.surEtat('erreur', `Le fichier audio ${nom} est introuvable dans ce livre. Le texte reste lisible.`)
        return
      }
      if (this.url) this.deps.revoquer(this.url)
      this.url = this.deps.urlDe(blob)
      this.audio.src = this.url
      this.fichier = p.audio
    }
    // Changer de source remet la vitesse par défaut : on la réapplique.
    this.audio.currentTime = p.debut
    this.appliquerVitesse()
    this.courant = index
    this.surPhrase(index)

    try {
      await this.audio.play()
    } catch (e) {
      if (jeton !== this.jeton) return
      const nom = (e as { name?: string } | null)?.name
      if (nom === 'AbortError') return // lecture interrompue par une autre demande : pas une erreur
      this.surEtat(
        'erreur',
        nom === 'NotAllowedError'
          ? 'Le navigateur a bloqué la lecture du son. Appuyez de nouveau sur lecture. Le texte reste lisible.'
          : 'La lecture du son a échoué. Appuyez de nouveau sur lecture. Le texte reste lisible.',
      )
      return
    }
    if (jeton !== this.jeton) return
    this.surEtat('lecture')
    this.annuler = this.deps.planifier(() => this.image())
  }

  pause(): void {
    this.jeton++
    this.arreterSuivi()
    this.audio.pause()
    this.surEtat('pause')
  }

  async suivante(): Promise<void> {
    if (this.courant + 1 < this.phrases.length) await this.lire(this.courant + 1)
  }

  async precedente(): Promise<void> {
    await this.lire(Math.max(0, this.courant - 1))
  }

  private arreterSuivi(): void {
    this.annuler?.()
    this.annuler = null
  }

  /** Appelée à chaque image tant que la lecture dure. */
  private image(): void {
    this.annuler = null
    if (this.audio.paused || this.fichier === null) return
    const i = chercher(this.parFichier.get(this.fichier) ?? [], this.audio.currentTime)
    if (i >= 0 && i !== this.courant) {
      this.courant = i
      this.surPhrase(i)
    }
    this.annuler = this.deps.planifier(() => this.image())
  }

  private async finDeFichier(): Promise<void> {
    this.arreterSuivi()
    const dernier = this.phrases.reduce((m, p) => (p.audio === this.fichier ? Math.max(m, p.index) : m), -1)
    if (dernier + 1 >= this.phrases.length) {
      this.surEtat('arret')
      return
    }
    await this.lire(dernier + 1)
  }
}
