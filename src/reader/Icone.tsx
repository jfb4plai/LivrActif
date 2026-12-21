/** Pictogrammes dessinés dans l'application (rien n'est chargé d'ailleurs). Toujours accompagnés de leur nom écrit. */
const TRACES = {
  lecture: 'M8 5v14l11-7z',
  pause: 'M9 5v14M15 5v14',
  precedente: 'M19 5 9 12l10 7zM5 5v14',
  suivante: 'm5 5 10 7-10 7zM19 5v14',
  chapitres: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  rechercher: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm5-2 4 4',
  annoter: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  notes: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
  menu: 'M4 7h16M4 12h16M4 17h16',
}

export function Icone({ nom, taille = 24 }: { nom: keyof typeof TRACES; taille?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRACES[nom]} />
    </svg>
  )
}
