import { Vector3 } from 'three';
import { AU_KM } from '../sim/constants.js';

// The simulation counts in AU with z pointing north. The scene uses 100 units per AU with y pointing north.
// Everything is drawn relative to `origin`, which follows the camera target. That keeps the numbers
// close to the camera small, so nothing jitters even when you stand next to a moon of Neptune.
export const UNITS = 100;
export const KM = UNITS / AU_KM; // scene units per km

export const origin = [0, 0, 0];

export const dirToScene = (v, out = new Vector3()) => out.set(v[0], v[2], -v[1]);
export const toScene = (p, out = new Vector3()) =>
    out.set((p[0] - origin[0]) * UNITS, (p[2] - origin[2]) * UNITS, -(p[1] - origin[1]) * UNITS);
export const fromScene = v => [v.x / UNITS + origin[0], -v.z / UNITS + origin[1], v.y / UNITS + origin[2]];

// Moons of an enlarged planet are pushed outwards just enough to stay clear of it and its rings.
// At scale 1 distances are true.
export function moonDistance(distanceKm, parentRadiusKm, scale) {
    const p = 1 - 0.3 * Math.min(1, Math.max(0, Math.log10(Math.max(1, scale))));
    return parentRadiusKm * scale * (distanceKm / parentRadiusKm) ** p * KM;
}

// the sun would swallow Mercury if it grew as much as the planets
export const starScale = scale => Math.min(scale, 15);
