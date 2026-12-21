import { useEffect, useState } from 'react'

/** Lecteur d'un enregistrement de l'élève ; l'adresse temporaire est libérée avec lui. */
export function VoixAudio({ voix }: { voix: Blob }) {
  const [adresse, setAdresse] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(voix)
    setAdresse(url)
    return () => {
      URL.revokeObjectURL(url)
      setAdresse(undefined)
    }
  }, [voix])
  return <audio controls src={adresse} aria-label="Ma voix" style={{ width: '100%' }} />
}
