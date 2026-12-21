import { useRef, useState } from 'react'
import { MiseAJour } from './MiseAJour'
import type { Bibliotheque } from './reader/bibliotheque'
import { Fournisseur } from './reader/contexte'
import { EcranBibliotheque } from './reader/EcranBibliotheque'
import { EcranLecture } from './reader/EcranLecture'

type Vue = { nom: 'bibliotheque' } | { nom: 'lecture'; id: string }

export function App({ bib }: { bib: Bibliotheque }) {
  const [vue, setVue] = useState<Vue>({ nom: 'bibliotheque' })
  // En lecture, le titre passe par le même retour que le bouton : son coupé, enregistrement non gardé protégé.
  const retourLecture = useRef<(() => void) | null>(null)
  const accueil = () => {
    if (retourLecture.current) return retourLecture.current()
    setVue({ nom: 'bibliotheque' })
    window.scrollTo?.({ top: 0 })
  }
  return (
    <Fournisseur bib={bib}>
      <header className="plai-nav">
        <h1 style={{ font: 'inherit' }}>
          <button type="button" className="plai-nav-logo" aria-label="LivrActif, revenir à mes livres" title="Revenir à mes livres" onClick={accueil} style={{ minHeight: 44, fontSize: 20 }}>
            {/* hauteur seule : le logo n'est pas carré (ratio 2,56:1) */}
            <img src="/plai-logo.jpg" alt="" style={{ height: 32, width: 'auto' }} />
            LivrActif
          </button>
        </h1>
        {/* à part : ouvrir l'aide ne doit pas faire perdre la page en cours */}
        <a href="/mode-emploi.html" target="_blank" rel="noopener noreferrer" className="plai-btn-ghost" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', minHeight: 44, textDecoration: 'none', whiteSpace: 'nowrap', paddingInline: 10 }}>Mode d’emploi</a>
      </header>
      <MiseAJour />
      <main>
        {vue.nom === 'bibliotheque' ? (
          <EcranBibliotheque onOuvrir={(id) => setVue({ nom: 'lecture', id })} />
        ) : (
          <EcranLecture livreId={vue.id} refRetour={retourLecture} onRetour={() => setVue({ nom: 'bibliotheque' })} />
        )}
      </main>
    </Fournisseur>
  )
}
