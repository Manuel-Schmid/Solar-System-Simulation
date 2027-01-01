// Settings with change listeners. Everything you change survives a reload.
const KEY = 'solar-system';

const DEFAULTS = {
    bodyScale: 20, // 1 = true size
    orbits: true, moonOrbits: true, trails: false, labels: true, vectors: false, grid: false, lagrange: false,
    belts: true, dwarfs: true, comets: true, probes: false, strayComets: true,
    realisticLight: true, milkyWay: true, constellations: false, skyGrid: false,
    quality: 'auto', bloom: true, unit: 'km', sound: false, volume: 0.6, reducedMotion: false,
};
const RANGES = { bodyScale: [1, 60], volume: [0, 1] };
const CHOICES = { quality: ['auto', 'low', 'medium', 'high', 'ultra'], unit: ['km', 'au', 'light'] };

// saved data can be old, broken or edited by hand
export function valid(key, value) {
    if (!(key in DEFAULTS) || typeof value !== typeof DEFAULTS[key]) return false;
    if (RANGES[key]) return Number.isFinite(value) && value >= RANGES[key][0] && value <= RANGES[key][1];
    return !CHOICES[key] || CHOICES[key].includes(value);
}

export function readObject(key) {
    try {
        const data = JSON.parse(localStorage.getItem(key));
        return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch { return {}; } // private mode or broken data
}

const listeners = new Map();
const saved = readObject(KEY);
export const settings = { ...DEFAULTS };
for (const key of Object.keys(saved)) if (valid(key, saved[key])) settings[key] = saved[key]; else delete saved[key];
if (!('reducedMotion' in saved) && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) settings.reducedMotion = true;

// /realistic and /cinematic (or ?preset=...) start with other values, without touching what you saved
const PRESETS = {
    realistic: { bodyScale: 1, labels: true, orbits: true },
    cinematic: { orbits: false, labels: false, belts: true, bodyScale: 20 },
};
const preset = globalThis.location && (new URLSearchParams(location.search).get('preset') ?? location.pathname.split('/').filter(Boolean).pop());
if (Object.hasOwn(PRESETS, preset ?? '')) Object.assign(settings, PRESETS[preset]);

function apply(key, value) {
    if (settings[key] === value) return;
    settings[key] = value;
    listeners.get(key)?.forEach(fn => fn(value));
}

export function set(key, value) {
    if (!valid(key, value)) return;
    saved[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* not critical */ }
    apply(key, value);
}

// changes settings for a while without saving them. the returned function puts back what was there before
export function override(values) {
    const before = Object.fromEntries(Object.keys(values).map(key => [key, settings[key]]));
    for (const [key, value] of Object.entries(values)) apply(key, value);
    return () => { for (const [key, value] of Object.entries(before)) apply(key, value); };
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
