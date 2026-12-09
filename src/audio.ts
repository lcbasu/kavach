// Audio sources for the listener. Each one produces 100 ms frames of 16 kHz PCM.

export type FrameSink = (frame: ArrayBuffer) => void

export interface Source {
  stop(): void
}

/** The device microphone, hearing the call on speakerphone. */
export async function micSource(onFrame: FrameSink): Promise<Source> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // Echo cancellation also keeps Kavach's own spoken warning out of the captions.
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const ctx = new AudioContext()
  await ctx.audioWorklet.addModule('/pcm-worklet.js')
  const src = ctx.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(ctx, 'pcm-16k')
  node.port.onmessage = (e) => onFrame(e.data as ArrayBuffer)
  src.connect(node)
  // The node must reach the destination to keep running in some browsers; it outputs silence.
  const mute = ctx.createGain()
  mute.gain.value = 0
  node.connect(mute).connect(ctx.destination)
  return {
    stop() {
      stream.getTracks().forEach((t) => t.stop())
      node.port.onmessage = null
      void ctx.close()
    },
  }
}

/** Decode any audio file the browser can play into 16 kHz mono PCM. */
export async function decodeTo16k(data: ArrayBuffer): Promise<Int16Array> {
  const tmp = new AudioContext()
  const decoded = await tmp.decodeAudioData(data.slice(0))
  void tmp.close()
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000)
  const s = off.createBufferSource()
  s.buffer = decoded
  s.connect(off.destination)
  s.start()
  const f = (await off.startRendering()).getChannelData(0)
  const out = new Int16Array(f.length)
  for (let i = 0; i < f.length; i++) {
    const v = Math.max(-1, Math.min(1, f[i]))
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  return out
}

/** Feed decoded PCM as if it were live: one 100 ms frame every 100 ms / speed. */
export function pcmSource(pcm: Int16Array, onFrame: FrameSink, opts: { speed?: number; onEnd?: () => void } = {}): Source {
  let i = 0
  let stopped = false
  const step = 1600
  const t0 = performance.now()
  const tick = () => {
    if (stopped) return
    // Catch up to wall-clock time, so a busy tab doesn't fall behind the audio being played.
    const due = Math.floor(((performance.now() - t0) / 100) * (opts.speed ?? 1)) + 1
    while (i / step < due && i < pcm.length) {
      onFrame(pcm.slice(i, i + step).buffer)
      i += step
    }
    if (i >= pcm.length) {
      stopped = true
      opts.onEnd?.()
      return
    }
    setTimeout(tick, 50)
  }
  tick()
  return { stop: () => { stopped = true } }
}
