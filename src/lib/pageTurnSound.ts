/**
 * Procedural Web Audio API sound engine for realistic physical passport page turns
 * and leather cover open/close swooshes. Zero external audio assets required.
 */

let sharedAudioCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }

  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Ignore autoplay resume rejection if triggered outside user gesture
    });
  }

  return sharedAudioCtx;
}

/**
 * Generates a pink-tinted noise buffer once and reuses it for warm, organic paper friction.
 */
function getPaperNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }

  const durationSec = 0.65;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Voss-McCartney style pink-weighted white noise for authentic matte paper fiber texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    // Blend 65% pink + 35% crisp white for realistic archival paper rustle
    data[i] = Math.max(-1, Math.min(1, pink * 0.65 + white * 0.24));
  }

  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Plays a realistic physical passport paper page-turn sound ("next" or "prev").
 */
export function playPageTurnSound(direction: 'next' | 'prev' = 'next'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const buffer = getPaperNoiseBuffer(ctx);
    const jitter = 0.95 + Math.random() * 0.1;
    const isNext = direction === 'next';

    // Master output gain for comfortable, crisp volume
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.42, now);
    master.connect(ctx.destination);

    // Layer 1: Crisp paper-edge lift flick (0ms -> 70ms)
    const flickSrc = ctx.createBufferSource();
    flickSrc.buffer = buffer;
    const flickFilter = ctx.createBiquadFilter();
    flickFilter.type = 'bandpass';
    flickFilter.frequency.setValueAtTime((isNext ? 3100 : 2700) * jitter, now);
    flickFilter.Q.setValueAtTime(1.8, now);

    const flickGain = ctx.createGain();
    flickGain.gain.setValueAtTime(0.0001, now);
    flickGain.gain.linearRampToValueAtTime(0.28, now + 0.016);
    flickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    flickSrc.connect(flickFilter);
    flickFilter.connect(flickGain);
    flickGain.connect(master);
    flickSrc.start(now, Math.random() * 0.12, 0.09);

    // Layer 2: Main arched paper swoosh & friction sweep (18ms -> 340ms)
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = buffer;
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.Q.setValueAtTime(1.25, now);
    bodyFilter.frequency.setValueAtTime((isNext ? 920 : 840) * jitter, now + 0.015);
    bodyFilter.frequency.exponentialRampToValueAtTime((isNext ? 2150 : 1850) * jitter, now + 0.145);
    bodyFilter.frequency.exponentialRampToValueAtTime((isNext ? 760 : 680) * jitter, now + 0.33);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now + 0.015);
    bodyGain.gain.linearRampToValueAtTime(0.58, now + 0.11);
    bodyGain.gain.linearRampToValueAtTime(0.42, now + 0.21);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    bodySrc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(master);
    bodySrc.start(now + 0.015, Math.random() * 0.1, 0.36);

    // Layer 3: Fine paper-grain air shimmer (35ms -> 290ms)
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = buffer;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'highpass';
    airFilter.frequency.setValueAtTime(3400 * jitter, now);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now + 0.03);
    airGain.gain.linearRampToValueAtTime(0.14, now + 0.13);
    airGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(master);
    airSrc.start(now + 0.03, Math.random() * 0.15, 0.29);

    // Layer 4: Subtle warm landing settle as leaf rests flat (245ms -> 360ms)
    const settleSrc = ctx.createBufferSource();
    settleSrc.buffer = buffer;
    const settleFilter = ctx.createBiquadFilter();
    settleFilter.type = 'lowpass';
    settleFilter.frequency.setValueAtTime(320, now + 0.24);

    const settleGain = ctx.createGain();
    settleGain.gain.setValueAtTime(0.0001, now + 0.24);
    settleGain.gain.linearRampToValueAtTime(0.24, now + 0.275);
    settleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.37);

    settleSrc.connect(settleFilter);
    settleFilter.connect(settleGain);
    settleGain.connect(master);
    settleSrc.start(now + 0.24, Math.random() * 0.15, 0.15);
  } catch {
    // Gracefully ignore audio errors
  }
}

/**
 * Plays a slightly deeper leather cover open/close sound when opening or closing the passport book.
 */
export function playCoverTurnSound(action: 'open' | 'close' = 'open'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const buffer = getPaperNoiseBuffer(ctx);
    const isOpen = action === 'open';

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.45, now);
    master.connect(ctx.destination);

    // Weighted leather-and-endpaper swoosh
    const swooshSrc = ctx.createBufferSource();
    swooshSrc.buffer = buffer;
    const swooshFilter = ctx.createBiquadFilter();
    swooshFilter.type = 'bandpass';
    swooshFilter.Q.setValueAtTime(1.05, now);
    swooshFilter.frequency.setValueAtTime(isOpen ? 480 : 720, now);
    swooshFilter.frequency.exponentialRampToValueAtTime(isOpen ? 1320 : 420, now + 0.19);
    swooshFilter.frequency.exponentialRampToValueAtTime(isOpen ? 560 : 260, now + 0.4);

    const swooshGain = ctx.createGain();
    swooshGain.gain.setValueAtTime(0.0001, now);
    swooshGain.gain.linearRampToValueAtTime(0.62, now + 0.11);
    swooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    swooshSrc.connect(swooshFilter);
    swooshFilter.connect(swooshGain);
    swooshGain.connect(master);
    swooshSrc.start(now, 0.04, 0.44);

    // Subtle soft cover settle thud on close
    if (!isOpen) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.28);

      const thudGain = ctx.createGain();
      thudGain.gain.setValueAtTime(0.0001, now + 0.16);
      thudGain.gain.linearRampToValueAtTime(0.18, now + 0.175);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(thudGain);
      thudGain.connect(master);
      osc.start(now + 0.16);
      osc.stop(now + 0.31);
    }
  } catch {
    // Gracefully ignore audio errors
  }
}
