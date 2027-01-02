// speeds of time in simulated days per real second
const D = 1, H = D / 24, M = H / 60;
export const RATES = [
    { days: M / 60, label: 'Real time' }, { days: M, label: '1 minute / s' }, { days: M * 10, label: '10 minutes / s' }, { days: H, label: '1 hour / s' },
    { days: H * 6, label: '6 hours / s' }, { days: D, label: '1 day / s' }, { days: D * 5, label: '5 days / s' }, { days: D * 15, label: '2 weeks / s' },
    { days: D * 30.44, label: '1 month / s' }, { days: D * 121.75, label: '4 months / s' }, { days: D * 365.25, label: '1 year / s' }, { days: D * 1461, label: '4 years / s' },
];
// steps run from -RATES.length (fast backwards) to +RATES.length, there is no 0
export const rateOf = step => Math.sign(step) * RATES[Math.abs(step) - 1].days;
export const rateLabel = step => (step < 0 ? '−' : '') + RATES[Math.abs(step) - 1].label;
export const nextStep = (step, by) => { let n = step + by; if (n === 0) n += Math.sign(by); return Math.max(-RATES.length, Math.min(RATES.length, n)); };
export const DEFAULT_STEP = 6;
