import { AU_KM, EARTH_MASS, LIGHT_MINUTE_KM, SUN_MASS } from '../sim/constants.js';

const group = (n, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).replace(/,/g, ' ');

export function distance(km, unit) {
    if (unit === 'au') { const au = km / AU_KM; return `${au < 0.01 ? au.toFixed(5) : au.toFixed(3)} AU`; }
    if (unit === 'light') {
        const s = km / LIGHT_MINUTE_KM * 60;
        if (s < 60) return `${s.toFixed(s < 10 ? 2 : 1)} light seconds`;
        if (s < 3600) return `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s of light`;
        return `${Math.floor(s / 3600)} h ${String(Math.floor(s / 60 % 60)).padStart(2, '0')} min of light`;
    }
    if (km >= 1e9) return `${group(km / 1e9, 3)} billion km`;
    if (km >= 1e6) return `${group(km / 1e6, 2)} million km`;
    return `${group(km, km < 100 ? 1 : 0)} km`;
}

export const speed = kms => `${kms < 10 ? kms.toFixed(2) : kms < 1000 ? kms.toFixed(1) : group(kms)} km/s`;

export function mass(kg) {
    if (kg >= SUN_MASS * 0.01) return `${(kg / SUN_MASS).toPrecision(3)} × Sun`;
    if (kg >= EARTH_MASS * 0.01) return `${Number((kg / EARTH_MASS).toPrecision(3))} × Earth`;
    const e = Math.floor(Math.log10(kg));
    return `${(kg / 10 ** e).toFixed(2)} × 10${String(e).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])} kg`;
}

export function duration(days) {
    if (!Number.isFinite(days)) return 'never returns';
    if (days < 2) return `${(days * 24).toFixed(1)} hours`;
    if (days < 900) return `${days.toFixed(days < 20 ? 2 : 0)} days`;
    const y = days / 365.25;
    return `${group(y, y < 100 ? 1 : 0)} years`;
}
