import { StrictMode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Enregistreur } from './Enregistreur'

const INDISPONIBLE = 'Le micro n’est pas disponible. Tu peux écrire ta note.'

class FauxRecorder {
  static dernier: FauxRecorder | undefined
  static echecDemarrage = false
  static echecConstruction = false
  static echecArret = false
  mimeType = 'audio/mp4'
  state: 'inactive' | 'recording' = 'inactive'
  donnees = 'son'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public flux: unknown) {
    if (FauxRecorder.echecConstruction) throw new Error('NotSupportedError')
    FauxRecorder.dernier = this
  }
  start() {
    if (FauxRecorder.echecDemarrage) throw new Error('NotSupportedError')
    this.state = 'recording'
  }
  // Comme le vrai : les événements arrivent après le retour de stop().
  stop() {
    if (FauxRecorder.echecArret) throw new Error('InvalidStateError')
    this.state = 'inactive'
    queueMicrotask(() => this.livrer())
  }
  livrer() {
    this.ondataavailable?.({ data: new Blob([this.donnees]) })
    this.onstop?.()
  }
}

const track = { stop: vi.fn() }
const flux = { getTracks: () => [track] }
const getUserMedia = vi.fn()

beforeEach(() => {
  track.stop.mockReset()
  getUserMedia.mockReset().mockResolvedValue(flux)
  FauxRecorder.dernier = undefined
  FauxRecorder.echecDemarrage = false
  FauxRecorder.echecConstruction = false
  FauxRecorder.echecArret = false
  visibilite('visible')
  vi.stubGlobal('MediaRecorder', FauxRecorder)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:${++n}`)
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function visibilite(valeur: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: valeur })
}
const changerVisibilite = (valeur: 'visible' | 'hidden') =>
  act(async () => {
    visibilite(valeur)
    document.dispatchEvent(new Event('visibilitychange'))
  })

const bouton = (nom: string) => screen.getByRole('button', { name: nom })
const appuyer = (nom: string) => act(async () => void fireEvent.click(bouton(nom)))

describe('Enregistreur', () => {
  it('ne demande pas le micro à l’affichage', () => {
    render(<Enregistreur onChange={vi.fn()} />)
    expect(bouton('Enregistrer ma voix')).toHaveAttribute('type', 'button')
    expect(screen.getByText('Ta voix reste sur cet appareil. 3 minutes au plus.')).toBeInTheDocument()
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('enregistre, arrête, rend le Blob et coupe le micro', async () => {
    const onChange = vi.fn()
    const avant = vi.fn()
    render(<Enregistreur onChange={onChange} avantEnregistrement={avant} />)
    await appuyer('Enregistrer ma voix')
    expect(avant).toHaveBeenCalledOnce()
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(track.stop).not.toHaveBeenCalled()
    await appuyer('Arrêter')
    expect(track.stop).toHaveBeenCalled()
    expect(onChange).toHaveBeenCalledOnce()
    const blob = onChange.mock.calls[0][0] as Blob
    expect(blob.type).toBe('audio/mp4')
    expect(blob.size).toBeGreaterThan(0)
  })

  it('fonctionne aussi en mode strict', async () => {
    const onChange = vi.fn()
    render(<StrictMode><Enregistreur onChange={onChange} /></StrictMode>)
    await appuyer('Enregistrer ma voix')
    await appuyer('Arrêter')
    expect(onChange).toHaveBeenCalledOnce()
  })

  it('affiche la durée et coupe tout seul à 180 s', async () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    render(<Enregistreur onChange={onChange} />)
    await appuyer('Enregistrer ma voix')
    await act(() => vi.advanceTimersByTimeAsync(65_000))
    expect(screen.getByRole('timer')).toHaveTextContent('1:05')
    await act(() => vi.advanceTimersByTimeAsync(114_000))
    expect(track.stop).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(track.stop).toHaveBeenCalled()
    expect(onChange).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('double appui pendant la demande : un seul micro ouvert', async () => {
    let accorder!: (f: unknown) => void
    getUserMedia.mockReturnValue(new Promise((r) => (accorder = r)))
    render(<Enregistreur onChange={vi.fn()} />)
    const b = bouton('Enregistrer ma voix')
    act(() => {
      b.click()
      b.click()
    })
    expect(getUserMedia).toHaveBeenCalledOnce()
    expect(b).toBeDisabled()
    await act(async () => accorder(flux))
    expect(bouton('Arrêter')).toBeInTheDocument()
  })

  it('micro refusé : message, onChange non appelé, nouvel essai possible', async () => {
    getUserMedia.mockRejectedValueOnce(new Error('NotAllowedError'))
    const onChange = vi.fn()
    render(<Enregistreur onChange={onChange} />)
    await appuyer('Enregistrer ma voix')
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
    expect(onChange).not.toHaveBeenCalled()
    await appuyer('Enregistrer ma voix')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(bouton('Arrêter')).toBeInTheDocument()
  })

  it('appareil sans accès au micro : message', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
    render(<Enregistreur onChange={vi.fn()} />)
    await appuyer('Enregistrer ma voix')
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
  })

  it('l’enregistreur ne démarre pas : micro coupé, message', async () => {
    FauxRecorder.echecDemarrage = true
    render(<Enregistreur onChange={vi.fn()} />)
    await appuyer('Enregistrer ma voix')
    expect(track.stop).toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
  })

  it('erreur pendant l’enregistrement : micro coupé, message, onChange non appelé', async () => {
    const onChange = vi.fn()
    render(<Enregistreur onChange={onChange} />)
    await appuyer('Enregistrer ma voix')
    await act(async () => {
      const r = FauxRecorder.dernier!
      r.state = 'inactive'
      r.onerror?.()
      r.livrer()
    })
    expect(track.stop).toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
    expect(onChange).not.toHaveBeenCalled()
    expect(bouton('Enregistrer ma voix')).toBeEnabled()
  })

  it('enregistrement vide : message, onChange non appelé', async () => {
    const onChange = vi.fn()
    render(<Enregistreur onChange={onChange} />)
    await appuyer('Enregistrer ma voix')
    FauxRecorder.dernier!.donnees = ''
    await appuyer('Arrêter')
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('démonté pendant l’enregistrement : micro coupé, onChange non appelé', async () => {
    const onChange = vi.fn()
    const { unmount } = render(<Enregistreur onChange={onChange} />)
    await appuyer('Enregistrer ma voix')
    await act(async () => unmount())
    expect(track.stop).toHaveBeenCalled()
    expect(FauxRecorder.dernier!.state).toBe('inactive')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('autorisation reçue après démontage : micro coupé aussitôt', async () => {
    let accorder!: (f: unknown) => void
    getUserMedia.mockReturnValue(new Promise((r) => (accorder = r)))
    const { unmount } = render(<Enregistreur onChange={vi.fn()} />)
    await appuyer('Enregistrer ma voix')
    unmount()
    await act(async () => accorder(flux))
    expect(track.stop).toHaveBeenCalled()
    expect(FauxRecorder.dernier).toBeUndefined()
  })

  it('voix prête : lecteur, retrait, et adresse libérée', () => {
    const onChange = vi.fn()
    const { container, rerender, unmount } = render(<Enregistreur voix={new Blob(['a'])} onChange={onChange} />)
    expect(container.querySelector('audio[controls]')).toHaveAttribute('src', 'blob:1')
    fireEvent.click(bouton('Retirer ma voix'))
    expect(onChange).toHaveBeenCalledWith(undefined)
    rerender(<Enregistreur voix={new Blob(['b'])} onChange={onChange} />)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
    expect(container.querySelector('audio')).toHaveAttribute('src', 'blob:2')
    unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:2')
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('Recommencer relance le micro et remplace la voix', async () => {
    const onChange = vi.fn()
    const { container } = render(<Enregistreur voix={new Blob(['a'])} onChange={onChange} />)
    await appuyer('Recommencer')
    expect(container.querySelector('audio')).not.toBeInTheDocument()
    await appuyer('Arrêter')
    expect(onChange).toHaveBeenCalledOnce()
    expect(track.stop).toHaveBeenCalled()
  })

  it('sans MediaRecorder : pas de bouton d’enregistrement, la voix existante reste écoutable', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    const { container, rerender } = render(<Enregistreur onChange={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<Enregistreur voix={new Blob(['a'])} onChange={vi.fn()} />)
    expect(container.querySelector('audio')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recommencer' })).not.toBeInTheDocument()
    expect(bouton('Retirer ma voix')).toBeInTheDocument()
  })

  it('page masquée pendant l’enregistrement : micro coupé, voix rendue', async () => {
    const onChange = vi.fn()
    render(<Enregistreur onChange={onChange} />)
    await appuyer('Enregistrer ma voix')
    await changerVisibilite('visible')
    expect(track.stop).not.toHaveBeenCalled()
    await changerVisibilite('hidden')
    expect(track.stop).toHaveBeenCalled()
    expect(onChange).toHaveBeenCalledOnce()
    expect(bouton('Enregistrer ma voix')).toBeEnabled()
  })

  it('page masquée quand l’autorisation arrive : micro coupé, retour au repos', async () => {
    let accorder!: (f: unknown) => void
    getUserMedia.mockReturnValue(new Promise((r) => (accorder = r)))
    const onEtat = vi.fn()
    render(<Enregistreur onChange={vi.fn()} onEtat={onEtat} />)
    await appuyer('Enregistrer ma voix')
    await changerVisibilite('hidden')
    await act(async () => accorder(flux))
    expect(track.stop).toHaveBeenCalled()
    expect(FauxRecorder.dernier).toBeUndefined()
    expect(bouton('Enregistrer ma voix')).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onEtat.mock.calls).toEqual([[true], [false]])
  })

  it('onEtat : occupé dès la demande, libre seulement après la remise de la voix', async () => {
    const journal: unknown[] = []
    render(<Enregistreur onChange={() => journal.push('voix')} onEtat={(o) => journal.push(o)} />)
    await appuyer('Enregistrer ma voix')
    expect(journal).toEqual([true])
    await appuyer('Arrêter')
    expect(journal).toEqual([true, 'voix', false])
  })

  it('onEtat : libre quand la tentative échoue', async () => {
    getUserMedia.mockRejectedValue(new Error('NotAllowedError'))
    const onEtat = vi.fn()
    render(<Enregistreur onChange={vi.fn()} onEtat={onEtat} />)
    await appuyer('Enregistrer ma voix')
    expect(onEtat.mock.calls).toEqual([[true], [false]])
  })

  it('onEtat : libre quand on démonte pendant la demande', async () => {
    getUserMedia.mockReturnValue(new Promise(() => {}))
    const onEtat = vi.fn()
    const { unmount } = render(<Enregistreur onChange={vi.fn()} onEtat={onEtat} />)
    await appuyer('Enregistrer ma voix')
    unmount()
    expect(onEtat.mock.calls).toEqual([[true], [false]])
  })

  it('stop() échoue : micro coupé, message, pas bloqué', async () => {
    const onEtat = vi.fn()
    render(<Enregistreur onChange={vi.fn()} onEtat={onEtat} />)
    await appuyer('Enregistrer ma voix')
    FauxRecorder.echecArret = true
    await appuyer('Arrêter')
    expect(track.stop).toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
    expect(bouton('Enregistrer ma voix')).toBeEnabled()
    expect(onEtat).toHaveBeenLastCalledWith(false)
  })

  it('stop() échoue au démontage : micro coupé', async () => {
    const { unmount } = render(<Enregistreur onChange={vi.fn()} />)
    await appuyer('Enregistrer ma voix')
    FauxRecorder.echecArret = true
    unmount()
    expect(track.stop).toHaveBeenCalled()
  })

  it('le constructeur échoue : micro coupé, message', async () => {
    FauxRecorder.echecConstruction = true
    render(<Enregistreur onChange={vi.fn()} />)
    await appuyer('Enregistrer ma voix')
    expect(track.stop).toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(INDISPONIBLE)
  })

  it('démonté entre « Arrêter » et l’événement stop : micro coupé, onChange non appelé', async () => {
    const onChange = vi.fn()
    const onEtat = vi.fn()
    const { unmount } = render(<Enregistreur onChange={onChange} onEtat={onEtat} />)
    await appuyer('Enregistrer ma voix')
    // Sans act asynchrone : l'événement « stop » n'est pas encore arrivé.
    fireEvent.click(bouton('Arrêter'))
    unmount()
    await act(async () => {})
    expect(track.stop).toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
    expect(onEtat).toHaveBeenLastCalledWith(false)
  })
})
