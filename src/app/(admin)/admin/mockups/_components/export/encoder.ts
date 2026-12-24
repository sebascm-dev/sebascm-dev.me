// Compresses pictures and sound with the codecs of the browser.

import { bitrateFor, type Packet, type PictureFormat, type SoundFormat } from '@/lib/video'

/** The browser has nothing to make a file like this one with. */
export class NoCodec extends Error {}

/** Pictures that may be waiting for their turn to be compressed. */
const QUEUE = 4

const packetOf = (chunk: EncodedVideoChunk | EncodedAudioChunk): Packet => {
  const data = new Uint8Array(chunk.byteLength)
  chunk.copyTo(data)
  return { data, time: chunk.timestamp, duration: chunk.duration ?? 0, key: chunk.type === 'key' }
}

const bytesOf = (source: AllowSharedBufferSource): Uint8Array => (ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : new Uint8Array(source)).slice()

export type PictureEncoder = {
  /** Takes a picture, and closes it. @param key Whether it has to stand on its own. */
  add: (frame: VideoFrame, key: boolean) => Promise<void>
  /** Waits for the last ones, and tells what they are like. */
  finish: () => Promise<PictureFormat>
  close: () => void
}

/**
 * @param codecs Names of the codec, from the best way of using it on.
 * @param take Gets each picture once it is compressed, in order.
 */
export async function openPictureEncoder(codecs: string[], { width, height, fps }: { width: number; height: number; fps: number }, take: (packet: Packet) => void): Promise<PictureEncoder> {
  if (typeof VideoEncoder === 'undefined') throw new NoCodec()
  // Those of a graphics card start blurred, and tell colours in a way that not every player understands.
  const configs = (['prefer-software', 'no-preference'] as const).flatMap((hardwareAcceleration) =>
    codecs.map(
      (codec): VideoEncoderConfig => ({
        codec,
        width,
        height,
        framerate: fps,
        bitrate: bitrateFor(width, height, fps),
        bitrateMode: 'variable',
        latencyMode: 'quality',
        hardwareAcceleration,
        ...(codec.startsWith('avc') && { avc: { format: 'avc' } }),
      }),
    ),
  )
  let config: VideoEncoderConfig | undefined
  for (const candidate of configs) config ??= (await VideoEncoder.isConfigSupported(candidate)).supported ? candidate : undefined
  if (!config) throw new NoCodec(codecs.join())

  let format: PictureFormat = { width, height, description: null, color: null }
  let failure: unknown = null
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      const told = metadata?.decoderConfig
      if (told) format = { width, height, description: told.description ? bytesOf(told.description) : null, color: told.colorSpace ?? null }
      take(packetOf(chunk))
    },
    error: (error) => (failure = error),
  })
  encoder.configure(config)

  return {
    async add(frame, key) {
      if (failure) throw failure
      encoder.encode(frame, { keyFrame: key })
      frame.close()
      while (encoder.encodeQueueSize > QUEUE && !failure) await new Promise((resolve) => encoder.addEventListener('dequeue', resolve, { once: true }))
    },
    async finish() {
      await encoder.flush().catch((error) => (failure ??= error))
      if (failure) throw failure
      return format
    },
    close() {
      if (encoder.state !== 'closed') encoder.close()
    },
  }
}

// ─── Sound ──────────────────────────────────────────────────────────────────

const SOUND_BITRATE = 192_000
/** Samples that go to the encoder at once. */
const PIECE = 48_000
/** What an Opus says of itself tells how much of its beginning is not to be heard. An AAC, as browsers make it, begins right away. */
const opusPriming = (head: Uint8Array) => head[10] | (head[11] << 8)

/** @returns null when the browser does not know how to. */
export async function encodeSound(sound: AudioBuffer, codec: 'mp4a.40.2' | 'opus'): Promise<{ format: SoundFormat; packets: Packet[] } | null> {
  const { sampleRate, numberOfChannels, length } = sound
  const config: AudioEncoderConfig = { codec, sampleRate, numberOfChannels, bitrate: SOUND_BITRATE }
  if (typeof AudioEncoder === 'undefined' || !(await AudioEncoder.isConfigSupported(config)).supported) return null

  const packets: Packet[] = []
  let description: Uint8Array | null = null
  let failure: unknown = null
  const encoder = new AudioEncoder({
    output: (chunk, metadata) => {
      if (metadata?.decoderConfig?.description) description = bytesOf(metadata.decoderConfig.description)
      packets.push(packetOf(chunk))
    },
    error: (error) => (failure = error),
  })
  encoder.configure(config)
  for (let at = 0; at < length; at += PIECE) {
    const numberOfFrames = Math.min(PIECE, length - at)
    const data = new Float32Array(numberOfFrames * numberOfChannels)
    for (let i = 0; i < numberOfChannels; i++) data.set(sound.getChannelData(i).subarray(at, at + numberOfFrames), i * numberOfFrames)
    const piece = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames, numberOfChannels, timestamp: Math.round((at * 1_000_000) / sampleRate), data })
    encoder.encode(piece)
    piece.close()
  }
  await encoder.flush().catch((error) => (failure ??= error))
  if (encoder.state !== 'closed') encoder.close()
  if (failure || !description) return null
  return { packets, format: { rate: sampleRate, channels: numberOfChannels, description, priming: codec === 'opus' ? opusPriming(description) : 0 } }
}
