import { FournisseurAtelier, useAtelier, type Page } from './contexte'
import { EcranAccueil } from './EcranAccueil'
import { EcranExport } from './EcranExport'
import { EcranRelecture } from './EcranRelecture'
import { EcranTranscription } from './EcranTranscription'
import type { ApiAtelier } from './api'

const ETAPES: { page: Page; nom: string }[] = [
  { page: 'accueil', nom: 'Accueil' },
  { page: 'transcription', nom: 'Transcrire' },
  { page: 'relecture', nom: 'Relire' },
  { page: 'export', nom: 'Exporter' },
]

function Cadre() {
  const { page, aller, projet } = useAtelier()
  return (
    <>
      <header className="plai-nav" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '8px 24px', flexWrap: 'wrap' }}>
        <img src="./plai-logo.jpg" alt="PLAI" style={{ height: 32, width: 'auto' }} />
        <strong style={{ fontFamily: "'DM Serif Display', serif", fontSize: 20 }}>LivrActif — Atelier</strong>
        <nav aria-label="Étapes" style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          {ETAPES.map((e) => (
            <button key={e.page} type="button" className={page === e.page ? 'plai-btn' : 'plai-btn-ghost'} aria-current={page === e.page ? 'page' : undefined} disabled={e.page !== 'accueil' && !projet} onClick={() => aller(e.page)}>
              {e.nom}
            </button>
          ))}
        </nav>
      </header>
      <main>{page === 'accueil' && <EcranAccueil />}
        {page === 'transcription' && <EcranTranscription />}
        {page === 'relecture' && <EcranRelecture />}
        {page === 'export' && <EcranExport />}</main>
    </>
  )
}

export function App({ api = window.atelier }: { api?: ApiAtelier }) {
  return <FournisseurAtelier api={api}><Cadre /></FournisseurAtelier>
}
