import { AU_KM, DEG } from './constants.js';

// Geocentric position of Earth's moon from the largest terms of the lunar theory (Meeus, chapter 47).
// Good to roughly 0.1 degrees over the centuries around today, enough for real eclipses.
export function lunarPosition(t) {
    const T = t / 36525;
    const L = 218.3164477 + 481267.88123421 * T;
    const D = (297.8501921 + 445267.1114034 * T) * DEG;
    const M = (357.5291092 + 35999.0502909 * T) * DEG;
    const A = (134.9633964 + 477198.8675055 * T) * DEG;
    const F = (93.272095 + 483202.0175233 * T) * DEG;
    const s = Math.sin, c = Math.cos;

    const lon = L + 6.288774 * s(A) + 1.274027 * s(2 * D - A) + 0.658314 * s(2 * D) + 0.213618 * s(2 * A)
        - 0.185116 * s(M) - 0.114332 * s(2 * F) + 0.058793 * s(2 * D - 2 * A) + 0.057066 * s(2 * D - M - A)
        + 0.053322 * s(2 * D + A) + 0.045758 * s(2 * D - M) - 0.040923 * s(M - A) - 0.03472 * s(D)
        - 0.030383 * s(M + A) + 0.015327 * s(2 * D - 2 * F);
    const lat = 5.128122 * s(F) + 0.280602 * s(A + F) + 0.277693 * s(A - F) + 0.173237 * s(2 * D - F)
        + 0.055413 * s(2 * D - A + F) + 0.046271 * s(2 * D - A - F) + 0.032573 * s(2 * D + F);
    const dist = 385000.56 - 20905.355 * c(A) - 3699.111 * c(2 * D - A) - 2955.968 * c(2 * D) - 569.925 * c(2 * A);

    // precession: the theory counts from the equinox of date, the simulation from J2000
    const l = (lon - 1.396971 * T) * DEG, b = lat * DEG, r = dist / AU_KM;
    return [r * c(b) * c(l), r * c(b) * s(l), r * s(b)];
}
