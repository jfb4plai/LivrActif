import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/700.css'
import '@fontsource/dm-serif-display/400.css'
import './plai-style.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Bibliotheque } from './reader/bibliotheque'

const racine = createRoot(document.getElementById('racine')!)
Bibliotheque.ouvrir().then(
  (bib) => racine.render(<StrictMode><App bib={bib} /></StrictMode>),
  () => racine.render(
    <main className="plai-container" style={{ padding: '1.5rem' }}>
      <h1>LivrActif</h1>
      <p role="alert" className="plai-error">
        Ce navigateur ne permet pas d’enregistrer des livres sur l’appareil (navigation privée ou stockage bloqué). Ouvrez LivrActif dans une fenêtre normale.
      </p>
    </main>,
  ),
)
