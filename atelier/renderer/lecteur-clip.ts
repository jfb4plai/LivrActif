/** Joue un extrait d'un mp3 (octets en mémoire) et s'arrête à sa fin. */
export function jouerClip(octetsMp3: Uint8Array, debut: number, fin: number): { arreter(): void } {
  const url = URL.createObjectURL(new Blob([octetsMp3 as BlobPart], { type: 'audio/mpeg' }))
  const audio = new Audio(url)
  let minuteur: ReturnType<typeof setTimeout> | undefined
  let fini = false
  const arreter = () => {
    if (fini) return
    fini = true
    clearTimeout(minuteur)
    audio.pause()
    URL.revokeObjectURL(url)
  }
  audio.addEventListener('loadedmetadata', () => {
    audio.currentTime = debut
    void audio.play()
    minuteur = setTimeout(arreter, Math.max(0, (fin - debut) * 1000 + 100))
  })
  return { arreter }
}

/** Joue un WAV en mémoire jusqu'au bout ; l'adresse temporaire est libérée à la fin ou à l'arrêt. */
export function jouerWav(wav: Uint8Array): { arreter(): void } {
  const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }))
  const audio = new Audio(url)
  let fini = false
  const arreter = () => {
    if (fini) return
    fini = true
    audio.pause()
    URL.revokeObjectURL(url)
  }
  audio.addEventListener('ended', arreter)
  void audio.play()
  return { arreter }
}
