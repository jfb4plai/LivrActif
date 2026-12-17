import { useState } from 'react'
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
      </header>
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
