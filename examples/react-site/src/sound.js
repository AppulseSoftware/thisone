const PENTATONIC = [0, 3, 5, 7, 10, 12, 15, 17];

let audio;

/** The browser only allows sound after a press, so this starts with the first one. */
function getAudio() {
  if (audio) return audio;
  const context = new AudioContext();
  const analyser = new AnalyserNode(context, { fftSize: 1024 });
  const echo = new DelayNode(context, { delayTime: 0.24 });
  const feedback = new GainNode(context, { gain: 0.3 });
  const master = new GainNode(context, { gain: 0.35 });
  master.connect(analyser).connect(context.destination);
  master.connect(echo).connect(feedback).connect(echo);
  feedback.connect(analyser);
  audio = { context, analyser, feedback, master };
  return audio;
}

/** Plays the note of a pad. The knobs go from 0 to 1. */
export function play(pad, { tone, decay, wobble, echo }) {
  const { context, feedback, master } = getAudio();
  const now = context.currentTime;
  const seconds = 0.12 + decay * 1.6;
  const frequency = 130.81 * 2 ** (PENTATONIC[pad] / 12);
  feedback.gain.value = echo * 0.65;

  const envelope = new GainNode(context, { gain: 0 });
  envelope.gain.linearRampToValueAtTime(0.7, now + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0008, now + seconds);
  const filter = new BiquadFilterNode(context, { type: "lowpass", Q: 7, frequency: 200 + tone ** 2 * 6000 });
  filter.frequency.exponentialRampToValueAtTime(160, now + seconds);
  const vibrato = new OscillatorNode(context, { frequency: 6 });
  const depth = new GainNode(context, { gain: wobble * 45 });
  vibrato.connect(depth);

  const voices = [
    new OscillatorNode(context, { type: "sawtooth", frequency }),
    new OscillatorNode(context, { type: "square", frequency: frequency / 2, detune: 6 }),
  ];
  for (const voice of voices) {
    depth.connect(voice.detune);
    voice.connect(filter);
  }
  filter.connect(envelope).connect(master);
  for (const node of [...voices, vibrato]) {
    node.start(now);
    node.stop(now + seconds);
  }
}

/** What is playing now, as numbers from -1 to 1. Null before the first note. */
export function readWave(samples) {
  if (!audio) return null;
  audio.analyser.getFloatTimeDomainData(samples);
  return samples;
}
