import { AU_KM, gm, TAU } from './constants.js';

// How a moon forms from the disk around a planet that was hit by something large. Ages are real seconds after the
// first clumps appear, distances are radii of the planet.
export const CLUMPS_AT = 30; // age of the disk when it starts to clump
export const BORN = 38; // the last clump has arrived
export const FADED = 62; // nothing is left of the disk
// just outside the Roche limit, closer in the planet would tear it apart again
export const DISTANCE = 3.35;
export const PACE = 0.092; // radians per second, the speed of the dust out there
const SEED = 0.12; // share of its mass the moon starts with

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// clumps further in are faster and catch up from behind, the ones outside are caught up with.
// [angle ahead of the moon, distance, share of the mass, age when it arrives]
export const CLUMPS = [
    [-0.5, 3.05, 0.05, 13], [0.45, 3.7, 0.05, 15.5], [-1.1, 2.8, 0.06, 18], [-1.7, 3.0, 0.06, 20.5], [0.8, 3.85, 0.07, 23], [-2.3, 2.6, 0.07, 25.5],
    [-2.9, 2.85, 0.09, 28], [-3.5, 2.5, 0.08, 30.5], [-4.2, 2.75, 0.11, 33.5], [-4.9, 2.6, 0.24, BORN],
].map(([ahead, distance, share, merges]) => ({ ahead, distance, share, merges }));

// where a clump is at this age, size as a share of the radius of the finished moon
export function clumpAt(clump, age) {
    if (age <= 0 || age >= clump.merges) return { ahead: 0, distance: DISTANCE, size: 0 };
    const way = smooth(0, clump.merges, age);
    return { ahead: clump.ahead * (1 - way), distance: clump.distance + (DISTANCE - clump.distance) * way, size: Math.cbrt(clump.share) * smooth(0, 9, age) };
}

// radius of the young moon as a share of its final radius
export const growth = age => Math.cbrt(CLUMPS.reduce((sum, c) => sum + c.share * smooth(c.merges - 0.25, c.merges + 0.9, age), SEED * smooth(0, 9, age)));

// 1 = molten all over, 0 = cold
export const heat = age => age < BORN ? 1 : age > BORN + 110 ? 0 : Math.exp(-(age - BORN) / 24);

// was there a merger between these two ages?
export const merged = (from, to) => CLUMPS.find(c => from < c.merges && to >= c.merges);

// axis p and q: the plane of the disk. clock is shared by all copies of the moon, so an undo does not make it young again
export function newMoon(planet, { p, q, angle = 0, age = 0, by }) {
    const radius = planet.radius * Math.min(0.27, 0.5 * by.radius / planet.radius), a = DISTANCE * planet.radius, mass = 4 / 3 * Math.PI * (radius * 1000) ** 3 * 3340;
    return {
        id: `${planet.id}-newmoon`, name: 'New moon', type: 'moon', parent: planet.id, radius, mass, a, e: 0, inc: 0, phase: 0, color: '#e8b48c',
        period: TAU * Math.sqrt((a / AU_KM) ** 3 / gm(planet.mass)), map: 'mercury', tint: '#e6d3c4', relief: 0.9,
        tagline: `Born from the debris of ${by.name}`,
        facts: [
            `Pieces of ${by.name} and ${planet.name} came together here, one clump after the other.`,
            'It formed just outside the Roche limit. Any closer and the planet would have torn it apart again.',
            'Our own Moon probably began like this, much closer than today. It still moves away by 3.8 cm every year.',
        ],
        born: { age, angle, p, q },
    };
}

// moves a young moon on. flow: real seconds, 0 while time stands still, dt: simulated days
export function orbitBorn(moon, flow, dt) {
    const b = moon.born, most = PACE * flow, real = TAU / moon.period * dt;
    b.age += flow;
    b.angle = (b.angle + (b.age < BORN + 2 ? most : Math.min(most, Math.max(-most, real)))) % TAU;
    return { a: moon.a / AU_KM, b: moon.a / AU_KM, e: 0, p: b.p, q: b.q, anomaly: b.angle };
}
