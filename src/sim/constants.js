export const AU_KM = 149597870.7;
export const DAY_S = 86400;
export const SUN_MASS = 1.98847e30; // kg
export const EARTH_MASS = 5.9722e24; // kg
export const K = 0.01720209895; // Gaussian gravitational constant
export const GM_SUN = K * K; // AU^3 / day^2
export const C_KMS = 299792.458; // speed of light
export const AUD_TO_KMS = AU_KM / DAY_S; // AU per day -> km/s
export const LIGHT_MINUTE_KM = C_KMS * 60;
export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const OBLIQUITY = 23.4392911 * DEG;
export const J2000 = 2451545.0; // julian date of t = 0

export const gm = massKg => GM_SUN * massKg / SUN_MASS;
