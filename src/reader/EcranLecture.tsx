import { useEffect, useMemo, useState } from 'react'
import { aplatirPhrases, compterARelire, type Livre } from '../core/format'
import type { Bibliotheque } from './bibliotheque'
import { BarreAudio } from './BarreAudio'
import { useContexte } from './contexte'
import { PanneauReglages } from './PanneauReglages'
import { TexteChapitre } from './TexteChapitre'
import { useLecteur } from './useLecteur'

export function EcranLecture({ livreId, onRetour }: { livreId: string; onRetour(): void }) {
  const { bib } = useContexte()
  const [charge, setCharge] = useState<{ livre: Livre; position: string | null } | 'absent' | null>(null)

  useEffect(() => {
    let annule = false
    void (async () => {
      const [livre, position] = await Promise.all([bib.livre(livreId), bib.position(livreId)])
      if (!annule) setCharge(livre ? { livre, position } : 'absent')
    })()
    return () => {
      annule = true
    }
  }, [bib, livreId])

  if (charge === null) return <p style={{ padding: '1.5rem' }}>Ouverture du livre…</p>
  if (charge === 'absent') {
    return (
      <section className="plai-container" style={{ padding: '1.5rem' }}>
        <p role="alert" className="plai-error">Ce livre est introuvable sur cet appareil. Il a peut-être été supprimé.</p>
        <button className="plai-btn-ghost" type="button" onClick={onRetour} style={{ marginTop: 12 }}>Retour à mes livres</button>
      </section>
    )
  }
  return <Lecture livre={charge.livre} position={charge.position} bib={bib} onRetour={onRetour} />
}

function Lecture({ livre, position, bib, onRetour }: { livre: Livre; position: string | null; bib: Bibliotheque; onRetour(): void }) {
  const phrases = useMemo(() => aplatirPhrases(livre), [livre])
  const indexInitial = Math.max(0, phrases.findIndex((p) => p.id === position))
  const l = useLecteur(livre, bib, indexInitial)
  const { reglages, changerReglages } = useContexte()
  const [reglagesOuverts, setReglagesOuverts] = useState(false)
  const [bandeauVu, setBandeauVu] = useState(false)

  const chapitre = phrases[l.phraseCourante]?.chapitre ?? 0
  const duChapitre = useMemo(() => phrases.filter((p) => p.chapitre === chapitre), [phrases, chapitre])
  const nbARelire = compterARelire(livre)

  function retour() {
    l.pause()
    onRetour()
  }

  return (
    <div
      style={{
        background: 'var(--lecture-fond)',
        color: 'var(--lecture-texte)',
        fontFamily: 'var(--lecture-police)',
        fontSize: 'var(--lecture-taille)',
        lineHeight: 'var(--lecture-interligne)',
        minHeight: 'calc(100vh - 52px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ padding: '0.75rem 1rem', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="plai-btn-ghost" type="button" onClick={retour} style={{ background: 'var(--surface)' }}>Retour à mes livres</button>
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: '1.2rem', lineHeight: 1.3 }}>{livre.titre}</h2>
      </div>

      {nbARelire > 0 && !bandeauVu && (
        <div role="status" style={{ margin: '0 1rem', padding: '0.75rem 1rem', background: '#ffedd5', color: '#7c2d12', borderRadius: 8, fontSize: 16 }}>
          <p>
            {nbARelire > 1 ? `${nbARelire} phrases n’ont pas été relues` : '1 phrase n’a pas été relue'} : leur texte peut contenir des erreurs.
          </p>
          <button className="plai-btn-ghost" type="button" onClick={() => setBandeauVu(true)} style={{ marginTop: 8 }}>J’ai compris</button>
        </div>
      )}

      {l.etat === 'erreur' && l.message && (
        <p role="alert" className="plai-error" style={{ margin: '0.75rem 1rem' }}>{l.message}</p>
      )}

      <article style={{ flex: 1, padding: '0.5rem 1rem 2rem', maxWidth: 760, width: '100%', marginInline: 'auto' }} aria-label={livre.chapitres[chapitre]?.titre}>
        <TexteChapitre phrases={duChapitre} courante={l.phraseCourante} onToucher={l.lire} />
      </article>

      <BarreAudio
        etat={l.etat}
        vitesse={l.vitesse}
        onLecture={() => l.lire(l.phraseCourante)}
        onPause={l.pause}
        onPrecedente={l.precedente}
        onSuivante={l.suivante}
        onVitesse={l.fixerVitesse}
        onReglages={() => setReglagesOuverts(true)}
      />
      {reglagesOuverts && (
        <PanneauReglages reglages={reglages} onChange={changerReglages} onFermer={() => setReglagesOuverts(false)} />
      )}
    </div>
  )
}
