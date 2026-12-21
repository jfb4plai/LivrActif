import { useState } from 'react'
import { MiseAJour } from './MiseAJour'
import type { Bibliotheque } from './reader/bibliotheque'
import { Fournisseur } from './reader/contexte'
import { EcranBibliotheque } from './reader/EcranBibliotheque'
import { EcranLecture } from './reader/EcranLecture'

type Vue = { nom: 'bibliotheque' } | { nom: 'lecture'; id: string }

export function App({ bib }: { bib: Bibliotheque }) {
  const [vue, setVue] = useState<Vue>({ nom: 'bibliotheque' })
  return (
    <Fournisseur bib={bib}>
      <header className="plai-nav">
        <span className="plai-nav-logo">
          {/* hauteur seule : le logo n'est pas carré (ratio 2,56:1) */}
          <img src="/plai-logo.jpg" alt="PLAI" style={{ height: 32, width: 'auto' }} />
          <h1 style={{ font: 'inherit', fontFamily: "'DM Serif Display', serif", fontSize: 20 }}>LivrActif</h1>
        </span>
        {/* à part : ouvrir l'aide ne doit pas faire perdre la page en cours */}
        <a href="/mode-emploi.html" target="_blank" rel="noopener noreferrer" className="plai-btn-ghost" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', minHeight: 44, textDecoration: 'none', whiteSpace: 'nowrap', paddingInline: 10 }}>Mode d’emploi</a>
      </header>
      <MiseAJour />
      <main>
        {vue.nom === 'bibliotheque' ? (
          <EcranBibliotheque onOuvrir={(id) => setVue({ nom: 'lecture', id })} />
        ) : (
          <EcranLecture livreId={vue.id} onRetour={() => setVue({ nom: 'bibliotheque' })} />
        )}
      </main>
    </Fournisseur>
  )
}
