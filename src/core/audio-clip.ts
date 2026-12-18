// Découpe d'un clip dans un signal décodé et écriture en WAV 16 bits, pour Handy.
export interface Pcm {
  echantillons: Float32Array
  frequence: number
}
export type DecodeurAudio = (octets: Uint8Array) => Promise<Pcm>

export function extraireClip(pcm: Pcm, debut: number, fin: number): Pcm {
  const n = pcm.echantillons.length
  const a = Math.min(n, Math.max(0, Math.round(debut * pcm.frequence)))
  const b = Math.min(n, Math.max(0, Math.round(fin * pcm.frequence)))
  return { echantillons: b > a ? pcm.echantillons.slice(a, b) : new Float32Array(0), frequence: pcm.frequence }
}

export function enWav16(pcm: Pcm): Uint8Array {
  const n = pcm.echantillons.length
  const o = new Uint8Array(44 + 2 * n)
  const v = new DataView(o.buffer)
  const texte = (p: number, s: string) => [...s].forEach((c, i) => (o[p + i] = c.charCodeAt(0)))
  texte(0, 'RIFF')
  v.setUint32(4, 36 + 2 * n, true)
  texte(8, 'WAVE')
  texte(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, pcm.frequence, true)
  v.setUint32(28, pcm.frequence * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  texte(36, 'data')
  v.setUint32(40, 2 * n, true)
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, pcm.echantillons[i]))
    v.setInt16(44 + 2 * i, x < 0 ? Math.round(x * 32768) : Math.round(x * 32767), true)
  }
  return o
}
