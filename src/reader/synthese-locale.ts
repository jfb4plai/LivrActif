// Lecture d'une note par la voix de synthèse de l'appareil. Seules les voix locales sont utilisées : le texte ne sort pas de l'appareil.
import { useEffect, useState } from 'react'

/** Certains navigateurs Android écrivent « fr_FR ». */
const langue = (l: string) => l.replace('_', '-')

/** Voix française installée sur l'appareil : fr-BE de préférence, puis fr-FR. */
export function voixLocale(voix: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const francaises = voix.filter((v) => v.localService === true && langue(v.lang).toLowerCase().startsWith('fr'))
  const en = (code: string) => francaises.find((v) => langue(v.lang).toLowerCase() === code)
  return en('fr-be') ?? en('fr-fr') ?? francaises[0]
}

const choisir = () => (globalThis.speechSynthesis ? voixLocale(speechSynthesis.getVoices()) : undefined)

/** Les voix arrivent parfois après l'affichage : suit l'événement « voiceschanged ». */
export function useVoixLocale(): SpeechSynthesisVoice | undefined {
  const [voix, setVoix] = useState(choisir)
  useEffect(() => {
    const moteur = globalThis.speechSynthesis
    if (!moteur) return
    const maj = () => setVoix(choisir())
    maj()
    moteur.addEventListener('voiceschanged', maj)
    return () => moteur.removeEventListener('voiceschanged', maj)
  }, [])
  return voix
}

export function dire(texte: string, voix: SpeechSynthesisVoice): void {
  speechSynthesis.cancel()
  const enonce = new SpeechSynthesisUtterance(texte)
  enonce.voice = voix
  enonce.lang = langue(voix.lang)
  speechSynthesis.speak(enonce)
}

export function taire(): void {
  globalThis.speechSynthesis?.cancel()
}
