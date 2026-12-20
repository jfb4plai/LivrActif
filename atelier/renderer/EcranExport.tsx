import { useMemo, useState } from 'react'
import { dossierSynchronise } from '../../src/core/dossier-synchronise'
import { useAtelier } from './contexte'
import { decompte } from './etat-relecture'
import { exporterLivre, nomDeFichier } from './exporter'

const MIN_MOT_DE_PASSE = 8
const nombre = (n: number) => n.toLocaleString('fr-FR')

export function EcranExport() {
  const { api, projet: projetCourant } = useAtelier()
  const projet = projetCourant?.kind === 'daisy-audio' ? projetCourant : null
  const [code, setCode] = useState('')
  const [mdp, setMdp] = useState('')
  const [mdp2, setMdp2] = useState('')
  const [droits, setDroits] = useState(false)
  const [progression, setProgression] = useState<{ faits: number; total: number } | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [synchro, setSynchro] = useState<{ service: string; sortie: string } | null>(null)
  const [enregistre, setEnregistre] = useState<string | null>(null)

  const d = useMemo(() => (projet ? decompte(projet) : null), [projet])
  if (projetCourant?.kind === 'epub') return <p className="plai-empty" style={{ padding: '1.5rem' }}>Cet écran n’est pas encore disponible pour un livre EPUB.</p>
  if (!projet || !d) return <p className="plai-empty" style={{ padding: '1.5rem' }}>Ouvrez d’abord un livre depuis l’accueil.</p>

  const protege = projet.livre.source.type === 'daisy-audio'
  const codePropre = code.trim()
  const total = d.priorite + d.non_relues + d.relues
  const nonRelues = d.priorite + d.non_relues
  const mdpTropCourt = mdp !== '' && mdp.length < MIN_MOT_DE_PASSE
  const mdpDifferent = mdp2 !== '' && mdp !== mdp2
  const pret = !enCours && (!protege || (codePropre !== '' && mdp.length >= MIN_MOT_DE_PASSE && mdp === mdp2 && droits))
  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const

  async function exporter() {
    if (!projet) return
    setErreur(null)
    setMessage(null)
    setEnregistre(null)
    setSynchro(null)
    const sortie = await api.choisirSortie(nomDeFichier(projet.livre.titre, codePropre))
    if (!sortie) return
    const service = dossierSynchronise(sortie)
    if (service) {
      // Rien n'est écrit tant que l'enseignant n'a pas décidé : un fichier de bibliothèque ne doit pas partir vers un nuage par mégarde.
      setSynchro({ service, sortie })
      return
    }
    await ecrire(sortie)
  }

  async function ecrire(sortie: string) {
    if (!projet) return
    setSynchro(null)
    setEnCours(true)
    setProgression({ faits: 0, total: projet.daisy.fichiers.length })
    try {
      const blob = await exporterLivre({
        projet,
        lireAudio: (nom) => api.lireFichier(`${projet.dossierSource}/${nom}`),
        ...(codePropre ? { destinataire: codePropre } : {}),
        ...(mdp ? { motDePasse: mdp } : {}),
        progression: (faits, total) => setProgression({ faits, total }),
      })
      await api.ecrireFichier(sortie, new Uint8Array(await blob.arrayBuffer()))
      setMessage(`Livre enregistré : ${sortie}`)
      setEnregistre(sortie)
      setMdp('')
      setMdp2('')
      setDroits(false)
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEnCours(false)
      setProgression(null)
    }
  }

  return (
    <section className="plai-container" style={{ padding: '1.5rem', maxWidth: 760 }}>
      <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28 }}>Exporter {projet.livre.titre}</h2>

      <div className="plai-card" style={{ margin: '1rem 0' }}>
        <p role="status">
          {nombre(total)} phrases transcrites, {nombre(d.relues)} relues, {nombre(nonRelues)} non relues (dont {nombre(d.priorite)} à relire en priorité).{' '}
          {nonRelues === 0 ? 'Toutes les phrases sont relues.' : 'Les élèves verront un avertissement à l’ouverture.'}
        </p>
      </div>

      <div className="plai-card" style={{ margin: '1rem 0' }}>
        <label htmlFor="export-code" className="plai-label">Code de l'élève</label>
        <input id="export-code" className="plai-input" value={code} placeholder="ex. : E07" aria-describedby="export-code-aide" onChange={(e) => setCode(e.target.value)} />
        <p id="export-code-aide" style={aide}>Un code, jamais un nom. Il sert à retrouver à qui le fichier est destiné.</p>

        <label htmlFor="export-mdp" className="plai-label" style={{ marginTop: 12, display: 'block' }}>Mot de passe</label>
        <input id="export-mdp" type="password" autoComplete="new-password" className="plai-input" value={mdp} placeholder="ex. : au moins 8 caractères" aria-describedby="export-mdp-aide" onChange={(e) => setMdp(e.target.value)} />
        <p id="export-mdp-aide" style={aide}>À transmettre à l’élève ou à sa famille par un autre canal que le fichier.</p>
        {mdpTropCourt && <p role="alert" className="plai-error">Le mot de passe doit faire au moins {MIN_MOT_DE_PASSE} caractères.</p>}

        <label htmlFor="export-mdp2" className="plai-label" style={{ marginTop: 12, display: 'block' }}>Mot de passe (encore une fois)</label>
        <input id="export-mdp2" type="password" autoComplete="new-password" className="plai-input" value={mdp2} placeholder="ex. : le même mot de passe" aria-describedby="export-mdp2-aide" onChange={(e) => setMdp2(e.target.value)} />
        <p id="export-mdp2-aide" style={aide}>Pour éviter une faute de frappe : sans le bon mot de passe, l’élève ne pourra pas ouvrir le livre.</p>
        {mdpDifferent && <p role="alert" className="plai-error">Les deux mots de passe ne sont pas identiques.</p>}

        <p style={{ ...aide, marginTop: 12 }}>
          Le mot de passe protège le fichier pendant son transfert. Une fois le livre ajouté dans LivrActif, il se lit sur l’appareil de l’élève sans mot de passe : la protection ne s’applique pas à la copie importée.
        </p>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12 }}>
          <input type="checkbox" checked={droits} onChange={(e) => setDroits(e.target.checked)} style={{ marginTop: 6 }} />
          <span>Je confirme que cet élève remplit la condition d’accès de la bibliothèque (trouble de la lecture reconnu). L’application n’enregistre aucun diagnostic.</span>
        </label>
        <p style={aide}>À cocher par la personne qui a accès au diagnostic de l’élève.</p>

        <button type="button" className="plai-btn" style={{ marginTop: 16 }} disabled={!pret} onClick={() => void exporter()}>Exporter</button>
      </div>

      {progression && (
        <div className="plai-card" role="status">
          <p>Fichier audio {progression.faits} sur {progression.total}</p>
          <progress aria-label="Avancement de l’export" style={{ width: '100%' }} value={progression.faits} max={progression.total} />
        </div>
      )}
      {synchro && (
        <div role="alert" className="plai-card">
          <p><strong>Ce dossier est synchronisé par {synchro.service}.</strong> Le fichier serait copié sur Internet : or un livre de bibliothèque ne doit pas quitter votre ordinateur, et rien n’est envoyé sur Internet par l’atelier lui-même. Le fichier est protégé par le mot de passe, mais il vaut mieux l’enregistrer ailleurs, par exemple dans « LivrActif-exports » ou sur une clé USB.</p>
          <p style={aide}>{synchro.sortie}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="plai-btn" onClick={() => void exporter()}>Choisir un autre dossier</button>
            <button type="button" className="plai-btn-ghost" onClick={() => void ecrire(synchro.sortie)}>Enregistrer quand même</button>
          </div>
        </div>
      )}
      {message && (
        <div role="status" className="plai-success">
          <p>{message}</p>
          {enregistre && <button type="button" className="plai-btn-ghost" onClick={() => void api.ouvrirDossier(enregistre)}>Ouvrir le dossier</button>}
          <p style={aide}>Notez le mot de passe ailleurs que dans ce dossier : sans lui, le fichier ne s’ouvre pas.</p>
        </div>
      )}
      {erreur && <p role="alert" className="plai-error">{erreur}</p>}
    </section>
  )
}
