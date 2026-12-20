import { FournisseurAtelier, useAtelier } from './contexte'
import { etapesPour } from './etapes'
import { EcranAccueil } from './EcranAccueil'
import { EcranExport } from './EcranExport'
import { EcranRelecture } from './EcranRelecture'
import { EcranTranscription } from './EcranTranscription'
import type { ApiAtelier } from './api'

function Cadre() {
  const { page, aller, projet } = useAtelier()
  return (
    <>
      <header className="plai-nav" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '8px 24px', flexWrap: 'wrap' }}>
        <img src="./plai-logo.jpg" alt="PLAI" style={{ height: 32, width: 'auto' }} />
        <strong style={{ fontFamily: "'DM Serif Display', serif", fontSize: 20 }}>LivrActif — Atelier</strong>
        <nav aria-label="Étapes" style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          {etapesPour(projet?.kind).map((e) => (
            <button key={e.page} type="button" className={page === e.page ? 'plai-btn' : 'plai-btn-ghost'} aria-current={page === e.page ? 'page' : undefined} disabled={e.page !== 'accueil' && !projet} onClick={() => aller(e.page)}>
              {e.nom}
            </button>
          ))}
        </nav>
      </header>
      <main>{page === 'accueil' && <EcranAccueil />}
        {page === 'transcription' && <EcranTranscription />}
        {page === 'relecture' && <EcranRelecture />}
        {page === 'voix' && <p style={{ padding: '1.5rem', fontSize: 18 }}>Écran Voix : à venir (tâche 11).</p>}
        {page === 'export' && <EcranExport />}</main>
    </>
  )
}

export function App({ api = window.atelier }: { api?: ApiAtelier }) {
  return <FournisseurAtelier api={api}><Cadre /></FournisseurAtelier>
}
