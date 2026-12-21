import { useCallback, useEffect, useRef, useState } from 'react'
import { ErreurFormat } from '../core/format'
import type { Avancement, Reprise, ResumeLivre } from './bibliotheque'
import { ErreurStockage } from './bibliotheque'
import { Amorce } from './Amorce'
import { useContexte } from './contexte'
import { ECHEC_EXPORT, telechargerNotes, telechargerNotesAvecVoix } from './export-notes'
import { formaterDuree, formaterOctets } from './formats'
import { DemandeMotDePasse } from './DemandeMotDePasse'
import { ErreurImportAnnule, importerLivre } from './import-zip'
import { PanneauAideAppareil } from './PanneauAideAppareil'

// Fonds assez foncés pour garder l'initiale blanche lisible.
const COUVERTURES = ['#0f6e56', '#993c1d', '#534ab7', '#185fa5', '#72243e']

/** Couverture de remplacement : l'initiale du titre (les fichiers n'ont pas de couverture), toujours de la même couleur pour un livre. */
function Tuile({ titre }: { titre: string }) {
  const couleur = COUVERTURES[[...titre].reduce((n, c) => n + c.charCodeAt(0), 0) % COUVERTURES.length]
  return (
    <div
      aria-hidden="true"
      style={{ width: 64, height: 90, flexShrink: 0, borderRadius: 8, background: couleur, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'DM Serif Display', serif", fontSize: 32 }}
    >
      {titre.trim().charAt(0).toUpperCase()}
    </div>
  )
}

function Progression({ pourcent }: { pourcent: number }) {
  return (
    <div aria-hidden="true" style={{ height: 8, borderRadius: 4, background: 'var(--teal-bg)', margin: '8px 0 4px' }}>
      <div style={{ width: `${pourcent}%`, height: 8, borderRadius: 4, background: 'var(--teal)' }} />
    </div>
  )
}

export function EcranBibliotheque({ onOuvrir }: { onOuvrir(id: string): void }) {
  const { bib } = useContexte()
  const [livres, setLivres] = useState<ResumeLivre[] | null>(null)
  const [reprise, setReprise] = useState<Reprise | null>(null)
  const [importEnCours, setImportEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [aSupprimer, setASupprimer] = useState<{ livre: ResumeLivre; nbNotes: number; aUneVoix: boolean } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [aideOuverte, setAideOuverte] = useState(false)
  const [alerteExport, setAlerteExport] = useState<string>()
  const exportEnCours = useRef(false)
  const [preparation, setPreparation] = useState(false)
  const entree = useRef<HTMLInputElement>(null)
  const [demande, setDemande] = useState<{ essai: number; erreur?: string; repondre(mdp: string | null): void } | null>(null)

  const [avancements, setAvancements] = useState<Map<string, Avancement>>(new Map())
  const [options, setOptions] = useState<string>()

  const rafraichir = useCallback(async () => {
    setLivres(await bib.lister())
    setAvancements(await bib.avancements())
    setReprise(await bib.reprise())
  }, [bib])
  useEffect(() => {
    void rafraichir()
  }, [rafraichir])

  async function choisir(fichier: File | undefined) {
    if (!fichier) return
    setErreur(null)
    setMessage(null)
    setImportEnCours(true)
    try {
      await importerLivre(bib, fichier, (essai, erreur) => new Promise((repondre) => setDemande({ essai, erreur, repondre })))
      await rafraichir()
    } catch (e) {
      if (e instanceof ErreurImportAnnule) return
      setErreur(
        e instanceof ErreurFormat || e instanceof ErreurStockage
          ? e.message
          : 'Le livre n’a pas pu être importé. Réessaie, ou demande un nouveau fichier à ton enseignant.',
      )
    } finally {
      setDemande(null)
      setImportEnCours(false)
      if (entree.current) entree.current.value = ''
    }
  }

  async function demanderSuppression(livre: ResumeLivre) {
    const notes = (await bib.annotations(livre.id)).filter((a) => a.type === 'note')
    setAlerteExport(undefined)
    setASupprimer({ livre, nbNotes: notes.length, aUneVoix: notes.some((a) => a.voix) })
  }

  async function exporter(livre: ResumeLivre, avecVoix = false) {
    if (exportEnCours.current) return
    exportEnCours.current = true
    setPreparation(true)
    setMessage(null)
    setErreur(null)
    setAlerteExport(undefined)
    try {
      const l = await bib.livre(livre.id)
      if (!l) throw new Error('livre introuvable')
      const notes = await bib.annotations(livre.id)
      if (!notes.some((a) => a.type === 'note')) {
        setMessage('Aucune note à exporter pour ce livre.')
        return
      }
      const alerte = await (avecVoix ? telechargerNotesAvecVoix : telechargerNotes)(l, notes)
      if (alerte) setAlerteExport(alerte)
      else setMessage('Tes notes ont été enregistrées dans un fichier sur cet appareil.')
    } catch {
      setAlerteExport(ECHEC_EXPORT)
    } finally {
      exportEnCours.current = false
      setPreparation(false)
    }
  }

  async function supprimer(livre: ResumeLivre) {
    await bib.supprimer(livre.id)
    setASupprimer(null)
    await rafraichir()
  }

  return (
    <section className="plai-container" style={{ padding: '1.5rem' }} aria-labelledby="titre-bibliotheque">
      <Amorce />
      {reprise && (
        <section className="plai-card" style={{ margin: '0 0 1.25rem', borderRadius: 16 }} aria-labelledby="titre-reprise">
          <h2 id="titre-reprise" style={{ fontSize: 16, fontWeight: 500, color: 'var(--text2)', margin: '0 0 0.75rem' }}>Reprendre là où tu t’es arrêté</h2>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <Tuile titre={reprise.titre} />
            <div style={{ minWidth: 0 }}>
              <p style={{ fontFamily: "'DM Serif Display', serif", fontSize: 22, lineHeight: 1.25, margin: 0 }}>{reprise.titre}</p>
              <p style={{ margin: '2px 0 0', color: 'var(--text2)' }}>Chapitre {reprise.numeroChapitre} · {reprise.pourcent} %</p>
            </div>
          </div>
          <div style={{ marginBottom: '0.75rem' }}><Progression pourcent={reprise.pourcent} /></div>
          <button className="plai-btn" type="button" style={{ width: '100%', minHeight: 52, borderRadius: 12 }} aria-label={`Reprendre la lecture de ${reprise.titre}`} onClick={() => onOuvrir(reprise.id)}>
            Reprendre la lecture
          </button>
        </section>
      )}
      <h2 id="titre-bibliotheque" style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28 }}>Mes livres</h2>
      {livres !== null && livres.length === 0 && (
        <p className="plai-empty" style={{ margin: '0.75rem 0' }}>
          Tu n’as pas encore de livre. Ton enseignant te remet un fichier .zip : ajoute-le ici pour commencer à lire et à écouter.
        </p>
      )}

      <ul style={{ listStyle: 'none' }}>
        {(livres ?? []).map((l) => {
          const av = avancements.get(l.id)
          const notes = av?.nbNotes ? ` · ${av.nbNotes} ${av.nbNotes > 1 ? 'notes' : 'note'}` : ''
          return (
            <li key={l.id} className="plai-card" style={{ marginTop: 12, borderRadius: 16 }}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <Tuile titre={l.titre} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 22, lineHeight: 1.25 }}>{l.titre}</h3>
                  {l.auteur && <p style={{ color: 'var(--text2)' }}>{l.auteur}</p>}
                  <Progression pourcent={av?.lu?.pourcent ?? 0} />
                  <p>{av?.lu ? `Chapitre ${av.lu.numeroChapitre} · ${av.lu.pourcent} %` : 'Pas encore commencé'}{notes}</p>
                  <p style={{ color: 'var(--text2)' }}>
                    {formaterDuree(l.dureeSecondes)} d’écoute, {formaterOctets(l.octets)} sur cet appareil
                  </p>
                </div>
              </div>
              {l.nbARelire > 0 && (
                <p style={{ color: '#9a3412', marginTop: 8 }}>
                  {l.nbARelire} {l.nbARelire > 1 ? 'phrases à relire' : 'phrase à relire'} : le texte de ce livre n’a pas été entièrement vérifié.
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <button className="plai-btn" type="button" style={{ flex: 1, minHeight: 48, borderRadius: 12 }} aria-label={`Ouvrir ${l.titre}`} onClick={() => onOuvrir(l.id)}>Ouvrir</button>
                <button className="plai-btn-ghost" type="button" style={{ minHeight: 48, borderRadius: 12 }} aria-label={`Options de ${l.titre}`} aria-expanded={options === l.id} onClick={() => setOptions(options === l.id ? undefined : l.id)}>Options</button>
                {options === l.id && (
                  <button className="plai-btn-ghost" type="button" style={{ minHeight: 48, borderRadius: 12 }} aria-label={`Supprimer ${l.titre}`} onClick={() => void demanderSuppression(l)}>Supprimer</button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {aSupprimer && (
        <div role="alertdialog" aria-labelledby="titre-suppression" className="plai-card" style={{ marginTop: 16, borderColor: '#f97316' }}>
          <h3 id="titre-suppression" style={{ fontSize: 20 }}>Supprimer « {aSupprimer.livre.titre} » ?</h3>
          <p style={{ margin: '8px 0' }}>
            Le livre, tes surlignages et tes notes seront perdus.
            {aSupprimer.nbNotes > 0 && ` Tu as ${aSupprimer.nbNotes} ${aSupprimer.nbNotes > 1 ? 'notes' : 'note'} dans ce livre.`}
          </p>
          <p style={{ color: 'var(--text2)' }}>Tu peux d’abord enregistrer tes notes dans un document Word.</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button className="plai-btn-ghost" type="button" onClick={() => void exporter(aSupprimer.livre)}>Exporter mes notes</button>
            {aSupprimer.aUneVoix && (
              <button className="plai-btn-ghost" type="button" onClick={() => void exporter(aSupprimer.livre, true)}>Exporter avec ma voix (page web)</button>
            )}
            <button className="plai-btn" type="button" disabled={preparation} onClick={() => void supprimer(aSupprimer.livre)}>Supprimer définitivement</button>
            <button className="plai-btn-ghost" type="button" disabled={preparation} onClick={() => setASupprimer(null)}>Annuler</button>
          </div>
          {aSupprimer.aUneVoix && <p style={{ color: 'var(--text2)', marginTop: 8 }}>Le document Word ne contient pas ta voix : la page web, si.</p>}
          <p style={{ color: 'var(--text2)', marginTop: 8 }}>Tu choisis à qui donner ces fichiers.</p>
          {alerteExport && <p role="alert" className="plai-error" style={{ marginTop: 8 }}>{alerteExport}</p>}
        </div>
      )}
      <div className="plai-card" style={{ margin: '1rem 0', borderStyle: 'dashed', borderWidth: 2, borderRadius: 16 }}>
        <button className="plai-btn" type="button" disabled={importEnCours} onClick={() => entree.current?.click()}>
          Ajouter un livre
        </button>
        <input
          ref={entree}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          aria-label="Fichier du livre (.zip)"
          tabIndex={-1}
          onChange={(e) => void choisir(e.target.files?.[0])}
        />
        <p style={{ marginTop: 8, color: 'var(--text2)' }}>
          Choisis le fichier .zip que ton enseignant t’a remis. Le livre reste sur cet appareil : rien n’est envoyé sur Internet.
        </p>
        {demande && (
          <DemandeMotDePasse essai={demande.essai} erreur={demande.erreur} onValider={(m) => demande.repondre(m)} onAnnuler={() => demande.repondre(null)} />
        )}
        {importEnCours && !demande && (
          <div role="status" style={{ marginTop: 12 }}>
            <p>Ajout du livre en cours. Ne ferme pas cette page.</p>
            <progress aria-label="Ajout du livre en cours" style={{ width: '100%' }} />
          </div>
        )}
        {erreur && (
          <p role="alert" className="plai-error" style={{ marginTop: 12 }}>{erreur}</p>
        )}
        {message && <p role="status" style={{ marginTop: 12 }}>{message}</p>}
      </div>

      <div style={{ margin: '0 0 1rem' }}>
        <button className="plai-btn-ghost" type="button" onClick={() => setAideOuverte(true)}>Aide de l’appareil</button>
        <p style={{ marginTop: 4, color: 'var(--text2)' }}>Lecteur d’écran, texte plus grand, raccourcis : comment régler ton téléphone ou ton ordinateur.</p>
      </div>

      {aideOuverte && <PanneauAideAppareil onFermer={() => setAideOuverte(false)} />}
    </section>
  )
}
