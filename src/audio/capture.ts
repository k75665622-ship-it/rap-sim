// ─── VOICE CAPTURE ─────────────────────────────────────────────────────────
//
// How the booth records your voice. The microphone goes straight into the audio
// engine and every sample is kept, then saved as a plain WAV. That has no codec in
// the middle: no MediaRecorder squeezing it to Opus and no decoder reading it back,
// which is where phones differ and where a take could come back empty or cut short.
//
// It also knows what it recorded. How long the take really is and how loud it was
// come back with it, so the booth can say "your mic only heard silence" instead of
// saving a take that plays back as nothing.
//
// Order of preference: an AudioWorklet (off the main thread), then a ScriptProcessor
// (older phones), then the browser's MediaRecorder as a last resort.

import { wav } from './vocalfx';

export interface CaptureResult {
  blob: Blob;
  /** How much audio was really captured. */
  seconds: number;
  /** Loudest sample, 0..1. -1 when it can't be measured (MediaRecorder fallback). */
  peak: number;
  via: 'worklet' | 'script' | 'media';
}

export interface Recorder {
  state: 'inactive' | 'recording';
  onstart: (() => void) | null;
  onstop: ((r: CaptureResult) => void) | null;
  start(): void;
  stop(): void;
}

/** Collects the mic in blocks of ~43 ms (not 128 samples at a time) and hands them over. */
const WORKLET = `
class RlRec extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(2048);
    this.i = 0;
    this.port.onmessage = (e) => {
      if (e.data === 'flush') {
        if (this.i) { this.port.postMessage(this.buf.slice(0, this.i)); this.i = 0; }
        this.port.postMessage('done');
      }
    };
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) {
      for (let k = 0; k < ch.length; k++) {
        this.buf[this.i++] = ch[k];
        if (this.i === this.buf.length) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(2048); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor('rl-rec', RlRec);
`;

const worklets = new WeakMap<AudioContext, Promise<boolean>>();
function loadWorklet(ctx: AudioContext): Promise<boolean> {
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return Promise.resolve(false);
  let p = worklets.get(ctx);
  if (!p) {
    p = (async () => {
      try {
        const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
        try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
        return true;
      } catch { return false; }
    })();
    worklets.set(ctx, p);
  }
  return p;
}

/** Raw samples from the microphone, kept in memory and saved as a WAV when you stop. */
class PcmRecorder implements Recorder {
  state: 'inactive' | 'recording' = 'inactive';
  onstart: (() => void) | null = null;
  onstop: ((r: CaptureResult) => void) | null = null;
  private chunks: Float32Array[] = [];
  private n = 0;
  private src: MediaStreamAudioSourceNode;
  private node: AudioNode;
  private sink: GainNode | null = null;
  private finishing: ((r: CaptureResult) => void) | null = null;

  constructor(private ctx: AudioContext, stream: MediaStream, private via: 'worklet' | 'script', private maxSamples: number) {
    this.src = ctx.createMediaStreamSource(stream);
    if (via === 'worklet') {
      const node = new AudioWorkletNode(ctx, 'rl-rec', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
      node.port.onmessage = (e: MessageEvent) => {
        if (e.data === 'done') { this.finish(); return; }
        this.push(e.data as Float32Array);
      };
      this.node = node;
    } else {
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => this.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      // A script processor only runs while it is connected on to the output; a silent gain keeps it alive.
      this.sink = ctx.createGain();
      this.sink.gain.value = 0;
      proc.connect(this.sink).connect(ctx.destination);
      this.node = proc;
    }
    this.src.connect(this.node);
  }

  private push(block: Float32Array) {
    if (this.state !== 'recording' && !this.finishing) return;
    if (this.n >= this.maxSamples) return;
    this.chunks.push(block);
    this.n += block.length;
  }

  start() {
    if (this.state === 'recording') return;
    this.chunks = [];
    this.n = 0;
    this.state = 'recording';
    this.onstart?.();
  }

  stop() {
    if (this.state !== 'recording') return;
    this.state = 'inactive';
    const done = this.onstop;
    this.finishing = (r) => done?.(r);
    if (this.via === 'worklet') {
      // Ask the processor for what it is still holding; its "done" arrives after every block before it.
      (this.node as AudioWorkletNode).port.postMessage('flush');
      window.setTimeout(() => this.finish(), 300);
    } else {
      this.finish();
    }
  }

  private finish() {
    const cb = this.finishing;
    if (!cb) return;
    this.finishing = null;
    try { this.src.disconnect(); } catch { /* gone */ }
    try { this.node.disconnect(); } catch { /* gone */ }
    try { this.sink?.disconnect(); } catch { /* gone */ }
    if (this.node instanceof AudioWorkletNode) this.node.port.onmessage = null;
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.max(1, this.n), rate);
    const out = buf.getChannelData(0);
    let at = 0;
    let peak = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
      for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; }
    }
    this.chunks = [];
    cb({ blob: wav(buf), seconds: this.n / rate, peak, via: this.via });
  }
}

/** The browser's own recorder: only if nothing better is available. */
class MediaRec implements Recorder {
  state: 'inactive' | 'recording' = 'inactive';
  onstart: (() => void) | null = null;
  onstop: ((r: CaptureResult) => void) | null = null;
  private rec: MediaRecorder;
  private chunks: BlobPart[] = [];
  private t0 = 0;

  constructor(stream: MediaStream) {
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? '';
    this.rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.rec.onstart = () => { this.t0 = performance.now(); this.onstart?.(); };
    this.rec.onstop = () => {
      this.state = 'inactive';
      const blob = new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' });
      this.onstop?.({ blob, seconds: (performance.now() - this.t0) / 1000, peak: -1, via: 'media' });
    };
  }

  start() {
    this.state = 'recording';
    // Handing over a piece every quarter second means a lost ending can't take the whole take with it.
    this.rec.start(250);
  }

  stop() {
    if (this.state !== 'recording') return;
    try { this.rec.requestData(); } catch { /* not allowed right now */ }
    this.rec.stop();
  }
}

/** The best recorder this device can run, wired to the microphone stream. */
export async function makeRecorder(ctx: AudioContext, stream: MediaStream, maxSeconds: number): Promise<Recorder> {
  const maxSamples = Math.ceil(maxSeconds * ctx.sampleRate);
  if (await loadWorklet(ctx)) {
    try { return new PcmRecorder(ctx, stream, 'worklet', maxSamples); } catch { /* fall through */ }
  }
  if (typeof ctx.createScriptProcessor === 'function') {
    try { return new PcmRecorder(ctx, stream, 'script', maxSamples); } catch { /* fall through */ }
  }
  return new MediaRec(stream);
}
