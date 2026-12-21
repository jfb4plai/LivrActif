import { useEffect, useRef, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'

/** Une nouvelle version attend que l'élève la demande : rien ne se recharge sous ses doigts. */
export function MiseAJour() {
  const [prete, setPrete] = useState(false)
  const [fenetreOuverte, setFenetreOuverte] = useState(false)
  const activer = useRef<(recharger?: boolean) => Promise<void>>()

  useEffect(() => {
    let minuterie: number | undefined
    let surRetour: (() => void) | undefined
    activer.current = registerSW({
      onNeedRefresh: () => setPrete(true),
      // Le navigateur ne cherche qu'à l'ouverture de la page : on cherche aussi au retour et toutes les heures.
      onRegisteredSW(_url, reg) {
        if (!reg) return
        const chercher = () => void reg.update().catch(() => undefined)
        minuterie = window.setInterval(chercher, 60 * 60 * 1000)
        surRetour = () => {
          if (document.visibilityState === 'visible') chercher()
        }
        document.addEventListener('visibilitychange', surRetour)
      },
    })
    return () => {
      window.clearInterval(minuterie)
      if (surRetour) document.removeEventListener('visibilitychange', surRetour)
    }
  }, [])

  function mettreAJour() {
    // Une fenêtre ouverte peut contenir une note ou un enregistrement pas encore sauvés.
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) {
      setFenetreOuverte(true)
      return
    }
    void activer.current?.(true)
    // Page pas encore contrôlée par le service worker : aucun rechargement automatique, on le fait.
    window.setTimeout(() => window.location.reload(), 1500)
  }

  if (!prete) return null
  return (
    <div role="alert" className="plai-banner" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
      <span>Une nouvelle version de LivrActif est prête. Tes livres et tes notes restent sur cet appareil.</span>
      <button className="plai-btn" type="button" style={{ minHeight: 44 }} onClick={mettreAJour}>Mettre à jour</button>
      <button className="plai-btn-ghost" type="button" style={{ minHeight: 44 }} onClick={() => setPrete(false)}>Plus tard</button>
      {fenetreOuverte && <span>Ferme d’abord la fenêtre ouverte.</span>}
    </div>
  )
}
