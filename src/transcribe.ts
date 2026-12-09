import { EventStreamCodec } from '@smithy/eventstream-codec'
import { fromUtf8, toUtf8 } from '@smithy/util-utf8'

// A live Amazon Transcribe stream, straight from the browser over a WebSocket.
// The URL comes signed from our server (/api/listen-url); the audio never touches our server.

export interface Segment {
  id: string
  text: string
  final: boolean
  lang?: string
}

const codec = new EventStreamCodec(toUtf8, fromUtf8)
const header = (value: string) => ({ type: 'string' as const, value })
const audioEvent = (pcm: Uint8Array): Uint8Array<ArrayBuffer> =>
  codec.encode({
    headers: { ':message-type': header('event'), ':event-type': header('AudioEvent'), ':content-type': header('application/octet-stream') },
    body: pcm,
  }) as Uint8Array<ArrayBuffer>

export interface Stream {
  send(frame: ArrayBuffer): void
  /** Flush the last words, then close. */
  end(): void
  close(): void
}

export function openStream(
  url: string,
  on: { segment: (s: Segment) => void; error: (message: string) => void; close: (clean: boolean) => void; open?: () => void },
): Stream {
  const ws = new WebSocket(url)
  ws.binaryType = 'arraybuffer'
  const queue: ArrayBuffer[] = []
  let ended = false
  ws.onopen = () => {
    on.open?.()
    for (const f of queue.splice(0)) ws.send(audioEvent(new Uint8Array(f)))
  }
  ws.onmessage = (m) => {
    const msg = codec.decode(new Uint8Array(m.data as ArrayBuffer))
    const body = JSON.parse(toUtf8(msg.body))
    if (msg.headers[':message-type']?.value !== 'event') {
      on.error(String(body.Message ?? body.message ?? 'Transcribe error'))
      return
    }
    for (const r of body.Transcript?.Results ?? []) {
      const text: string = r.Alternatives?.[0]?.Transcript ?? ''
      if (text) on.segment({ id: r.ResultId, text, final: !r.IsPartial, lang: r.LanguageCode })
    }
  }
  ws.onclose = (e) => on.close(ended || e.code === 1000)
  ws.onerror = () => {}
  return {
    send(frame) {
      if (ws.readyState === WebSocket.OPEN) ws.send(audioEvent(new Uint8Array(frame)))
      else if (ws.readyState === WebSocket.CONNECTING && queue.length < 50) queue.push(frame)
    },
    end() {
      ended = true
      if (ws.readyState === WebSocket.OPEN) ws.send(audioEvent(new Uint8Array(0))) // an empty event ends the stream
    },
    close() {
      ended = true
      ws.close()
    },
  }
}
