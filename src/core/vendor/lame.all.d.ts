export interface Mp3EncoderLame {
  encodeBuffer(pcm: Int16Array): Int8Array
  flush(): Int8Array
}
declare const lamejs: { Mp3Encoder: new (canaux: number, frequence: number, kbps: number) => Mp3EncoderLame }
export default lamejs
