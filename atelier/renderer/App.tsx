import { FournisseurAtelier, useAtelier } from './contexte'
import { etapesPour } from './etapes'
import { EcranAccueil } from './EcranAccueil'
import { EcranExport } from './EcranExport'
import { EcranRelecture } from './EcranRelecture'
import { EcranTranscription } from './EcranTranscription'
import { EcranVoix } from './EcranVoix'
import type { ApiAtelier } from './api'

/** L'écran Voix n'existe que pour un livre venu d'un EPUB ; sinon un message neutre et le retour à l'accueil. */
export function PageVoix() {
  const { projet, aller } = useAtelier()
  if (projet?.kind === 'epub') return <EcranVoix />
  return (
    <div style={{ padding: '1.5rem', fontSize: 18 }}>
      <p>L’écran Voix concerne les livres venant d’un EPUB. Ouvrez un EPUB depuis l’accueil pour fabriquer sa voix.</p>
      <button type="button" className="plai-btn" style={{ marginTop: 12 }} onClick={() => aller('accueil')}>Retour à l’accueil</button>
    </div>
  )
}

export function Cadre() {
  const { page, aller, projet, fabrication } = useAtelier()
  return (
    <>
      <header className="plai-nav" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '8px 24px', flexWrap: 'wrap' }}>
        <img src="./plai-logo.jpg" alt="PLAI" style={{ height: 32, width: 'auto' }} />
        <strong style={{ fontFamily: "'DM Serif Display', serif", fontSize: 20 }}>LivrActif — Atelier</strong>
        <nav aria-label="Étapes" aria-describedby={fabrication ? 'cadre-fabrication' : undefined} style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          {etapesPour(projet?.kind).map((e) => (
            <button key={e.page} type="button" className={page === e.page ? 'plai-btn' : 'plai-btn-ghost'} aria-current={page === e.page ? 'page' : undefined} disabled={fabrication || (e.page !== 'accueil' && !projet)} onClick={() => aller(e.page)}>
              {e.nom}
            </button>
          ))}
        </nav>
        {fabrication && <p id="cadre-fabrication" role="status" style={{ flexBasis: '100%', fontSize: 16, margin: 0 }}>Fabrication de la voix en cours : les étapes sont verrouillées. Arrêtez la fabrication (bouton « Arrêter » de l’écran Voix) pour changer d’écran.</p>}
      </header>
      <main>{page === 'accueil' && <EcranAccueil />}
        {page === 'transcription' && <EcranTranscription />}
        {page === 'relecture' && <EcranRelecture />}
        {page === 'voix' && <PageVoix />}
        {page === 'export' && <EcranExport />}</main>
    </>
  )
}

export function App({ api = window.atelier }: { api?: ApiAtelier }) {
  return <FournisseurAtelier api={api}><Cadre /></FournisseurAtelier>
}
