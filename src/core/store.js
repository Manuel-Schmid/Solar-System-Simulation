// Settings with change listeners. Everything in PERSISTED survives a reload.
const KEY = 'solar-system';

const DEFAULTS = {
    bodyScale: 20, // 1 = true size
    orbits: true, moonOrbits: true, trails: false, labels: true, vectors: false, grid: false, lagrange: false,
    belts: true, dwarfs: true, comets: true, probes: false, strayComets: true,
    realisticLight: true, milkyWay: true, constellations: false, skyGrid: false,
    quality: 'auto', bloom: true, unit: 'km', sound: false, volume: 0.6, reducedMotion: false,
};

const listeners = new Map();
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* private mode or broken data */ }

export const settings = { ...DEFAULTS };
for (const key of Object.keys(DEFAULTS)) if (typeof saved[key] === typeof DEFAULTS[key]) settings[key] = saved[key];
if (!('reducedMotion' in saved) && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) settings.reducedMotion = true;

// /realistic and /cinematic (or ?preset=...) start with other values, without touching what you saved
const PRESETS = {
    realistic: { bodyScale: 1, labels: true, orbits: true },
    cinematic: { orbits: false, labels: false, belts: true, bodyScale: 20 },
};
const preset = globalThis.location && (new URLSearchParams(location.search).get('preset') ?? location.pathname.split('/').filter(Boolean).pop());
Object.assign(settings, PRESETS[preset]);

export function set(key, value) {
    if (settings[key] === value) return;
    settings[key] = value;
    saved[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* not critical */ }
    listeners.get(key)?.forEach(fn => fn(value));
}

export const toggle = key => set(key, !settings[key]);

// calls fn now and on every change, returns a function that stops listening
export function watch(key, fn, now = true) {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(fn);
    if (now) fn(settings[key]);
    return () => listeners.get(key).delete(fn);
}

export const resetSettings = () => Object.entries(DEFAULTS).forEach(([k, v]) => set(k, v));
