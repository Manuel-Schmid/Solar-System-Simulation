import { DEG, OBLIQUITY } from './constants.js';

const cE = Math.cos(OBLIQUITY), sE = Math.sin(OBLIQUITY);

// equatorial J2000 (ICRF) -> ecliptic J2000
export const equatorialToEcliptic = ([x, y, z]) => [x, cE * y + sE * z, -sE * y + cE * z];

export function raDecToEcliptic(raDeg, decDeg) {
    const ra = raDeg * DEG, dec = decDeg * DEG;
    return equatorialToEcliptic([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]);
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Body frame from the IAU pole direction. node is where the equator of the body crosses the celestial
 * equator, east is 90 degrees further. The prime meridian sits at angle W from node towards east.
 */
export function poleFrame([ra, dec]) {
    const pole = raDecToEcliptic(ra, dec);
    const node = raDecToEcliptic(ra + 90, 0);
    return { pole, node, east: cross(pole, node) };
}

// rotation angle W in radians at time t
export const spinAngle = (spin, t) => ((spin[0] + spin[1] * t) % 360) * DEG;
