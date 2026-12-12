// Emberfall Spire — procedural sound effects.
//
// Every cue is synthesized with the WebAudio API at the moment it plays:
// oscillators for pitched blips, a short noise buffer for impacts.
// There are no audio files and nothing is fetched, which keeps the whole
// game playable offline from a plain folder.
//
// The context is created lazily on the first user gesture (browsers refuse
// to start audio before one), and `Sfx.unlock()` is called from the click
// handler in main.js for exactly that reason.

const Sfx = (() => {
  let audioCtx = null;
  let silenced = false;

  // Create (once) and wake the shared AudioContext.
  function context() {
    if (audioCtx === null) {
      const Factory = window.AudioContext || window.webkitAudioContext;
      try {
        audioCtx = new Factory();
      } catch (err) {
        audioCtx = null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  // One pitched note. `glideTo` bends the pitch across the note, `delay`
  // offsets the start so little arpeggios can be scheduled in one call.
  function blip(freq, seconds, wave, gain, glideTo, delay) {
    const ctx = silenced ? null : context();
    if (!ctx) return;
    const startsAt = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = wave || 'sine';
    osc.frequency.setValueAtTime(freq, startsAt);
    if (glideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(30, glideTo),
        startsAt + seconds,
      );
    }
    amp.gain.setValueAtTime(gain || 0.12, startsAt);
    amp.gain.exponentialRampToValueAtTime(0.0001, startsAt + seconds);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(startsAt);
    osc.stop(startsAt + seconds + 0.02);
  }

  // A burst of filtered white noise — the "thud" layer under impacts.
  // The buffer decays linearly so the hit has a natural tail.
  function thud(seconds, gain, cutoff) {
    const ctx = silenced ? null : context();
    if (!ctx) return;
    const frames = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = cutoff || 900;
    const amp = ctx.createGain();
    amp.gain.value = gain || 0.15;
    source.connect(lowpass);
    lowpass.connect(amp);
    amp.connect(ctx.destination);
    source.start();
  }

  // Play a short scale of notes, evenly spaced.
  function arpeggio(notes, seconds, wave, gain, spacing) {
    notes.forEach((freq, i) => {
      blip(freq, seconds, wave, gain, null, i * spacing);
    });
  }

  return {
    unlock() {
      context();
    },
    toggleMute() {
      silenced = !silenced;
      return silenced;
    },
    get muted() {
      return silenced;
    },

    click() {
      blip(660, 0.07, 'triangle', 0.08);
    },
    card() {
      thud(0.12, 0.08, 2400);
      blip(520, 0.1, 'triangle', 0.06, 760);
    },
    hit() {
      thud(0.16, 0.22, 700);
      blip(150, 0.18, 'sawtooth', 0.1, 60);
    },
    bigHit() {
      thud(0.3, 0.3, 500);
      blip(110, 0.32, 'sawtooth', 0.16, 45);
    },
    block() {
      blip(320, 0.14, 'square', 0.07, 240);
      thud(0.08, 0.06, 1600);
    },
    hurt() {
      blip(220, 0.22, 'sawtooth', 0.13, 110);
    },
    poison() {
      blip(880, 0.25, 'sine', 0.08, 330);
    },
    heal() {
      arpeggio([523, 659, 784], 0.24, 'sine', 0.09, 0.1);
    },
    gold() {
      blip(1180, 0.09, 'square', 0.05);
      blip(1560, 0.14, 'square', 0.05, null, 0.07);
    },
    power() {
      blip(392, 0.3, 'triangle', 0.11, 784);
    },
    death() {
      blip(330, 0.5, 'sawtooth', 0.12, 55);
      thud(0.4, 0.12, 400);
    },
    victory() {
      arpeggio([523, 659, 784, 1046], 0.34, 'triangle', 0.12, 0.14);
    },
    defeat() {
      arpeggio([392, 330, 262, 196], 0.4, 'triangle', 0.11, 0.18);
    },
    turn() {
      blip(440, 0.12, 'triangle', 0.07, 587);
    },
  };
})();
