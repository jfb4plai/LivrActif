import type { DecodeurAudio } from '../../src/core/audio-clip'

/** Décode un mp3 avec Web Audio, rééchantillonné à 16 kHz (ce que demande Handy) et mixé en mono. */
export const decodeurNavigateur: DecodeurAudio = async (octets) => {
  const ctx = new AudioContext({ sampleRate: 16000 })
  try {
    const tampon = await ctx.decodeAudioData(octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength) as ArrayBuffer)
    const mono = new Float32Array(tampon.length)
    for (let c = 0; c < tampon.numberOfChannels; c++) {
      const canal = tampon.getChannelData(c)
      for (let i = 0; i < mono.length; i++) mono[i] += canal[i] / tampon.numberOfChannels
    }
    return { echantillons: mono, frequence: tampon.sampleRate }
  } finally {
    await ctx.close()
  }
}
