// Turns microphone audio into what Amazon Transcribe expects: 16 kHz, 16-bit, mono PCM,
// posted in 100 ms frames. Runs on the audio thread; resamples from whatever rate the device uses.
class Pcm16k extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ratio = sampleRate / 16000
    this.pos = 0
    this.out = new Int16Array(1600)
    this.n = 0
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (!ch) return true
    // Linear interpolation between neighbouring input samples.
    while (this.pos < ch.length - 1) {
      const i = Math.floor(this.pos)
      const f = this.pos - i
      const s = Math.max(-1, Math.min(1, ch[i] * (1 - f) + ch[i + 1] * f))
      this.out[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff
      if (this.n === this.out.length) {
        this.port.postMessage(this.out.buffer, [this.out.buffer])
        this.out = new Int16Array(1600)
        this.n = 0
      }
      this.pos += this.ratio
    }
    this.pos -= ch.length
    return true
  }
}
registerProcessor('pcm-16k', Pcm16k)
