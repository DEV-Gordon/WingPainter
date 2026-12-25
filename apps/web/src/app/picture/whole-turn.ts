import { packWebm, type Packed } from './webm';

export const TURN = { width: 1280, height: 720, seconds: 8, perSecond: 30 } as const;
const BITS = 8_000_000;
/** Seconds between the pictures that a player can start from. */
const WHOLE = 1;
/** Pictures that may wait to be packed. */
const WAITING = 4;

const CODECS = [
  { name: 'VP9', codec: 'vp09.00.31.08' },
  { name: 'VP8', codec: 'vp8' },
] as const;

const setupOf = (codec: string): VideoEncoderConfig => ({ codec, width: TURN.width, height: TURN.height, bitrate: BITS, framerate: TURN.perSecond, latencyMode: 'realtime' });

/** What this browser packs a video with. Null if it does not. */
export const videoCodec = async (): Promise<(typeof CODECS)[number] | null> => {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const one of CODECS) {
    const { supported } = await VideoEncoder.isConfigSupported(setupOf(one.codec)).catch(() => ({ supported: false }));
    if (supported) return one;
  }
  return null;
};

/** The aircraft turning once. The last picture is one step before the first, so that it goes round without a jump. */
export const recordTurn = async (draw: (around: number) => HTMLCanvasElement, onProgress: (done: number) => void, signal: AbortSignal): Promise<Blob> => {
  const kind = await videoCodec();
  if (!kind) throw new Error('This browser cannot make videos.');
  const count = TURN.seconds * TURN.perSecond;
  const frames: Packed[] = [];
  let failure: DOMException | null = null;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      frames.push({ bytes, milliseconds: Math.round(chunk.timestamp / 1000), whole: chunk.type === 'key' });
    },
    error: (error) => (failure = error),
  });
  try {
    encoder.configure(setupOf(kind.codec));
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      const canvas = draw(i / count);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / TURN.perSecond), duration: Math.round(1e6 / TURN.perSecond) });
      encoder.encode(frame, { keyFrame: i % (WHOLE * TURN.perSecond) === 0 });
      frame.close();
      canvas.width = canvas.height = 0;
      onProgress(i / count);
      /* The page stays alive meanwhile. */
      do await new Promise((resolve) => setTimeout(resolve));
      while (encoder.encodeQueueSize > WAITING && !failure && !signal.aborted);
      if (failure) throw failure;
    }
    await encoder.flush();
    if (failure) throw failure;
    return new Blob([packWebm(kind.name, TURN.width, TURN.height, TURN.seconds * 1000, frames)], { type: 'video/webm' });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
};
