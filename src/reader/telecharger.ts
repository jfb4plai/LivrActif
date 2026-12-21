/** Propose un texte au téléchargement, depuis l'appareil : rien n'est envoyé nulle part. */
export function telechargerTexte(nomFichier: string, texte: string, type = 'text/plain;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([texte], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = nomFichier
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
