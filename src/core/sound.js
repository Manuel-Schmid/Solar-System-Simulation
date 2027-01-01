import { settings, watch } from './store.js';
import { on } from './events.js';

// Every sound is made here, there are no audio files. Off until you turn it on.
let ctx = null, master, music, motor = null, wantMotor = false;

function noise(seconds) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
}

function start() {
    if (ctx) return void ctx.resume().catch(() => {});
    if (!globalThis.AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    master.connect(limit).connect(ctx.destination);
    // a long, soft echo
    const length = 4, room = ctx.createBuffer(2, ctx.sampleRate * length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    const echo = ctx.createConvolver();
    echo.buffer = room;
    music = ctx.createGain();
    music.gain.value = 0.5;
    music.connect(echo); echo.connect(master);
    const dry = ctx.createGain(); dry.gain.value = 0.3; music.connect(dry).connect(master);
    ambient();
    if (wantMotor) engine(true);
}

const CHORDS = [[110, 164.81, 220, 277.18, 329.63], [92.5, 138.59, 220, 277.18, 415.3], [73.42, 146.83, 220, 329.63, 369.99], [82.41, 164.81, 246.94, 311.13, 369.99]];
let chord = 0;
function ambient() {
    if (!settings.sound) return void setTimeout(ambient, 3000);
    const now = ctx.currentTime;
    if (document.visibilityState === 'visible') for (const f of CHORDS[chord++ % CHORDS.length]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), low = ctx.createBiquadFilter(), at = now + Math.random() * 3;
        o.type = Math.random() < 0.4 ? 'triangle' : 'sine';
        o.frequency.value = f; o.detune.value = Math.random() * 10 - 5;
        low.type = 'lowpass'; low.frequency.value = 700;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.045, at + 5); g.gain.linearRampToValueAtTime(0, at + 15);
        o.connect(low).connect(g).connect(music);
        o.start(at); o.stop(at + 15.5);
    }
    setTimeout(ambient, 11000);
}

function tone({ from, to = from, time = 0.2, gain = 0.15, type = 'sine', delay = 0, echo = false }) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(echo ? music : master);
    o.start(t); o.stop(t + time);
}

function rush({ time = 1, from = 800, to = 80, gain = 0.3, rise = 0.01, echo = false }) {
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(time);
    f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(g).connect(echo ? music : master);
    s.start(t);
}

const SOUNDS = {
    fly: () => rush({ time: 1.6, from: 200, to: 900, gain: 0.05, rise: 0.7 }),
    tick: () => tone({ from: 1300, time: 0.05, gain: 0.04 }),
    laser: () => tone({ from: 1500, to: 180, time: 0.14, gain: 0.05, type: 'sawtooth' }),
    pop: () => { rush({ time: 0.5, from: 2400, to: 90, gain: 0.3 }); tone({ from: 160, to: 40, time: 0.35, gain: 0.2 }); },
    bump: () => tone({ from: 90, to: 35, time: 0.3, gain: 0.4 }),
    impact: () => { rush({ time: 3.2, from: 1400, to: 40, gain: 0.7, echo: true }); tone({ from: 80, to: 24, time: 2.2, gain: 0.6 }); },
    ignite: () => { rush({ time: 2.8, from: 90, to: 3200, gain: 0.35, rise: 1.2, echo: true }); tone({ from: 55, to: 220, time: 2.4, gain: 0.25 }); },
    collapse: () => { tone({ from: 320, to: 22, time: 3.4, gain: 0.5 }); rush({ time: 3, from: 3000, to: 30, gain: 0.3, rise: 1.4, echo: true }); },
    charge: () => { tone({ from: 60, to: 900, time: 1.3, gain: 0.16, type: 'sawtooth' }); rush({ time: 1.3, from: 200, to: 2400, gain: 0.16, rise: 1.1 }); },
    warp: () => { rush({ time: 2.9, from: 2600, to: 160, gain: 0.55, echo: true }); tone({ from: 130, to: 42, time: 2.7, gain: 0.32 }); },
    launch: () => rush({ time: 0.8, from: 300, to: 2000, gain: 0.12, rise: 0.3 }),
    arrive: () => [523.25, 783.99].forEach((f, i) => tone({ from: f, time: 0.5, gain: 0.07, delay: i * 0.12, echo: true })),
    discover: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ from: f, time: 0.9, gain: 0.08, delay: i * 0.1, echo: true })),
    shutter: () => { rush({ time: 0.06, from: 5000, to: 2000, gain: 0.2 }); setTimeout(() => rush({ time: 0.08, from: 4000, to: 1000, gain: 0.16 }), 70); },
};

export function engine(run) {
    wantMotor = run;
    if (!ctx) return;
    if (!run) { if (motor) { motor.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2); const m = motor; setTimeout(() => m.source.stop(), 900); motor = null; } return; }
    if (motor) return;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise(3); source.loop = true;
    filter.type = 'lowpass'; filter.frequency.value = 120; filter.Q.value = 3; gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    motor = { source, filter, gain };
}

export function engineLevel(x) {
    if (!motor) return;
    motor.gain.gain.setTargetAtTime(x * 0.34, ctx.currentTime, 0.15);
    motor.filter.frequency.setTargetAtTime(70 + x * x * 620, ctx.currentTime, 0.2);
}

export function initSound() {
    on('sound', name => { if (settings.sound && ctx?.state === 'running') SOUNDS[name]?.(); });
    const level = () => { if (ctx) master.gain.setTargetAtTime(settings.sound ? settings.volume * 0.9 : 0, ctx.currentTime, 0.3); };
    watch('sound', yes => { if (yes && navigator.userActivation?.hasBeenActive) start(); level(); });
    watch('volume', level, false);
    // browsers only allow sound after the first click
    const unlock = () => { if (settings.sound) { start(); level(); } };
    addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
}
